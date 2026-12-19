import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  ForbiddenException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Put,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { AppEnvironment } from '../config/env.validation';
import {
  InvalidInputError,
  readOtpRequest,
  readEmailUpdate,
  readPasswordReset,
  readSignIn,
  readSignUp,
} from './account-input';
import { OTP_TTL_MINUTES, OtpService } from './otp.service';
import { AccountDeletionService } from './account-deletion.service';
import { CurrentUser, readCookie, SessionGuard } from './auth.guard';
import { AuthService } from './auth.service';
import type { AuthenticatedUser } from './credentials';
import { readPhraseInput } from './security-phrase';
import { SESSION_COOKIE, SessionService } from './session.service';
import { clientKey, tooManyAttemptsMessage } from './throttle';
import { ThrottleService } from './throttle.service';
import { TeamSignInService } from './team-sign-in.service';
import {
  ProSignInService,
  readProChannel,
  type ProStep,
} from './pro-sign-in.service';
import { readCode } from './account-input';

/** The waiting step of a professional, sent only to the sign-in routes. */
export const PRO_STEP_COOKIE = 'cg_pro_step';
const PRO_STEP_PATH = '/api/v1/auth/login';
/** A device where a professional entered a code (ADR-121). */
export const DEVICE_COOKIE = 'cg_device';
const DEVICE_PATH = '/api/v1/auth';
const PRO_STEP_GONE =
  'Cette étape a expiré. Reconnectez-vous avec votre numéro et votre mot de passe.';

/** What the sign-in answers: the account, or the code still due (ADR-121). */
export type SignInAnswer =
  | { user: AuthenticatedUser }
  | { codeRequired: true; channels: ProStep['channels'] };

