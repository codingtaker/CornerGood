import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import {
  ConsoleMailSender,
  type MailMessage,
} from '../../src/mail/mail.module';
import {
  ConsoleSmsSender,
  ConsoleWhatsappSender,
} from '../../src/sms/sms.module';
import { DEFAULT_THROTTLE_POLICIES } from '../../src/auth/throttle';
import { KondjigbaleClient } from '../../src/pharmacies/kondjigbale.client';
import { phraseChosen } from '../db/staff-phrase';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { sql } from 'kysely';
import sharp from 'sharp';
import { TERMS_VERSION } from '../../src/auth/account-input';
import { hashPassword } from '../../src/auth/password-hasher';
import { createDatabasePool } from '../../src/database/database.module';
import { createKysely } from '../../src/database/kysely';
import { readOwnerDatabaseUrl } from '../../src/database/load-env';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { randomGenerator } from '../../src/evaluation/performance';
import { readReferenceQueries } from '../../src/evaluation/sensitivity';
import { insertSyntheticListings } from '../../src/evaluation/synthetic-listings';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from '../db/test-database-guard';

/*
 * The API of the browser tests (apps/web/e2e, ADR-081). Started by Playwright,
 * it first empties cornergood_test, migrates and seeds it, adds the test
 * accounts of apps/web/e2e/accounts.json and three published listings, then
 * serves on its own port with the least-privilege role. With
 * E2E_SYNTHETIC_LISTINGS=<n>, n fictitious listings are added too, for the
 * page measurements (ADR-085), 6 in 10 with a made-up cover photo. The
 * development database and the servers on 3000 and 3001 are never touched. Never run it at the same time
 * as the database tests: they share cornergood_test.
 */

export const API_PORT = 3201;
export const WEB_ORIGIN = 'http://localhost:3200';

type Account = {
  name: string;
  phone: string;
  password: string;
  email?: string;
};

/**
 * The SMS and e-mails the API would send, one JSON per line, read by the
 * browser tests for the team sign-in codes (ADR-101). Emptied at each run.
 */
export const OUTBOX = join(tmpdir(), 'cornergood-e2e-outbox.jsonl');
const accounts = JSON.parse(
  // Kept with the browser tests (apps/web/e2e), which sign in with them.
  readFileSync(resolve(__dirname, '../../../web/e2e/accounts.json'), 'utf8'),
) as Record<
  'admin' | 'moderator' | 'professional' | 'invited' | 'newcomer',
  Account
>;

/** cornergood_test on the same server as the owner URL of the root .env. */
function testDatabaseUrl(): string {
  const developmentUrl = readOwnerDatabaseUrl();
  const url = new URL(process.env.E2E_DATABASE_URL ?? developmentUrl);
  if (!process.env.E2E_DATABASE_URL) url.pathname = '/cornergood_test';
  const testUrl = url.toString();
  assertDisposableTestDatabaseUrl(testUrl, process.env.DATABASE_URL);
  return testUrl;
}

/**
 * A made-up cover photo for the fictitious listings: soft blotches of colour,
 * 1280 × 960, WebP quality 80 as the API stores uploads (photo-processor.ts).
 * About 68 kB, close to the median of the photos uploaded during development.
 */
async function syntheticPhoto(): Promise<Buffer> {
  const blotches = await sharp({
    create: {
      width: 48,
      height: 36,
      channels: 3,
      background: '#b07a50',
      noise: { type: 'gaussian', mean: 128, sigma: 60 },
    },
  })
    .png()
    .toBuffer();
  return sharp(blotches)
    .resize(1280, 960, { kernel: 'cubic' })
    .webp({ quality: 80 })
    .toBuffer();
}

/** The cover photos to write once the photo folder exists. */
type Photos = { keys: string[]; bytes: Buffer | null };

