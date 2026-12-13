import { createDatabasePool } from '../database/database.module';
import { createKysely } from '../database/kysely';
import { readDatabaseUrl } from '../database/load-env';
import { recoverAdmin } from './admin-recovery';
import {
  checkTypedPassword,
  FirstAdminError,
  MIN_PASSWORD_LENGTH,
  readRecoveryEmail,
  readRecoveryPhone,
} from './first-admin';
import { readHiddenLine } from './hidden-prompt';

// Usage: npm run admin:recover, with ADMIN_PHONE set to the phone of the
// administrator account to restore, and ADMIN_EMAIL, optional, to set its
// e-mail. The new password is typed at the prompt.
async function readInput(): Promise<{
  phone: string;
  email: string | null;
  password: string;
}> {
  const phone = readRecoveryPhone(process.env);
  const email = readRecoveryEmail(process.env);
  console.log(`Restoring the administrator account ${phone}.`);
  if (email) console.log(`Its e-mail will be ${email}.`);
  const password = await readHiddenLine(
    `New password (${MIN_PASSWORD_LENGTH} characters or more, not shown): `,
  );
  const confirmation = await readHiddenLine('Type it again: ');
  checkTypedPassword(password, confirmation);
  return { phone, email, password };
}

async function main(): Promise<void> {
  const databaseUrl = readDatabaseUrl(); // also loads the root .env file

  let input: { phone: string; email: string | null; password: string };
  try {
    input = await readInput();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
    return;
  }

  const db = createKysely(createDatabasePool(databaseUrl));
  try {
    const { wasActive, hasEmail } = await recoverAdmin(
      db,
      input.phone,
      input.password,
      input.email,
    );
    console.log(
      wasActive
        ? `New password set for ${input.phone}; its sessions are closed.`
        : `Account ${input.phone} reactivated with a new password; its sessions are closed.`,
    );
    if (input.email) console.log(`E-mail set to ${input.email}.`);
    if (!hasEmail) {
      console.log(
        'Warning: this account has no e-mail, so the team page refuses it.' +
          ' Run again with ADMIN_EMAIL=your.address@example.org.',
      );
    }
  } catch (error) {
    console.error(
      error instanceof FirstAdminError
        ? error.message
        : `Could not restore the administrator: ${(error as Error).message}`,
    );
    process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}

void main();
