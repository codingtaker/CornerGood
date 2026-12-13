import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kysely, sql } from 'kysely';
import { randomBytes } from 'node:crypto';
import type { AppEnvironment } from '../config/env.validation';
import { KYSELY } from '../database/database.module';
import type { Database } from '../database/database.types';
import { MAIL_SENDER, type MailSender } from '../mail/mail.module';
import { SMS_SENDER, type SmsSender } from '../sms/sms.module';
import { OtpService } from './otp.service';
import { spendVerificationTime, verifyPassword } from './password-hasher';
import { PhraseSealer } from './security-phrase';
import { hashToken } from './session.service';
import {
  attackAlertMessage,
  maskEmail,
  maskPhone,
  signInNoticeMessage,
  TEAM_STEP_MINUTES,
  teamCodeMessage,
  type SecurityMessage,
  type TeamChannel,
  type TeamSignInInput,
} from './team-sign-in';
import { TEAM_ALERT_AFTER } from './throttle';
import { ThrottleService } from './throttle.service';

/** A waiting step: the three elements were right, the code is still due. */
export interface TeamStep {
  stepId: string;
  userId: string;
  channels: { EMAIL: string | null; SMS: string | null };
}

/*
 * The team signs in with e-mail, phone and password, then a code received by
 * e-mail or SMS (ADR-101). Between the two, a waiting step of 10 minutes,
 * held in a cookie of which only the SHA-256 is stored.
 */
