import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sql } from 'kysely';
import { TERMS_VERSION } from '../../src/auth/account-input';
import { hashPassword } from '../../src/auth/password-hasher';
import { createDatabasePool } from '../../src/database/database.module';
import { createKysely } from '../../src/database/kysely';
import { readOwnerDatabaseUrl } from '../../src/database/load-env';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from '../db/test-database-guard';

/*
 * The API of the browser tests (apps/web/e2e, ADR-081). Started by Playwright,
 * it first empties cornergood_test, migrates and seeds it, adds the test
 * accounts of apps/web/e2e/accounts.json and two published listings, then
 * serves on its own port with the least-privilege role. The development
 * database and the
 * servers on 3000 and 3001 are never touched. Never run it at the same time
 * as the database tests: they share cornergood_test.
 */

export const API_PORT = 3201;
export const WEB_ORIGIN = 'http://localhost:3200';

type Account = { name: string; phone: string; password: string };
const accounts = JSON.parse(
  // Kept with the browser tests (apps/web/e2e), which sign in with them.
  readFileSync(resolve(__dirname, '../../../web/e2e/accounts.json'), 'utf8'),
) as Record<'admin' | 'moderator' | 'professional', Account>;

/** cornergood_test on the same server as the owner URL of the root .env. */
function testDatabaseUrl(): string {
  const developmentUrl = readOwnerDatabaseUrl();
  const url = new URL(process.env.E2E_DATABASE_URL ?? developmentUrl);
  if (!process.env.E2E_DATABASE_URL) url.pathname = '/cornergood_test';
  const testUrl = url.toString();
  assertDisposableTestDatabaseUrl(testUrl, process.env.DATABASE_URL);
  return testUrl;
}

async function prepare(testUrl: string): Promise<void> {
  const pool = createDatabasePool(testUrl);
  const db = createKysely(pool);
  try {
    const { rows } = await sql<{
      name: string;
    }>`SELECT current_database() AS name`.execute(db);
    assertDisposableConnectedDatabase(rows[0].name);
    await sql`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.execute(db);
    const { error } = await runMigrations(db, 'latest');
    if (error) throw new Error('Migrations failed', { cause: error });
    await seedReferenceData(db);

    const ids: Record<string, string> = {};
    const roles = {
      admin: 'ADMIN',
      moderator: 'MODERATOR',
      professional: 'PROFESSIONAL',
    } as const;
    for (const key of Object.keys(roles) as (keyof typeof roles)[]) {
      const account = accounts[key];
      const { id } = await db
        .insertInto('users')
        .values({
          full_name: account.name,
          phone: `+228${account.phone.replace(/ /g, '')}`,
          password_hash: await hashPassword(account.password),
          role: roles[key],
          terms_accepted_at: sql<Date>`now()`,
          terms_version: TERMS_VERSION,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      ids[key] = id;
    }

    // Two published listings: one for the visitor's search (journey 1), one
    // for the report (journey 3). Apart, since a public page is kept 60 s.
    const category = await db
      .selectFrom('categories')
      .select('id')
      .where('slug', '=', 'reparation')
      .executeTakeFirstOrThrow();
    const commune = await db
      .selectFrom('communes')
      .select('id')
      .where('slug', '=', 'golfe-1')
      .executeTakeFirstOrThrow();
    const published = [
      {
        name: 'Atelier Navigateur Kodjo',
        slug: 'atelier-navigateur-kodjo',
        description: 'Réparation de téléphones et de radios, près du marché.',
        phone: '+22890000199',
      },
      {
        name: 'Garage Navigateur Mensah',
        slug: 'garage-navigateur-mensah',
        description: 'Mécanique et vidange, motos et voitures.',
        phone: '+22890000198',
      },
    ];
    for (const listing of published) {
      const { id } = await db
        .insertInto('establishments')
        .values({
          ...listing,
          owner_id: ids.professional,
          created_by_id: ids.professional,
          category_id: category.id,
          entity_type: 'BUSINESS',
          publication_status: 'PUBLISHED',
          published_at: sql<Date>`now()`,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await db
        .insertInto('business_profiles')
        .values({ establishment_id: id })
        .execute();
      await db
        .insertInto('locations')
        .values({
          establishment_id: id,
          commune_id: commune.id,
          location_type: 'FIXED',
          visibility: 'PUBLIC',
          geom: sql<string>`ST_SetSRID(ST_MakePoint(1.2228, 6.1319), 4326)::geography`,
          position_source: 'MANUAL_PIN',
          is_primary: true,
        })
        .execute();
    }
  } finally {
    await db.destroy();
  }
}

async function main(): Promise<void> {
  const testUrl = testDatabaseUrl();
  await prepare(testUrl);

  // The API itself: the least-privilege role, its own port and photo folder.
  const appUrl = new URL(testUrl);
  appUrl.searchParams.set('options', '-c role=cornergood_app');
  process.env.DATABASE_URL = appUrl.toString();
  process.env.API_PORT = String(API_PORT);
  process.env.WEB_ORIGIN = WEB_ORIGIN;
  process.env.SMS_PROVIDER = 'console';
  process.env.TRUST_PROXY = 'loopback';
  process.env.MEDIA_DIR = mkdtempSync(join(tmpdir(), 'cornergood-e2e-'));
  // Loaded only now: main.ts starts the server as soon as it is read.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../src/main');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