async function prepare(testUrl: string): Promise<Photos> {
  const photos: Photos = { keys: [], bytes: null };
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
      // Created by the team, as by the survey import: no consent yet (ADR-089).
      invited: 'PROFESSIONAL',
      // New to the team: no secret phrase yet (ADR-100).
      newcomer: 'MODERATOR',
    } as const;
    for (const key of Object.keys(roles) as (keyof typeof roles)[]) {
      const account = accounts[key];
      const { id } = await db
        .insertInto('users')
        .values({
          full_name: account.name,
          phone: `+228${account.phone.replace(/ /g, '')}`,
          email: account.email ?? null,
          password_hash: await hashPassword(account.password),
          role: roles[key],
          ...(key === 'newcomer' ? {} : phraseChosen(roles[key])),
          ...(key === 'invited'
            ? {}
            : {
                terms_accepted_at: sql<Date>`now()`,
                terms_version: TERMS_VERSION,
              }),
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
      // Left as it is by every journey: the neighbour of Kodjo in « Près
      // d'ici » (journey 14), once journey 10 has moved Mensah to Golfe 2.
      {
        name: 'Couture Navigateur Ama',
        slug: 'couture-navigateur-ama',
        description: 'Retouches et tenues sur mesure, pagne et wax.',
        phone: '+22890000197',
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

    // Enough results for the search pages to weigh what they will weigh.
    const synthetic = Number(process.env.E2E_SYNTHETIC_LISTINGS ?? 0);
    if (synthetic > 0) {
      const references = readReferenceQueries(
        JSON.parse(
          readFileSync(
            resolve(__dirname, '../../evaluation/reference-queries.json'),
            'utf8',
          ),
        ) as unknown,
      );
      photos.bytes = await syntheticPhoto();
      photos.keys = await insertSyntheticListings(
        db,
        synthetic,
        randomGenerator(20261208),
        references.map((r) => r.q),
        0,
        photos.bytes.length,
      );
    }
  } finally {
    await db.destroy();
  }
  return photos;
}

async function main(): Promise<void> {
  const testUrl = testDatabaseUrl();
  const photos = await prepare(testUrl);

  // The API itself: the least-privilege role, its own port and photo folder.
  const appUrl = new URL(testUrl);
  appUrl.searchParams.set('options', '-c role=cornergood_app');
  process.env.DATABASE_URL = appUrl.toString();
  process.env.API_PORT = String(API_PORT);
  process.env.WEB_ORIGIN = WEB_ORIGIN;
  process.env.SMS_PROVIDER = 'console';
  process.env.TRUST_PROXY = 'loopback';
  process.env.MEDIA_DIR = mkdtempSync(join(tmpdir(), 'cornergood-e2e-'));
  for (const key of photos.keys) {
    const file = join(process.env.MEDIA_DIR, key);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, photos.bytes!);
  }
  // The console senders also write to the outbox: the tests read the codes.
  writeFileSync(OUTBOX, '');
  const keep = (to: string, text: string) =>
    appendFileSync(OUTBOX, `${JSON.stringify({ to, text })}\n`);
  ConsoleSmsSender.prototype.send = (to: string, text: string) => {
    keep(to, text);
    return Promise.resolve();
  };
  // The sign-in code of a professional by WhatsApp (ADR-121).
  ConsoleWhatsappSender.prototype.sendCode = (to: string, code: string) => {
    keep(to, `CornerGood : votre code pour vous connecter est ${code}.`);
    return Promise.resolve();
  };
  ConsoleMailSender.prototype.send = (message: MailMessage) => {
    keep(message.to, message.text);
    return Promise.resolve();
  };
  process.env.MAIL_PROVIDER = 'console';
  // A made-up list of today for journey 16: the real source is never called.
  for (const key of ['API_KEY', 'ACCESS_TOKEN', 'CHANNEL', 'USER_KEY']) {
    process.env[`KONDJIGBALE_${key}`] = 'test-only';
  }
  process.env.KONDJIGBALE_CLIENT_PHONE = '+22890000000';
  KondjigbaleClient.prototype.onDuty = () => {
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    return Promise.resolve({
      from: day(-3),
      to: day(3),
      pharmacies: [
        {
          name: 'PHARMACIE ESSAI AGOE',
          city: 'AGOE',
          address: 'Carrefour fictif, Agoè',
          phones: ['+22822000001', '+22890000001'],
          position: { lat: 6.2477, lng: 1.153 },
          photo: null,
        },
        {
          name: 'PHARMACIE ESSAI SANS POINT',
          city: 'LOME',
          address: 'Rue fictive, Hédzranawoé',
          phones: ['+22822000003'],
          position: null,
          photo: null,
        },
        {
          name: 'PHARMACIE ESSAI CENTRE',
          city: 'LOME',
          address: 'Boulevard fictif, Nyékonakpoè',
          phones: ['+22822000002'],
          position: { lat: 6.129, lng: 1.2107 },
          photo: null,
        },
      ],
    });
  };
  // The anonymous measure of use, on for journey 13 (ADR-104).
  process.env.USAGE_TRACKING = 'on';
  // Every journey signs the team in from the same address, again and again:
  // the code limits would stop them, not a guesser (ADR-101).
  DEFAULT_THROTTLE_POLICIES.teamCode = {
    ...DEFAULT_THROTTLE_POLICIES.teamCode,
    threshold: 1000,
  };
  // Journey 12 fails on purpose from that same address (ADR-102).
  DEFAULT_THROTTLE_POLICIES.teamLoginIp = {
    ...DEFAULT_THROTTLE_POLICIES.teamLoginIp,
    threshold: 1000,
  };
  DEFAULT_THROTTLE_POLICIES.otpIp = {
    ...DEFAULT_THROTTLE_POLICIES.otpIp,
    threshold: 1000,
  };

  // Loaded only now: main.ts starts the server as soon as it is read.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../src/main');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
