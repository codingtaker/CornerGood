import { Kysely } from 'kysely';
import { randomBytes } from 'node:crypto';
import { hashToken } from '../../src/auth/session.service';
import { Database } from '../../src/database/database.types';

/**
 * The columns of a team member who has chosen their secret phrase (ADR-100):
 * without one, the back-office refuses them. Spread into the row of every
 * team member a test creates; the sealed bytes are not read here.
 */
export function phraseChosen(role: string): {
  security_phrase_sealed?: Buffer;
  security_phrase_set_at?: Date;
} {
  return role === 'PROFESSIONAL'
    ? {}
    : {
        security_phrase_sealed: Buffer.from('phrase de test'),
        security_phrase_set_at: new Date(),
      };
}

/**
 * A session of a team member as the team sign-in opens it, with its code
 * (ADR-101), for the tests that are not about signing in. Returns the cookie.
 */
export async function teamCookie(
  db: Kysely<Database>,
  phone: string,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const { id } = await db
    .selectFrom('users')
    .select('id')
    .where('phone', '=', `+228${phone.replace(/\D/g, '').slice(-8)}`)
    .executeTakeFirstOrThrow();
  await db
    .insertInto('sessions')
    .values({
      token_hash: hashToken(token),
      user_id: id,
      expires_at: new Date(Date.now() + 12 * 3600_000),
      team_verified: true,
    })
    .execute();
  return `cg_session=${token}`;
}

/**
 * The cookie of a device where this professional already entered a sign-in
 * code (ADR-121): with it, the number and password open the session at once.
 * The tests of the code itself are in auth.db-spec.ts.
 */
export async function deviceCookie(
  db: Kysely<Database>,
  phone: string,
): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const { id } = await db
    .selectFrom('users')
    .select('id')
    .where('phone', '=', `+228${phone.replace(/\D/g, '').slice(-8)}`)
    .executeTakeFirstOrThrow();
  await db
    .insertInto('trusted_devices')
    .values({
      token_hash: hashToken(token),
      user_id: id,
      expires_at: new Date(Date.now() + 24 * 3600_000),
    })
    .execute();
  return `cg_device=${token}`;
}