/** The same answer for an unknown number, a wrong password or a closed account. */
const SIGN_IN_FAILED = 'Numéro ou mot de passe incorrect.';
/** Wrong, expired, used or out of tries: the same answer. */
const WRONG_CODE = { message: 'Code incorrect ou expiré.', field: 'code' };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly throttle: ThrottleService,
    private readonly otp: OtpService,
    private readonly accounts: AccountDeletionService,
    private readonly team: TeamSignInService,
    private readonly pro: ProSignInService,
    private readonly config: ConfigService<AppEnvironment, true>,
  ) {}

  /** Creates a PROFESSIONAL account and signs it in. */
  @Post('register')
  async register(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthenticatedUser }> {
    // Every attempt counts, before any work: sign-up hashes a password too.
    const ipKey = `register:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([ipKey], response);
    await this.throttle.record(ipKey, this.throttle.policies.registerIp);

    let input;
    try {
      input = readSignUp(body);
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }
    const user = await this.auth.signUp(input);
    await this.startSession(user.id, request, response);
    return { user };
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignInAnswer> {
    const input = readSignIn(body);
    // A code by SMS that lifted a block proves the number, as the sign-in
    // code would (ADR-121): no second code then.
    let provedByCode = false;
    const ipKey = `login:ip:${clientKey(request.ip)}`;
    // Keyed on the number typed, account or not: a block says nothing about
    // which numbers have an account.
    const phoneKey = input ? `login:phone:${input.phone}` : null;

    // Before checking the password: a blocked client costs no scrypt.
    await this.refuseWhileBlocked([ipKey], response);
    if (input && phoneKey && (await this.throttle.retryAfter([phoneKey])) > 0) {
      // The owner of the number lifts the block with a code sent to it by SMS:
      // whoever only knows the number can no longer lock its owner out.
      if (!input.code) {
        await this.refuseWhileBlocked([phoneKey], response, true);
      } else if (
        await this.otp.consume(input.phone, 'LOGIN_UNLOCK', input.code)
      ) {
        await this.throttle.clear(phoneKey);
        provedByCode = true;
      } else {
        await this.throttle.record(
          `otp:fail:ip:${clientKey(request.ip)}`,
          this.throttle.policies.otpFailureIp,
        );
        throw new BadRequestException(WRONG_CODE);
      }
    }

    // The team signs in elsewhere, with a code (ADR-101). Its right password
    // gets the same answer as a wrong one here: nothing tells that the
    // account is the team's, nor where the team signs in.
    const user = input ? await this.auth.signIn(input) : null;
    if (!user || user.role !== 'PROFESSIONAL') {
      const { loginIp, loginPhone } = this.throttle.policies;
      await this.throttle.record(ipKey, loginIp);
      if (phoneKey) await this.throttle.record(phoneKey, loginPhone);
      // Whoever tries a team number here is counted as an attack on that
      // account too (ADR-102): the alert does not depend on the page used.
      if (input) {
        await this.team.recordFailure(
          await this.team.targets({ phone: input.phone }),
        );
      }
      throw new UnauthorizedException({ message: SIGN_IN_FAILED });
    }
    if (phoneKey) await this.throttle.clear(phoneKey);

    // On a new device, a code by WhatsApp or SMS first (ADR-121); a device
    // where one was entered is known for 30 days.
    const device = readCookie(request.headers.cookie, DEVICE_COOKIE);
    if (provedByCode || (await this.pro.isTrusted(device, user.id))) {
      if (provedByCode) await this.trustDevice(user.id, response);
      await this.startSession(user.id, request, response);
      return { user };
    }
    const { token, expiresAt } = await this.pro.open(user.id);
    response.cookie(PRO_STEP_COOKIE, token, {
      ...this.cookieOptions(PRO_STEP_PATH),
      expires: expiresAt,
    });
    const step = await this.pro.find(token);
    return { codeRequired: true, channels: step!.channels };
  }

  /**
   * The sign-in code of a professional, by the chosen way. Awaited: the
   * number and password were right, so a failure can be said, and the page
   * offers the other way.
   */
  @Post('login/code')
  @HttpCode(200)
  async loginCode(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ message: string }> {
    const step = await this.proStep(request);
    const channel = readProChannel(body);
    if (!channel || !step.channels[channel]) {
      throw new BadRequestException({
        message: 'Choisissez WhatsApp ou le SMS.',
        field: 'channel',
      });
    }
    // Each message costs money: one code, then 1, 2, 4… minutes.
    const userKey = `pro-code:user:${step.userId}`;
    const ipKey = `otp:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([userKey, ipKey], response);
    await this.throttle.record(userKey, this.throttle.policies.proCode);
    await this.throttle.record(ipKey, this.throttle.policies.otpIp);
    try {
      await this.pro.sendCode(step, channel);
    } catch {
      // Nothing went out: the other way can be tried at once.
      await this.throttle.clear(userKey);
      throw new BadGatewayException({
        code: 'CODE_NOT_SENT',
        message:
          channel === 'WHATSAPP'
            ? 'Le code n’a pas pu partir par WhatsApp. Essayez par SMS.'
            : 'Le code n’a pas pu partir par SMS. Réessayez dans un instant.',
      });
    }
    return {
      message:
        channel === 'WHATSAPP'
          ? `Un code vient d’être envoyé sur WhatsApp au ${step.channels.WHATSAPP}.`
          : `Un code vient d’être envoyé par SMS au ${step.channels.SMS}.`,
    };
  }

  /** The code: opens the session and makes the device known for 30 days. */
  @Post('login/verify')
  @HttpCode(200)
  async loginVerify(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthenticatedUser }> {
    const failureKey = `otp:fail:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([failureKey], response);
    const step = await this.proStep(request);
    const code = readCode((body as { code?: unknown } | null)?.code);
    if (!code || !(await this.pro.verify(step, code))) {
      await this.throttle.record(
        failureKey,
        this.throttle.policies.otpFailureIp,
      );
      throw new BadRequestException(WRONG_CODE);
    }
    response.clearCookie(PRO_STEP_COOKIE, this.cookieOptions(PRO_STEP_PATH));
    await this.trustDevice(step.userId, response);
    const token = await this.startSession(step.userId, request, response);
    const user = await this.sessions.findUser(token);
    return { user: user! };
  }

  /**
   * Sends a code by SMS, to unlock sign-in or to reset the password. The
   * answer is the same whether the number has an account or not, and it does
   * not wait for the SMS, so neither its content nor its delay tells.
   */
  @Post('otp')
  @HttpCode(202)
  async requestCode(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ message: string }> {
    let input;
    try {
      input = readOtpRequest(body);
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }

    // Each SMS costs money: limited per number and per address, every request
    // counted, whether the number has an account or not.
    const phoneKey = `otp:phone:${input.phone}`;
    const ipKey = `otp:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([phoneKey, ipKey], response);
    const { otpPhone, otpIp } = this.throttle.policies;
    await this.throttle.record(phoneKey, otpPhone);
    await this.throttle.record(ipKey, otpIp);

    this.otp.issueInBackground(input.phone, input.purpose);
    return {
      message:
        'Si ce numéro a un compte, un code vient de lui être envoyé par SMS. ' +
        `Il est valable ${OTP_TTL_MINUTES} minutes.`,
    };
  }

  /** New password with a PASSWORD_RESET code; closes every other session. */
  @Post('password-reset')
  @HttpCode(200)
  async resetPassword(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthenticatedUser } | { done: true }> {
    const failureKey = `otp:fail:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([failureKey], response);

    let input;
    try {
      input = readPasswordReset(body);
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }

    const userId = await this.otp.consume(
      input.phone,
      'PASSWORD_RESET',
      input.code,
    );
    if (!userId) {
      await this.throttle.record(
        failureKey,
        this.throttle.policies.otpFailureIp,
      );
      throw new BadRequestException(WRONG_CODE);
    }

    const user = await this.auth.setPassword(userId, input.password);
    await this.sessions.closeAll(userId);
    // A new password: every device asks for a code again (ADR-121).
    await this.pro.forgetDevices(userId);
    await this.throttle.clear(`login:phone:${input.phone}`);
    // A team member then signs in with a code (ADR-101): no session, and
    // nothing in the answer says the account is the team's.
    if (user.role !== 'PROFESSIONAL') return { done: true };
    // The code by SMS proved the number on this device: it is known.
    await this.trustDevice(user.id, response);
    await this.startSession(user.id, request, response);
    return { user };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    if (token) await this.sessions.close(token);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentUser() user: AuthenticatedUser): { user: AuthenticatedUser } {
    return { user };
  }

  /**
   * The professional accepts the conditions of use and the privacy policy in
   * force (ADR-089), with an explicit true as at sign-up (ADR-031).
   */
  @Post('me/terms')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async acceptTerms(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<{ user: AuthenticatedUser }> {
    if (
      typeof body !== 'object' ||
      body === null ||
      (body as { acceptTerms?: unknown }).acceptTerms !== true
    ) {
      throw new BadRequestException({
        message: 'Vérifiez les champs indiqués.',
        fields: {
          acceptTerms:
            "Acceptez les conditions d'utilisation et la politique de confidentialité pour continuer.",
        },
      });
    }
    return { user: await this.auth.acceptTerms(user.id) };
  }

  /** The address of the signed-in account (ADR-082). */
  @Get('me/email')
  @UseGuards(SessionGuard)
  async myEmail(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ email: string | null }> {
    return { email: await this.auth.getEmail(user.id) };
  }

  /** Sets or removes it; the team receives its alerts there. */
  @Put('me/email')
  @UseGuards(SessionGuard)
  async setMyEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<{ email: string | null }> {
    let email: string | null;
    try {
      email = readEmailUpdate(body);
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }
    return { email: await this.auth.setEmail(user.id, email) };
  }

  /** When the team member chose their secret phrase (ADR-100), never the phrase. */
  @Get('me/security-phrase')
  @UseGuards(SessionGuard)
  async myPhrase(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ setAt: Date | null }> {
    return { setAt: await this.auth.phraseSetAt(user.id) };
  }

  /**
   * Chooses or changes it, confirmed by the password; the team only. Under
   * the session guard alone: a member without a phrase must reach it.
   */
  @Put('me/security-phrase')
  @UseGuards(SessionGuard)
  async setMyPhrase(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: AuthenticatedUser }> {
    if (user.role === 'PROFESSIONAL') {
      throw new ForbiddenException({
        message: "Vous n'avez pas accès à cet espace.",
      });
    }
    // Wrong passwords counted per account, as at sign-in.
    const key = `phrase:user:${user.id}`;
    await this.refuseWhileBlocked([key], response);
    try {
      const updated = await this.auth.setPhrase(user.id, readPhraseInput(body));
      if (!updated) {
        await this.throttle.record(key, this.throttle.policies.loginPhone);
        throw new UnauthorizedException({
          message: 'Mot de passe incorrect.',
          field: 'password',
        });
      }
      await this.throttle.clear(key);
      return { user: updated };
    } catch (error) {
      if (error instanceof InvalidInputError) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: error.problems,
        });
      }
      throw error;
    }
  }

  /**
   * Deletes the signed-in account, confirmed by its password: personal data is
   * erased, the row stays for the moderation log (AccountDeletionService).
   */
  @Delete('me')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async deleteMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // Wrong passwords counted per account, as at sign-in.
    const key = `delete:user:${user.id}`;
    await this.refuseWhileBlocked([key], response);

    const password =
      typeof body === 'object' &&
      body !== null &&
      typeof (body as { password?: unknown }).password === 'string'
        ? (body as { password: string }).password
        : '';
    const outcome = await this.accounts.deleteAccount(user.id, password);
    if (outcome === 'WRONG_PASSWORD') {
      await this.throttle.record(key, this.throttle.policies.loginPhone);
      throw new UnauthorizedException({
        message: 'Mot de passe incorrect.',
        field: 'password',
      });
    }
    if (outcome === 'LAST_ADMIN') {
      throw new ConflictException({
        message:
          'Vous êtes le seul administrateur actif : nommez-en un autre avant de supprimer votre compte.',
      });
    }
    await this.throttle.clear(key);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  /**
   * 429 with Retry-After while one of these keys is blocked. `unlockBySms`
   * tells the sign-in form it may offer a code by SMS instead of waiting.
   */
  private async refuseWhileBlocked(
    keys: string[],
    response: Response,
    unlockBySms = false,
  ): Promise<void> {
    const seconds = await this.throttle.retryAfter(keys);
    if (seconds > 0) {
      response.setHeader('Retry-After', String(seconds));
      throw new HttpException(
        {
          message: tooManyAttemptsMessage(seconds),
          retryAfterSeconds: seconds,
          ...(unlockBySms ? { unlockBySms: true } : {}),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * New session for this browser, replacing the one its cookie held, if any.
   * Expired rows are purged every hour by MaintenanceService.
   */
  private async proStep(request: Request): Promise<ProStep> {
    const token = readCookie(request.headers.cookie, PRO_STEP_COOKIE);
    const step = token ? await this.pro.find(token) : null;
    if (!step) {
      throw new UnauthorizedException({
        code: 'PRO_STEP_EXPIRED',
        message: PRO_STEP_GONE,
      });
    }
    return step;
  }

  private async trustDevice(userId: string, response: Response) {
    const { token, expiresAt } = await this.pro.trust(userId);
    response.cookie(DEVICE_COOKIE, token, {
      ...this.cookieOptions(DEVICE_PATH),
      expires: expiresAt,
    });
  }

  private async startSession(
    userId: string,
    request: Request,
    response: Response,
  ): Promise<string> {
    const { token, expiresAt } = await this.sessions.open(
      userId,
      readCookie(request.headers.cookie, SESSION_COOKIE),
    );
    response.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions(),
      expires: expiresAt,
    });
    return token;
  }

  private cookieOptions(path = '/'): CookieOptions {
    return {
      // Out of reach of page scripts, so an injected script cannot steal it.
      httpOnly: true,
      // Not sent with cross-site POSTs: protects the forms from CSRF.
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      path,
    };
  }
}
