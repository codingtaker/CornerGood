import { Kysely } from 'kysely';
import { Database, UserRole } from '../database/database.types';
import { TERMS_VERSION } from './account-input';
import { spendVerificationTime, verifyPassword } from './password-hasher';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  fullName: string;
  /**
   * A professional who has not accepted the conditions of use in force
   * (ADR-089): an account created for them by the team, or one that
   * accepted an older version. The professional space waits for it.
   */
  termsPending: boolean;
  /**
   * A team member without a secret phrase (ADR-100): the back-office waits
   * until they choose one.
   */
  phrasePending: boolean;
}

/** The columns that make an AuthenticatedUser. */
export const AUTHENTICATED_USER_COLUMNS = [
  'id',
  'role',
  'full_name',
  'terms_version',
  'security_phrase_set_at',
] as const;

export function toAuthenticatedUser(row: {
  id: string;
  role: UserRole;
  full_name: string;
  terms_version: string | null;
  security_phrase_set_at: Date | null;
}): AuthenticatedUser {
  return {
    id: row.id,
    role: row.role,
    fullName: row.full_name,
    termsPending:
      row.role === 'PROFESSIONAL' && row.terms_version !== TERMS_VERSION,
    phrasePending:
      row.role !== 'PROFESSIONAL' && row.security_phrase_set_at === null,
  };
}

/**
 * Checks a phone and password for sign-in (S2). Returns the user, or null for
 * every kind of failure: unknown phone, wrong password, deactivated account.
 * The caller answers all of them with the same message.
 *
 * Every call does exactly one scrypt verification, against a dummy hash when
 * no account matches, so the response time does not reveal which numbers have
 * an account. A deactivated account is checked like any other for the same
 * reason.
 *
 * @param phone already normalised to E.164 (+228…), as stored in users.phone.
 */
export async function checkCredentials(
  db: Kysely<Database>,
  phone: string,
  password: string,
): Promise<AuthenticatedUser | null> {
  const user = await db
    .selectFrom('users')
    .select([...AUTHENTICATED_USER_COLUMNS, 'is_active', 'password_hash'])
    .where('phone', '=', phone)
    .executeTakeFirst();

  if (!user) {
    await spendVerificationTime(password);
    return null;
  }

  const passwordMatches = await verifyPassword(password, user.password_hash);
  if (!passwordMatches || !user.is_active) return null;
  return toAuthenticatedUser(user);
}
