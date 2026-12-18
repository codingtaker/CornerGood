import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { Pool } from 'pg';
import sharp from 'sharp';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { hashPassword } from '../../src/auth/password-hasher';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import { Database, UserRole } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { mondayOf } from '../../src/weekly/weekly-input';
import type {
  WeeklyEdition,
  WeeklyPage,
} from '../../src/weekly/weekly.service';
import { phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * « Cette semaine » (ADR-106) through HTTP, on a real database run as
 * cornergood_app: only a published edition is shown, only published
 * listings, and only the administrator writes it.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

const DAY = 24 * 3600 * 1000;

describeWithDatabase('« Cette semaine » (ADR-106)', () => {
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let admin: string;
  let moderator: string;
  const ids: Record<string, string> = {};
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  const http = () => request(app.getHttpServer());
  const week = mondayOf(new Date());
  const edit = (cookie: string) =>
    http()
      .put(`/api/v1/admin/weekly/${week}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  const post = (path: string, cookie: string) =>
    http()
      .post(`/api/v1/admin/weekly/${week}/${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
  const publicPage = async () =>
    (await http().get('/api/v1/weekly').expect(200)).body as WeeklyPage;

  async function user(role: UserRole, phone: string) {
    await db
      .insertInto('users')
      .values({
        full_name: `Compte ${phone}`,
        phone: `+228${phone}`,
        password_hash: await hashPassword('mot de passe semaine'),
        role,
        ...phraseChosen(role),
      })
      .execute();
    return teamCookie(db, phone);
  }

  async function listing(slug: string, publishedDaysAgo: number | null) {
    const author = await db
      .selectFrom('users')
      .select('id')
      .where('role', '=', 'ADMIN')
      .executeTakeFirstOrThrow();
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
    const published = publishedDaysAgo !== null;
    const { id } = await db
      .insertInto('establishments')
      .values({
        owner_id: null,
        created_by_id: author.id,
        category_id: category.id,
        entity_type: 'BUSINESS',
        name: `Atelier ${slug}`,
        slug,
        description: 'Une activité.',
        phone: '+22890000001',
        publication_status: published ? 'PUBLISHED' : 'DRAFT',
        published_at: published
          ? new Date(Date.now() - publishedDaysAgo * DAY)
          : null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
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
    return id;
  }

  beforeAll(async () => {
    pool = createDatabasePool(testDatabaseUrl as string);
    db = createKysely(pool);
    const { rows } = await sql<{
      name: string;
    }>`SELECT current_database() AS name`.execute(db);
    assertDisposableConnectedDatabase(rows[0].name);
    await sql`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.execute(db);
    const { error } = await runMigrations(db, 'latest');
    if (error) throw new Error('Test migrations failed', { cause: error });
    await seedReferenceData(db);

    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(createDatabasePool(appUrl.toString()))
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    admin = await user('ADMIN', '97830001');
    moderator = await user('MODERATOR', '97830002');
    ids.nouveau = await listing('atelier-nouveau', 2);
    ids.ancien = await listing('atelier-ancien', 20);
    ids.brouillon = await listing('atelier-brouillon', null);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('shows the newcomers of the last 7 days, and no edition before one is published', async () => {
    const page = await publicPage();
    expect(page.week.start).toBe(week);
    expect(page.edition).toBeNull();
    expect(page.newcomers.map((card) => card.slug)).toEqual([
      'atelier-nouveau',
    ]);
  });

  it('lets only the administrator write the week', async () => {
    await edit(moderator).send({ intro: 'Bonjour' }).expect(403);
    await http()
      .put(`/api/v1/admin/weekly/${week}`)
      .set('Origin', origin)
      .send({ intro: 'Bonjour' })
      .expect(401);
  });

  it('refuses a listing that is not published, and a day that is not a Monday', async () => {
    const answer = await edit(admin)
      .send({ discoveries: [{ id: ids.brouillon }] })
      .expect(400);
    expect((answer.body as { fields: object }).fields).toEqual({
      discoveries: 'Choisissez des fiches publiées, chacune une fois.',
    });
    const tuesday = new Date(`${week}T00:00:00Z`);
    tuesday.setUTCDate(tuesday.getUTCDate() + 1);
    await http()
      .get(`/api/v1/admin/weekly/${tuesday.toISOString().slice(0, 10)}`)
      .set('Cookie', admin)
      .expect(400);
  });

  it('shows the edition only once published, with its listings and sources', async () => {
    await post('publish', admin).expect(404);
    const saved = await edit(admin)
      .send({
        intro: 'Les acteurs de la semaine.',
        discoveries: [
          { id: ids.ancien, note: 'Répare tout.' },
          { id: ids.nouveau },
        ],
        news: [
          {
            title: 'Marché de Noël',
            sourceLabel: 'Mairie Golfe 1',
            sourceUrl: 'https://golfe1.tg/agenda',
          },
        ],
      })
      .expect(200);
    expect((saved.body as { edition: WeeklyEdition }).edition.status).toBe(
      'DRAFT',
    );
    expect((await publicPage()).edition).toBeNull();

    await post('publish', admin).expect(200);
    const page = await publicPage();
    expect(page.edition?.intro).toBe('Les acteurs de la semaine.');
    expect(
      page.edition?.discoveries.map((card) => [card.slug, card.note]),
    ).toEqual([
      ['atelier-ancien', 'Répare tout.'],
      ['atelier-nouveau', null],
    ]);
    expect(page.edition?.news).toEqual([
      {
        title: 'Marché de Noël',
        body: null,
        sourceLabel: 'Mairie Golfe 1',
        sourceUrl: 'https://golfe1.tg/agenda',
        photoId: null,
        section: null,
      },
    ]);

    // A listing no longer published drops out of the published week.
    await db
      .updateTable('establishments')
      .set({ publication_status: 'SUSPENDED' })
      .where('slug', '=', 'atelier-ancien')
      .execute();
    expect(
      (await publicPage()).edition?.discoveries.map((card) => card.slug),
    ).toEqual(['atelier-nouveau']);

    await post('unpublish', admin).expect(200);
    expect((await publicPage()).edition).toBeNull();
  });

  it('shows the photo of a news item only while its week is published (ADR-107)', async () => {
    const jpeg = await sharp({
      create: { width: 900, height: 600, channels: 3, background: '#c2410c' },
    })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '6/1 13/1 12/1' } })
      .toBuffer();
    const sendPhoto = (cookie: string) =>
      http()
        .post('/api/v1/admin/weekly/photos')
        .set('Origin', origin)
        .set('Cookie', cookie)
        .attach('file', jpeg, 'marche.jpg');
    await sendPhoto(moderator).expect(403);
    const sent = await sendPhoto(admin).expect(201);
    const photoId = (sent.body as { photo: { id: string } }).photo.id;

    // The administrator sees it at once; everyone else, not yet.
    const own = await http()
      .get(`/api/v1/admin/weekly/photos/${photoId}`)
      .set('Cookie', admin)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    const stored = await sharp(own.body as Buffer).metadata();
    expect(stored.format).toBe('webp');
    expect(stored.exif).toBeUndefined();
    await http().get(`/api/v1/weekly/photos/${photoId}`).expect(404);

    const news = {
      title: 'Marché de Noël',
      sourceLabel: 'Mairie Golfe 1',
      sourceUrl: 'https://golfe1.tg/agenda',
      section: 'Fêtes',
    };
    await edit(admin)
      .send({
        news: [{ ...news, photoId: '0b7e8a52-4c1d-4f3e-9a6b-2d5c8e1f0a3b' }],
      })
      .expect(400);
    await edit(admin)
      .send({ news: [{ ...news, photoId }] })
      .expect(200);
    await http().get(`/api/v1/weekly/photos/${photoId}`).expect(404);

    await post('publish', admin).expect(200);
    expect((await publicPage()).edition?.news[0]).toMatchObject({
      photoId,
      section: 'Fêtes',
    });
    await http()
      .get(`/api/v1/weekly/photos/${photoId}`)
      .expect(200)
      .expect('Content-Type', 'image/webp');

    await post('unpublish', admin).expect(200);
    await http().get(`/api/v1/weekly/photos/${photoId}`).expect(404);
  });

  it('refuses to publish an empty week', async () => {
    await edit(admin).send({}).expect(200);
    const answer = await post('publish', admin).expect(400);
    expect((answer.body as { message: string }).message).toBe(
      'Ajoutez au moins une fiche, une actualité ou une introduction.',
    );
  });

  it('keeps the ten newest newcomers of a busy week (ADR-107)', async () => {
    // Eleven more on the last day: « atelier-nouveau », two days old, is
    // the oldest of twelve and gives way.
    for (let n = 1; n <= 11; n++) {
      await listing(`venu-${String(n).padStart(2, '0')}`, 1);
    }
    const slugs = (await publicPage()).newcomers.map((card) => card.slug);
    expect(slugs).toHaveLength(10);
    expect(slugs.every((slug) => slug.startsWith('venu-'))).toBe(true);
    expect(slugs).not.toContain('atelier-nouveau');
  });
});
