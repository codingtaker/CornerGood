import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { hashPassword } from '../../src/auth/password-hasher';
import type { AppEnvironment } from '../../src/config/env.validation';
import {
  createDatabasePool,
  DATABASE_POOL,
  KYSELY,
} from '../../src/database/database.module';
import { Database } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { readSearchQuery } from '../../src/search/search-input';
import {
  UsageService,
  type UsageStatistics,
} from '../../src/usage/usage.service';
import { teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * The anonymous measure of use (ADR-104), through HTTP on the real
 * application and a real database, run as cornergood_app.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

/** USAGE_TRACKING as the service reads it, without the .env of the machine. */
const tracking = (value: 'on' | 'off') =>
  ({ get: () => value }) as unknown as ConfigService<AppEnvironment, true>;

describeWithDatabase('the anonymous measure of use (ADR-104)', () => {
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let moderator: string;
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  const http = () => request(app.getHttpServer());
  let ip = 0;
  const nextIp = () => `203.0.113.${(ip += 1)}`;

  const send = (body: unknown) =>
    http()
      .post('/api/v1/events')
      .set('Origin', origin)
      .set('X-Forwarded-For', nextIp())
      .send(body as object);
  const events = () =>
    db.selectFrom('usage_events').selectAll().orderBy('id').execute();
  /** The search is counted after its answer: wait for it. */
  const waitForEvents = async (count: number) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if ((await events()).length >= count) return events();
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return events();
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  async function listing(slug: string, published: boolean): Promise<string> {
    const author = await db
      .selectFrom('users')
      .select('id')
      .where('role', '=', 'MODERATOR')
      .executeTakeFirstOrThrow();
    const category = await db
      .selectFrom('categories as c')
      .innerJoin('categories as parent', 'parent.id', 'c.parent_id')
      .select('c.id')
      .where('parent.slug', '=', 'reparation')
      .executeTakeFirstOrThrow();
    const commune = await db
      .selectFrom('communes')
      .select('id')
      .where('slug', '=', 'golfe-1')
      .executeTakeFirstOrThrow();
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
        published_at: published ? new Date() : null,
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
      .overrideProvider(UsageService)
      .useFactory({
        factory: (appDb: Kysely<Database>) =>
          new UsageService(appDb, tracking('on')),
        inject: [KYSELY],
      })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    await db
      .insertInto('users')
      .values({
        full_name: 'Modératrice Mesure',
        phone: '+22897810001',
        password_hash: await hashPassword('mot de passe mesure'),
        role: 'MODERATOR',
        security_phrase_sealed: Buffer.from('x'),
        security_phrase_set_at: new Date(),
      })
      .execute();
    moderator = await teamCookie(db, '97 81 00 01');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  beforeEach(async () => {
    await sql`TRUNCATE usage_events, usage_query_weeks`.execute(db);
  });

  it('keeps no column that could tell who', async () => {
    const { rows } = await sql<{ column_name: string }>`
      SELECT column_name FROM information_schema.columns
      WHERE table_name IN ('usage_events', 'usage_query_weeks')`.execute(db);
    const columns = rows.map((row) => row.column_name).join(' ');
    expect(columns).not.toMatch(
      /user|ip|address|phone|lat|lng|geom|session|_at\b/,
    );
  });

  it('counts a search for something, its words masked, and not its position', async () => {
    await http()
      .get('/api/v1/search')
      .query({ q: 'Couture 90 12 34 56', commune: 'golfe-1' })
      .expect(200);
    const [event] = await waitForEvents(1);
    expect(event).toMatchObject({
      type: 'SEARCH',
      query_text: 'couture # # # #',
      commune_slug: 'golfe-1',
      result_count: 0,
      establishment_id: null,
    });

    // Not the next page, not the map moving, not a search for nothing.
    await http().get('/api/v1/search').query({ q: 'couture', page: 2 });
    await http()
      .get('/api/v1/search')
      .query({ q: 'couture', bbox: '1.1,6.1,1.3,6.2' });
    await http().get('/api/v1/search');
    // Nor a list the site's own pages ask for (ADR-105).
    await http()
      .get('/api/v1/search')
      .set('X-CornerGood-Usage', 'skip')
      .query({ entityType: 'BUSINESS', limit: 6 })
      .expect(200);
    await settle();
    expect(await events()).toHaveLength(1);
  });

  it('takes a visit and a contact, from the listed fields only', async () => {
    const published = await listing('atelier-mesure', true);
    await listing('atelier-brouillon', false);

    await send({ type: 'VISIT', returningWeekly: true, source: 'QR' }).expect(
      204,
    );
    await send({
      type: 'CONTACT_CLICK',
      listing: 'atelier-mesure',
      channel: 'WHATSAPP',
    }).expect(204);
    // An unpublished or unknown listing: the same answer, nothing kept.
    await send({
      type: 'CONTACT_CLICK',
      listing: 'atelier-brouillon',
      channel: 'PHONE',
    }).expect(204);
    // A field out of the list: refused, nothing kept.
    await send({ type: 'VISIT', returningWeekly: true, userId: 'u1' }).expect(
      400,
    );
    await send({ type: 'SEARCH', q: 'faux' }).expect(400);

    const rows = await events();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      type: 'VISIT',
      returning_weekly: true,
      source: 'QR',
    });
    expect(rows[1]).toMatchObject({
      type: 'CONTACT_CLICK',
      contact_channel: 'WHATSAPP',
      establishment_id: published,
      // The first-level category, and the commune of the main place.
      category_slug: 'reparation',
      commune_slug: 'golfe-1',
    });
  });

  it('counts a shared link as SHARE, by any app (ADR-105)', async () => {
    await send({
      type: 'VISIT',
      returningWeekly: false,
      source: 'SHARE',
    }).expect(204);
    await send({
      type: 'VISIT',
      returningWeekly: false,
      source: 'WHATSAPP',
    }).expect(400);
    expect((await events()).map((row) => row.source)).toEqual(['SHARE']);
  });

  it('records nothing while USAGE_TRACKING is off', async () => {
    const off = new UsageService(db, tracking('off'));
    await off.record({ type: 'VISIT', returningWeekly: false, source: null });
    off.searchInBackground(readSearchQuery({ q: 'couture' }), 3);
    await settle();
    expect(await events()).toEqual([]);
  });

  it('keeps only weekly totals of the words after 90 days', async () => {
    const old = sql<string>`(now() AT TIME ZONE 'UTC')::date - 100`;
    for (const [query, results] of [
      ['plombier', 0],
      ['plombier', 2],
      ['coiffure', 1],
    ] as const) {
      await sql`
        INSERT INTO usage_events (type, occurred_on, query_text, result_count)
        VALUES ('SEARCH', ${old}, ${query}, ${results})`.execute(db);
    }
    await sql`
      INSERT INTO usage_events (type, query_text, result_count)
      VALUES ('SEARCH', 'recent', 0)`.execute(db);

    await app.get(UsageService).archiveOldQueries();
    await app.get(UsageService).archiveOldQueries(); // twice: no double count

    const texts = (await events()).map((row) => row.query_text);
    expect(texts).toEqual([null, null, null, 'recent']);
    const weeks = await db
      .selectFrom('usage_query_weeks')
      .select(['query_text', 'searches', 'zero_results'])
      .orderBy('query_text')
      .execute();
    expect(weeks).toEqual([
      { query_text: 'coiffure', searches: 1, zero_results: 0 },
      { query_text: 'plombier', searches: 2, zero_results: 1 },
    ]);

    // The 52 weeks still show the old words, from their totals.
    const figures = await http()
      .get('/api/v1/admin/statistics/usage?weeks=52')
      .set('Cookie', moderator)
      .expect(200);
    expect((figures.body as UsageStatistics).topQueries).toEqual([
      { query: 'plombier', count: 2 },
      { query: 'coiffure', count: 1 },
      { query: 'recent', count: 1 },
    ]);
  });

  it('shows the team totals only, never a search with its day', async () => {
    await listing('atelier-chiffres', true);
    for (const q of ['couture', 'couture', 'soudeur']) {
      await http().get('/api/v1/search').query({ q }).expect(200);
    }
    await waitForEvents(3);
    await send({ type: 'VISIT', returningWeekly: false }).expect(204);
    await send({ type: 'VISIT', returningWeekly: true }).expect(204);
    await send({
      type: 'CONTACT_CLICK',
      listing: 'atelier-chiffres',
      channel: 'PHONE',
    }).expect(204);

    const answer = await http()
      .get('/api/v1/admin/statistics/usage?weeks=4')
      .set('Cookie', moderator)
      .expect(200);
    const stats = answer.body as UsageStatistics;
    expect(stats.enabled).toBe(true);
    expect(stats.weekly).toHaveLength(4);
    expect(stats.totals).toEqual({
      searches: 3,
      zeroResults: 3,
      contacts: 1,
      visits: 2,
      returningVisits: 1,
    });
    expect(stats.topQueries).toEqual([
      { query: 'couture', count: 2 },
      { query: 'soudeur', count: 1 },
    ]);
    expect(stats.contactsByChannel.PHONE).toBe(1);
    expect(stats.contactsByCommune[0].key).toBe('golfe-1');
    expect(stats.visitsBySource.OTHER).toBe(2);
    // No day or time next to the words searched.
    for (const item of [...stats.topQueries, ...stats.zeroResultQueries]) {
      expect(Object.keys(item).sort()).toEqual(['count', 'query']);
    }

    await http()
      .get('/api/v1/admin/statistics/usage?weeks=7')
      .set('Cookie', moderator)
      .expect(400);
    await http().get('/api/v1/admin/statistics/usage').expect(401);
  });
});