@Injectable()
export class TeamSignInService {
  private readonly logger = new Logger(TeamSignInService.name);
  private readonly sealer: PhraseSealer;
  /** The console sender writes e-mails in the logs: never a code in production. */
  private readonly mailOffered: boolean;

  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    private readonly otp: OtpService,
    private readonly throttle: ThrottleService,
    config: ConfigService<AppEnvironment, true>,
  ) {
    this.sealer = new PhraseSealer(config.get('OTP_SECRET', { infer: true }));
    this.mailOffered =
      config.get('MAIL_PROVIDER', { infer: true }) !== 'console' ||
      config.get('NODE_ENV', { infer: true }) !== 'production';
  }

  /**
   * The id of the active team member with these three elements, or null.
   * One password check whatever is wrong, so the delay tells nothing.
   */
  async check(input: TeamSignInInput): Promise<string | null> {
    const user = await this.db
      .selectFrom('users')
      .select(['id', 'email', 'role', 'is_active', 'password_hash'])
      .where('phone', '=', input.phone)
      .executeTakeFirst();
    if (!user) {
      await spendVerificationTime(input.password);
      return null;
    }
    const passwordMatches = await verifyPassword(
      input.password,
      user.password_hash,
    );
    const right =
      passwordMatches &&
      user.is_active &&
      user.role !== 'PROFESSIONAL' &&
      user.email !== null &&
      user.email.toLowerCase() === input.email;
    return right ? user.id : null;
  }

  /**
   * The active team accounts a failed attempt aimed at: the one with this
   * phone, and the one with this e-mail (ADR-102).
   */
  async targets(input: { phone: string; email?: string }): Promise<string[]> {
    const rows = await this.db
      .selectFrom('users')
      .select('id')
      .where('is_active', '=', true)
      .where('role', '<>', 'PROFESSIONAL')
      .where((eb) =>
        input.email
          ? eb.or([
              eb('phone', '=', input.phone),
              eb(sql<string>`lower(email)`, '=', input.email),
            ])
          : eb('phone', '=', input.phone),
      )
      .execute();
    return rows.map((row) => row.id);
  }

  /**
   * Counts one failure aimed at these team accounts, never blocking them
   * (ADR-102). From the TEAM_ALERT_AFTER-th in 24 hours, an alert with the
   * phrase, one per hour at most: the counters are atomic, so two requests
   * at once cannot both send it.
   */
  async recordFailure(userIds: string[]): Promise<void> {
    const { teamAccountFailures, teamAlert } = this.throttle.policies;
    for (const userId of userIds) {
      const failures = await this.throttle.record(
        `team-fail:user:${userId}`,
        teamAccountFailures,
      );
      if (failures < TEAM_ALERT_AFTER) continue;
      const alerts = await this.throttle.record(
        `team-alert:user:${userId}`,
        teamAlert,
      );
      if (alerts === 1) {
        this.inBackground(
          this.mailUser(userId, (phrase) =>
            attackAlertMessage(phrase, failures),
          ),
          'an attack alert',
        );
      }
    }
  }

  /** The notice « Nouvelle connexion », after the code (ADR-102). */
  noticeInBackground(userId: string, at: Date): void {
    this.inBackground(
      this.mailUser(userId, (phrase) => signInNoticeMessage(phrase, at)),
      'a sign-in notice',
    );
  }

  /** An e-mail to this member, opened by their phrase. */
  private async mailUser(
    userId: string,
    build: (phrase: string | null) => SecurityMessage,
  ): Promise<void> {
    const user = await this.db
      .selectFrom('users')
      .select(['email', 'security_phrase_sealed'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    if (!user.email) return;
    const message = build(
      user.security_phrase_sealed
        ? this.sealer.open(user.security_phrase_sealed)
        : null,
    );
    await this.mail.send({
      to: user.email,
      subject: message.subject,
      text: message.text,
      html: message.html,
      logText: message.logText,
    });
  }

  private inBackground(work: Promise<void>, what: string): void {
    work.catch((error: unknown) => {
      this.logger.error(`Could not send ${what}: ${(error as Error).message}`);
    });
  }

  /** Opens the waiting step; a member has one at most. */
  async open(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + TEAM_STEP_MINUTES * 60_000);
    await this.db.transaction().execute(async (trx) => {
      await trx
        .deleteFrom('team_sign_in_steps')
        .where('user_id', '=', userId)
        .execute();
      await trx
        .insertInto('team_sign_in_steps')
        .values({
          user_id: userId,
          token_hash: hashToken(token),
          expires_at: expiresAt,
        })
        .execute();
    });
    return { token, expiresAt };
  }

  /** The live step of this cookie, or null (unknown, expired, closed account). */
  async find(token: string): Promise<TeamStep | null> {
    const row = await this.db
      .selectFrom('team_sign_in_steps')
      .innerJoin('users', 'users.id', 'team_sign_in_steps.user_id')
      .select([
        'team_sign_in_steps.id as stepId',
        'users.id as userId',
        'users.email',
        'users.phone',
      ])
      .where('team_sign_in_steps.token_hash', '=', hashToken(token))
      .where('team_sign_in_steps.expires_at', '>', sql<Date>`now()`)
      .where('users.is_active', '=', true)
      .where('users.role', '<>', 'PROFESSIONAL')
      .executeTakeFirst();
    if (!row) return null;
    return {
      stepId: row.stepId,
      userId: row.userId,
      channels: {
        EMAIL: row.email && this.mailOffered ? maskEmail(row.email) : null,
        SMS: row.phone ? maskPhone(row.phone) : null,
      },
    };
  }

  /**
   * Sends a new code by the chosen way, the secret phrase first. False when
   * that way is not offered.
   */
  async sendCode(step: TeamStep, channel: TeamChannel): Promise<boolean> {
    if (!step.channels[channel]) return false;
    const user = await this.db
      .selectFrom('users')
      .select(['email', 'phone', 'security_phrase_sealed'])
      .where('id', '=', step.userId)
      .executeTakeFirstOrThrow();
    const phrase = user.security_phrase_sealed
      ? this.sealer.open(user.security_phrase_sealed)
      : null;
    const { code } = await this.otp.create(
      step.userId,
      'TEAM_SIGN_IN',
      TEAM_STEP_MINUTES,
    );
    const message = teamCodeMessage(phrase, code);
    if (channel === 'EMAIL' && user.email) {
      await this.mail.send({
        to: user.email,
        subject: message.subject,
        text: message.text,
        html: message.html,
        logText: message.logText,
      });
    } else if (user.phone) {
      await this.sms.send(user.phone, message.text, message.logText);
    }
    return true;
  }

  /** Starts sendCode() without waiting for it; failures are logged. */
  sendInBackground(step: TeamStep, channel: TeamChannel): void {
    this.sendCode(step, channel).catch((error: unknown) => {
      this.logger.error(
        `Could not send a team sign-in code by ${channel}: ${(error as Error).message}`,
      );
    });
  }

  /** True when the code is right: the step is then closed. */
  async verify(step: TeamStep, code: string): Promise<boolean> {
    const userId = await this.otp.consumeForUser(
      step.userId,
      'TEAM_SIGN_IN',
      code,
    );
    if (!userId) return false;
    await this.db
      .deleteFrom('team_sign_in_steps')
      .where('id', '=', step.stepId)
      .execute();
    await this.db
      .updateTable('users')
      .set({ last_login_at: sql<Date>`now()` })
      .where('id', '=', userId)
      .execute();
    return true;
  }

  async close(token: string): Promise<void> {
    await this.db
      .deleteFrom('team_sign_in_steps')
      .where('token_hash', '=', hashToken(token))
      .execute();
  }

  /** Steps out of date for a day serve no purpose. */
  async purgeExpired(): Promise<void> {
    await this.db
      .deleteFrom('team_sign_in_steps')
      .where('expires_at', '<', sql<Date>`now()`)
      .execute();
  }
}
