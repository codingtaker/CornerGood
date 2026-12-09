import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { normalisePhone } from '../auth/account-input';
import { createDatabasePool } from '../database/database.module';
import { createKysely } from '../database/kysely';
import { readDatabaseUrl } from '../database/load-env';
import { LocalDiskStorage } from '../media/media-storage';
import { accountsSheet } from './accounts-sheet';
import {
  ActorsFileError,
  completeCredentials,
  importActors,
  ImportOutcome,
  readActorsFile,
  recatalogueActors,
  RecatalogueOutcome,
} from './actors-import';
import { workbook } from './xlsx';

/*
 * Import of the field survey actors (ADR-090), in three steps (README):
 *
 *   npm run import:actors -- prepare --data <entreprises.json> --credentials <comptes.json>
 *     Chooses the passwords, no database. Run again, it keeps them.
 *   npm run import:actors -- run --data <file> --photos <folder> --credentials <file>
 *                            --report <rapport.json> --admin <phone of the administrator>
 *     Creates the accounts and listings in the database of DATABASE_URL, the
 *     photos in MEDIA_DIR. Run again, it skips what is there.
 *   npm run import:actors -- sheet --data <file> --credentials <file> --report <file>
 *                              --site <https://…> --out <comptes.xlsx>
 *     The accounts document, with a message ready to send to each actor.
 *   npm run import:actors -- recatalogue --data <file> --report <file> --admin <phone>
 *     After the catalogue grew (ADR-063, ADR-065): the subcategory and the
 *     services of the file, on the imported listings nobody has touched yet.
 *
 * The credentials file and the document hold passwords: off the repository.
 */

function option(args: string[], name: string): string {
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? args[index + 1] : undefined;
  if (!value || value.startsWith('--')) {
    throw new ActorsFileError(`Missing --${name} <value>.`);
  }
  return value;
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(resolve(path), 'utf8')) as unknown;
}

function writePrivate(path: string, content: string | Buffer): void {
  // Readable by its owner only: it holds passwords.
  writeFileSync(resolve(path), content, { mode: 0o600 });
}

function prepare(args: string[]): void {
  const actors = readActorsFile(readJson(option(args, 'data')));
  const path = option(args, 'credentials');
  const existing = existsSync(path)
    ? (readJson(path) as Record<string, string>)
    : {};
  const credentials = completeCredentials(actors, existing);
  writePrivate(path, `${JSON.stringify(credentials, null, 2)}\n`);
  const added = Object.keys(credentials).filter((k) => !existing[k]).length;
  console.log(
    `${Object.keys(credentials).length} accounts have a password (${added} new) in ${path}.`,
  );
}

async function run(args: string[]): Promise<void> {
  const actors = readActorsFile(readJson(option(args, 'data')));
  const credentials = readJson(option(args, 'credentials')) as Record<
    string,
    string
  >;
  const photosDir = resolve(option(args, 'photos'));
  const reportPath = option(args, 'report');
  const adminPhone = normalisePhone(option(args, 'admin'));
  if (!adminPhone) throw new ActorsFileError('--admin must be a phone number.');

  const databaseUrl = readDatabaseUrl(); // also loads the root .env file
  const mediaDir = process.env.MEDIA_DIR?.trim() || '../../var/media';
  const db = createKysely(createDatabasePool(databaseUrl));
  try {
    const admin = await findAdmin(db, adminPhone);
    const outcomes = await importActors(db, {
      actors,
      photosDir,
      credentials,
      adminId: admin.id,
      storage: new LocalDiskStorage(mediaDir),
    });
    writeFileSync(
      resolve(reportPath),
      `${JSON.stringify(outcomes, null, 2)}\n`,
    );
    const count = (status: ImportOutcome['status']) =>
      outcomes.filter((o) => o.status === status).length;
    console.log(
      `Created ${count('CREATED')}, already there ${count('ALREADY_IMPORTED')}, number taken ${count('PHONE_TAKEN')}, failed ${count('FAILED')}. Report: ${reportPath}`,
    );
    for (const o of outcomes.filter((o) => o.status !== 'CREATED')) {
      console.log(`- ${o.key}: ${o.status}${o.error ? ` (${o.error})` : ''}`);
    }
    for (const o of outcomes.filter((o) => o.slug && !o.published)) {
      console.log(
        `- ${o.key}: draft, no number yet; add it from your pro space, then publish`,
      );
    }
    if (count('FAILED') > 0) process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}

async function findAdmin(
  db: ReturnType<typeof createKysely>,
  phone: string,
): Promise<{ id: string }> {
  const admin = await db
    .selectFrom('users')
    .select('id')
    .where('phone', '=', phone)
    .where('role', '=', 'ADMIN')
    .where('is_active', '=', true)
    .executeTakeFirst();
  if (!admin) {
    throw new ActorsFileError(
      `No active administrator has the number ${phone}.`,
    );
  }
  return admin;
}

async function recatalogue(args: string[]): Promise<void> {
  const actors = readActorsFile(readJson(option(args, 'data')));
  const reportPath = option(args, 'report');
  const adminPhone = normalisePhone(option(args, 'admin'));
  if (!adminPhone) throw new ActorsFileError('--admin must be a phone number.');

  const db = createKysely(createDatabasePool(readDatabaseUrl()));
  try {
    const admin = await findAdmin(db, adminPhone);
    const outcomes = await recatalogueActors(db, actors, admin.id);
    writeFileSync(
      resolve(reportPath),
      `${JSON.stringify(outcomes, null, 2)}
`,
    );
    const count = (status: RecatalogueOutcome['status']) =>
      outcomes.filter((o) => o.status === status).length;
    console.log(
      `Updated ${count('UPDATED')}, unchanged ${count('UNCHANGED')}, taken over by their professional ${count('OWNER_ACTIVE')}, not found ${count('NOT_FOUND')}, failed ${count('FAILED')}. Report: ${reportPath}`,
    );
    for (const o of outcomes.filter(
      (o) => o.status !== 'UPDATED' && o.status !== 'UNCHANGED',
    )) {
      console.log(`- ${o.key}: ${o.status}${o.error ? ` (${o.error})` : ''}`);
    }
    if (count('FAILED') > 0) process.exitCode = 1;
  } finally {
    await db.destroy();
  }
}

function sheet(args: string[]): void {
  const actors = readActorsFile(readJson(option(args, 'data')));
  const credentials = readJson(option(args, 'credentials')) as Record<
    string,
    string
  >;
  const outcomes = readJson(option(args, 'report')) as ImportOutcome[];
  const site = option(args, 'site');
  if (!/^https?:\/\//.test(site)) {
    throw new ActorsFileError('--site must start with https://');
  }
  const out = option(args, 'out');
  const content = accountsSheet(actors, outcomes, credentials, site);
  writePrivate(out, workbook(content));
  console.log(`${content.rows.length - 1} accounts written to ${out}.`);
}

async function main(): Promise<void> {
  const [step, ...args] = process.argv.slice(2);
  try {
    if (step === 'prepare') prepare(args);
    else if (step === 'run') await run(args);
    else if (step === 'sheet') sheet(args);
    else if (step === 'recatalogue') await recatalogue(args);
    else {
      throw new ActorsFileError(
        'Usage: npm run import:actors -- prepare|run|sheet|recatalogue … (see src/admin/import-actors.ts)',
      );
    }
  } catch (error) {
    console.error(
      error instanceof ActorsFileError || error instanceof SyntaxError
        ? error.message
        : `Import failed: ${(error as Error).message}`,
    );
    process.exitCode = 1;
  }
}

void main();
