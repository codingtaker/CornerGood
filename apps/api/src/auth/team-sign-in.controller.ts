import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import type { AppEnvironment } from '../config/env.validation';
import { readCode } from './account-input';
import { readCookie } from './auth.guard';
import { SESSION_COOKIE, SessionService } from './session.service';
import { readChannel, readTeamSignIn } from './team-sign-in';
import { TeamSignInService, type TeamStep } from './team-sign-in.service';
import { clientKey, tooManyAttemptsMessage } from './throttle';
import { ThrottleService } from './throttle.service';

/** The cookie of the waiting step, sent only to these routes. */
export const TEAM_STEP_COOKIE = 'cg_team_step';
const TEAM_STEP_PATH = '/api/v1/auth/team';

/** Whatever is wrong among the three: the same answer (ADR-101). */
export const TEAM_SIGN_IN_FAILED =
  'Ces informations ne permettent pas de vous connecter.';
const STEP_GONE =
  'Cette étape a expiré. Recommencez la connexion depuis le début.';
const WRONG_CODE = { message: 'Code incorrect ou expiré.', field: 'code' };

/**
 * Sign-in of the team in four elements (ADR-101): POST login (e-mail, phone,
 * password), POST code (by e-mail or SMS), POST verify (the code).
 */
@Controller('auth/team')
export class TeamSignInController {
  constructor(
    private readonly team: TeamSignInService,
    private readonly sessions: SessionService,
    private readonly throttle: ThrottleService,
    private readonly config: ConfigService<AppEnvironment, true>,
  ) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ channels: TeamStep['channels'] }> {
    // Per address only: the account itself is never blocked, so whoever
    // knows a number cannot lock its owner out.
    const ipKey = `team-login:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([ipKey], response);
    const input = readTeamSignIn(body);
    const userId = input ? await this.team.check(input) : null;
    if (!userId) {
      await this.throttle.record(ipKey, this.throttle.policies.teamLoginIp);
      // Counted on the account aimed at, never blocking it; an alert from
      // the fifth failure in 24 hours (ADR-102).
      if (input) await this.team.recordFailure(await this.team.targets(input));
      throw new UnauthorizedException({ message: TEAM_SIGN_IN_FAILED });
    }
    const { token, expiresAt } = await this.team.open(userId);
    response.cookie(TEAM_STEP_COOKIE, token, {
      ...this.cookieOptions(TEAM_STEP_PATH),
      expires: expiresAt,
    });
    const step = await this.team.find(token);
    return { channels: step!.channels };
  }

  /** A code by the chosen way. Not awaited: the answer says nothing more. */
  @Post('code')
  @HttpCode(202)
  async code(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ message: string }> {
    const step = await this.step(request);
    const channel = readChannel(body);
    if (!channel || !step.channels[channel]) {
      throw new BadRequestException({
        message: 'Choisissez l’e-mail ou le SMS.',
        field: 'channel',
      });
    }
    // Each SMS costs money: one code, then 1, 2, 4… minutes before the next.
    const userKey = `team-code:user:${step.userId}`;
    const ipKey = `otp:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([userKey, ipKey], response);
    await this.throttle.record(userKey, this.throttle.policies.teamCode);
    await this.throttle.record(ipKey, this.throttle.policies.otpIp);
    this.team.sendInBackground(step, channel);
    return {
      message:
        channel === 'EMAIL'
          ? `Un code vient d’être envoyé à ${step.channels.EMAIL}.`
          : `Un code vient d’être envoyé par SMS au ${step.channels.SMS}.`,
    };
  }

  @Post('verify')
  @HttpCode(200)
  async verify(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ ok: true }> {
    const failureKey = `otp:fail:ip:${clientKey(request.ip)}`;
    await this.refuseWhileBlocked([failureKey], response);
    const step = await this.step(request);
    const code = readCode((body as { code?: unknown } | null)?.code);
    if (!code || !(await this.team.verify(step, code))) {
      await this.throttle.record(
        failureKey,
        this.throttle.policies.otpFailureIp,
      );
      throw new BadRequestException(WRONG_CODE);
    }
    response.clearCookie(TEAM_STEP_COOKIE, this.cookieOptions(TEAM_STEP_PATH));
    const { token, expiresAt } = await this.sessions.open(
      step.userId,
      readCookie(request.headers.cookie, SESSION_COOKIE),
      true,
    );
    this.team.noticeInBackground(step.userId, new Date());
    response.cookie(SESSION_COOKIE, token, {
      ...this.cookieOptions('/'),
      expires: expiresAt,
    });
    return { ok: true };
  }

  private async step(request: Request): Promise<TeamStep> {
    const token = readCookie(request.headers.cookie, TEAM_STEP_COOKIE);
    const step = token ? await this.team.find(token) : null;
    if (!step) {
      throw new UnauthorizedException({
        code: 'TEAM_STEP_EXPIRED',
        message: STEP_GONE,
      });
    }
    return step;
  }

  private async refuseWhileBlocked(
    keys: string[],
    response: Response,
  ): Promise<void> {
    const seconds = await this.throttle.retryAfter(keys);
    if (seconds > 0) {
      response.setHeader('Retry-After', String(seconds));
      throw new HttpException(
        {
          message: tooManyAttemptsMessage(seconds),
          retryAfterSeconds: seconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private cookieOptions(path: string): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('NODE_ENV', { infer: true }) === 'production',
      path,
    };
  }
}
