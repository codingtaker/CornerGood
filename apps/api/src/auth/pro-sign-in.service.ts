import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { randomBytes } from 'node:crypto';
import { KYSELY } from '../database/database.module';
import type { Database } from '../database/database.types';
import {
  SMS_SENDER,
  WHATSAPP_SENDER,
  type SmsSender,
  type WhatsappSender,
} from '../sms/sms.module';
import { OTP_TTL_MINUTES, OtpService, otpMessage } from './otp.service';
import { hashToken } from './session.service';
import { maskPhone } from './team-sign-in';

/** The waiting step lasts as long as a code: 10 minutes. */
export const PRO_STEP_MINUTES = OTP_TTL_MINUTES;
/** A device where the code was entered asks for none again for 30 days. */
export const TRUSTED_DEVICE_DAYS = 30;

export const PRO_CHANNELS = ['WHATSAPP', 'SMS'] as const;
export type ProChannel = (typeof PRO_CHANNELS)[number];

/** The channel in a request body, or null. */
export function readProChannel(body: unknown): ProChannel | null {
  const value =
    body && typeof body === 'object'
      ? (body as { channel?: unknown }).channel
      : undefined;
  return (PRO_CHANNELS as readonly unknown[]).includes(value)
    ? (value as ProChannel)
    : null;
}

/** A waiting step: the number and password were right, the code is due. */
export interface ProStep {
  stepId: string;
  userId: string;
  /** The masked number for each way offered; null when not offered. */
  channels: { WHATSAPP: string | null; SMS: string | null };
}

/*
 * A professional on a new device signs in with the number, the password,
 * then a code received by WhatsApp or SMS (ADR-121), as the team does
 * (ADR-101). Between the two, a waiting step of 10 minutes; after the code,
 * the device is known for 30 days. Cookies only: their SHA-256 is stored.
 */
@Injectable()
export class ProSignInService {
  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(WHATSAPP_SENDER) private readonly whatsapp: WhatsappSender,
    private readonly otp: OtpService,
  ) {}

  /** True when this cookie is a known device of this account. */
  async isTrusted(token: string | null, userId: string): Promise<boolean> {
    if (!token) return false;
    const row = await this.db
      .selectFrom('trusted_devices')
      .select('id')
      .where('token_hash', '=', hashToken(token))
      .where('user_id', '=', userId)
      .where('expires_at', '>', sql<Date>`now()`)
      .executeTakeFirst();
    return row !== undefined;
  }

  /** Opens the waiting step; an account has one at most. */
  async open(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + PRO_STEP_MINUTES * 60_000);
    await this.db.transaction().execute(async (trx) => {
      await trx
        .deleteFrom('pro_sign_in_steps')
        .where('user_id', '=', userId)
        .execute();
      await trx
        .insertInto('pro_sign_in_steps')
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
  async find(token: string): Promise<ProStep | null> {
    const row = await this.db
      .selectFrom('pro_sign_in_steps')
      .innerJoin('users', 'users.id', 'pro_sign_in_steps.user_id')
      .select([
        'pro_sign_in_steps.id as stepId',
        'users.id as userId',
        'users.phone',
      ])
      .where('pro_sign_in_steps.token_hash', '=', hashToken(token))
      .where('pro_sign_in_steps.expires_at', '>', sql<Date>`now()`)
      .where('users.is_active', '=', true)
      .where('users.role', '=', 'PROFESSIONAL')
      .executeTakeFirst();
    if (!row) return null;
    // Every professional has a number; without one, no way is offered.
    const masked = row.phone ? maskPhone(row.phone) : null;
    return {
      stepId: row.stepId,
      userId: row.userId,
      channels: {
        WHATSAPP: this.whatsapp.whatsappEnabled ? masked : null,
        SMS: masked,
      },
    };
  }

  /**
   * Sends a new code by the chosen way; the previous one stops working.
   * False when that way is not offered. Throws when the provider refuses,
   * so the page can offer the other way.
   */
  async sendCode(step: ProStep, channel: ProChannel): Promise<boolean> {
    if (!step.channels[channel]) return false;
    const user = await this.db
      .selectFrom('users')
      .select('phone')
      .where('id', '=', step.userId)
      .executeTakeFirstOrThrow();
    if (!user.phone) return false;
    const { code } = await this.otp.create(
      step.userId,
      'PRO_SIGN_IN',
      PRO_STEP_MINUTES,
    );
    if (channel === 'WHATSAPP') {
      await this.whatsapp.sendCode(user.phone, code);
    } else {
      await this.sms.send(user.phone, otpMessage(code, 'PRO_SIGN_IN'));
    }
    return true;
  }

  /** True when the code is right: the step is then closed. */
  async verify(step: ProStep, code: string): Promise<boolean> {
    const userId = await this.otp.consumeForUser(
      step.userId,
      'PRO_SIGN_IN',
      code,
    );
    if (!userId) return false;
    await this.db
      .deleteFrom('pro_sign_in_steps')
      .where('id', '=', step.stepId)
      .execute();
    return true;
  }

  /** Marks this device as known for 30 days; returns its cookie value. */
  async trust(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + TRUSTED_DEVICE_DAYS * 24 * 3600_000,
    );
    await this.db
      .insertInto('trusted_devices')
      .values({
        user_id: userId,
        token_hash: hashToken(token),
        expires_at: expiresAt,
      })
      .execute();
    return { token, expiresAt };
  }

  /** After a new password: every device asks for a code again. */
  async forgetDevices(userId: string): Promise<void> {
    await this.db
      .deleteFrom('trusted_devices')
      .where('user_id', '=', userId)
      .execute();
  }

  /** Steps and devices out of date serve no purpose. */
  async purgeExpired(): Promise<void> {
    await this.db
      .deleteFrom('pro_sign_in_steps')
      .where('expires_at', '<', sql<Date>`now()`)
      .execute();
    await this.db
      .deleteFrom('trusted_devices')
      .where('expires_at', '<', sql<Date>`now()`)
      .execute();
  }
}
