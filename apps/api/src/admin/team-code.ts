import { Kysely } from 'kysely';
import type { Database } from '../database/database.types';
import { OtpService } from '../auth/otp.service';
import { TEAM_STEP_MINUTES } from '../auth/team-sign-in';
import { FirstAdminError } from './first-admin';

/**
 * The last resort of the team sign-in (ADR-101): when neither the e-mail nor
 * the SMS arrives, a TEAM_SIGN_IN code read on the server itself, by whoever
 * has SSH access. Typed on the site after the three elements ("J'ai déjà un
 * code"). An active team account only.
 */
export async function issueTeamCode(
  db: Kysely<Database>,
  otp: OtpService,
  phone: string,
): Promise<{ code: string; expiresAt: Date; fullName: string }> {
  const user = await db
    .selectFrom('users')
    .select(['id', 'full_name'])
    .where('phone', '=', phone)
    .where('is_active', '=', true)
    .where('role', '<>', 'PROFESSIONAL')
    .executeTakeFirst();
  if (!user) {
    throw new FirstAdminError(
      `No active team account has the number ${phone}.`,
    );
  }
  const issued = await otp.create(user.id, 'TEAM_SIGN_IN', TEAM_STEP_MINUTES);
  return { ...issued, fullName: user.full_name };
}
