import type { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { createDatabasePool } from '../database/database.module';
import { createKysely } from '../database/kysely';
import { readDatabaseUrl } from '../database/load-env';
import { OtpService } from '../auth/otp.service';
import type { SmsSender } from '../sms/sms.module';
import { FirstAdminError, readRecoveryPhone } from './first-admin';
import { issueTeamCode } from './team-code';

// Usage: npm run admin:code, with ADMIN_PHONE set to the phone of the team
// account. Start the sign-in on the site first (e-mail, phone, password),
// then type the code printed here under « J'ai déjà un code ».
async function main(): Promise<void> {
  const databaseUrl = readDatabaseUrl(); // also loads the root .env file
  let phone: string;
  const secret = process.env.OTP_SECRET ?? '';
  try {
    phone = readRecoveryPhone(process.env);
    if (secret.length < 32) {
      throw new FirstAdminError('OTP_SECRET is missing from the .env file.');
    }
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
    return;
  }

  const db = createKysely(createDatabasePool(databaseUrl));
  // Nothing is sent: the code is printed here only.
  const noSms: SmsSender = { send: () => Promise.resolve() };
  const config = {
    get: () => secret,
  } as unknown as ConfigService<AppEnvironment, true>;
  try {
    const issued = await issueTeamCode(
      db,
      new OtpService(db, noSms, config),
      phone,
    );
    console.log(
      `Sign-in code for ${issued.fullName}: ${issued.code} ` +
        `(valid until ${issued.expiresAt.toISOString()}, single use).`,
    );
  } catch (error) {
    console.error(
      error instanceof FirstAdminError
        ? error.message
        : `Could not issue a code: ${(error as Error).message}`,
    );
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}

void main();
