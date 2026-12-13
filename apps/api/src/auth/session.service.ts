import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { createHash, randomBytes } from 'node:crypto';
import { KYSELY } from '../database/database.module';
import { Database, UserRole } from '../database/database.types';
import { AuthenticatedUser, toAuthenticatedUser } from './credentials';

/*
 * Server-side sessions (ADR-021). The browser holds a random token in an
 * HttpOnly cookie; the database holds only its SHA-256, so a leaked database
 * opens no session.
 */

export const SESSION_COOKIE = 'cg_session';
export const SESSION_DAYS = 30;
/**
 * The team's sessions last 12 hours (ADR-040): a lost phone opens the
 * back-office for half a day at most. Checked on every request too, so a
 * professional promoted to moderator does not keep a 30-day session.
 */
export const STAFF_SESSION_HOURS = 12;

/** How long a new session of this role lasts, in milliseconds. */
export function sessionLifetimeMs(role: UserRole): number {
  return role === 'PROFESSIONAL'
    ? SESSION_DAYS * 86_400_000
    : STAFF_SESSION_HOURS * 3_600_000;
}
/** Open sessions kept per account; the oldest go first beyond it. */
export const MAX_SESSIONS_PER_USER = 10;
const TOKEN_BYTES = 32;

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

@Injectable()
export class SessionService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  /**
   * Opens a session and returns the token to put in the cookie.
   * `previousToken` is the session cookie the browser already had: it is
   * closed, so signing in again on a device never leaves an old session open.
   * Beyond MAX_SESSIONS_PER_USER, the account's oldest sessions are closed.
   */
  async open(
    userId: string,
    previousToken: string | null = null,
    teamVerified = false,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const { role } = await this.db
      .selectFrom('users')
      .select('role')
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    const expiresAt = new Date(Date.now() + sessionLifetimeMs(role));

    await this.db.transaction().execute(async (trx) => {
      if (previousToken) {
        await trx
          .deleteFrom('sessions')
          .where('token_hash', '=', hashToken(previousToken))
          .execute();
      }
      await trx
        .insertInto('sessions')
        .values({
          token_hash: hashToken(token),
          user_id: userId,
          expires_at: expiresAt,
          team_verified: teamVerified,
        })
        .execute();
      await trx
        .deleteFrom('sessions')
        .where('user_id', '=', userId)
        .where('token_hash', 'in', (eb) =>
          eb
            .selectFrom('sessions')
            .select('token_hash')
            .where('user_id', '=', userId)
            .orderBy('created_at', 'desc')
            .offset(MAX_SESSIONS_PER_USER),
        )
        .execute();
    });
    return { token, expiresAt };
  }

  /** The user of a valid session, or null (unknown, expired, or deactivated). */
  async findUser(token: string): Promise<AuthenticatedUser | null> {
    const row = await this.db
      .selectFrom('sessions')
      .innerJoin('users', 'users.id', 'sessions.user_id')
      .select([
        'users.id',
        'users.role',
        'users.full_name',
        'users.terms_version',
        'users.security_phrase_set_at',
      ])
      .where('sessions.token_hash', '=', hashToken(token))
      .where('sessions.expires_at', '>', sql<Date>`now()`)
      .where((eb) =>
        eb.or([
          eb('users.role', '=', 'PROFESSIONAL'),
          // The team: only a session opened with a code (ADR-101).
          eb.and([
            eb('sessions.team_verified', '=', true),
            eb(
              'sessions.created_at',
              '>',
              sql<Date>`now() - ${STAFF_SESSION_HOURS}::int * interval '1 hour'`,
            ),
          ]),
        ]),
      )
      .where('users.is_active', '=', true)
      .executeTakeFirst();
    return row ? toAuthenticatedUser(row) : null;
  }

  async close(token: string): Promise<void> {
    await this.db
      .deleteFrom('sessions')
      .where('token_hash', '=', hashToken(token))
      .execute();
  }

  /** Signs the account out everywhere (e.g. after a password change). */
  async closeAll(userId: string): Promise<void> {
    await this.db
      .deleteFrom('sessions')
      .where('user_id', '=', userId)
      .execute();
  }

  /** Expired rows serve no purpose; cheap thanks to sessions_expires_at_idx. */
  async purgeExpired(): Promise<void> {
    await this.db
      .deleteFrom('sessions')
      .where('expires_at', '<=', sql<Date>`now()`)
      .execute();
  }
}
