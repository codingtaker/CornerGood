import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { hashPassword } from '../../src/auth/password-hasher';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import {
  Database,
  ModerationAction,
  PublicationStatus,
  UserRole,
} from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import type { Statistics } from '../../src/statistics/statistics.service';
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * Figures of the back-office (ADR-079) on a database where every row is
 * known, dated in the past: each figure is checked exactly, for 30 days and
 * for the whole history.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

describeWithDatabase('statistics (ADR-079)', () => {
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let moderator: string;
  let admin: string;
  let adminId: string;
  const http = () => request(app.getHttpServer());

  async function user(role: UserRole, phone: string, createdAt: Date) {
    const password = `mot de passe ${phone}`;
    const { id } = await db
      .insertInto('users')
      .values({
        full_name: `Compte ${phone}`,
        phone: `+228${phone}`,
        password_hash: await hashPassword(password),
        role,
        ...phraseChosen(role),
        created_at: createdAt,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return { id, password };
  }

  async function signIn(phone: string, password: string, ip: string) {
    const { role } = await db
      .selectFrom('users')
      .select('role')
      .where('phone', '=', `+228${phone.replace(/\D/g, '').slice(-8)}`)
      .executeTakeFirstOrThrow();
    if (role !== 'PROFESSIONAL') return teamCookie(db, phone);
    const response = await http()
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .set('Cookie', await deviceCookie(db, phone))
      .send({ phone, password })
      .expect(200);
    const header = response.headers['set-cookie'] as unknown as string[];
    return header[0].split(';')[0];
  }

  async function listing(options: {
    owner: string | null;
    createdBy: string;
    category: string;
    commune: string | null;
    status: PublicationStatus;
    createdAt: Date;
  }): Promise<string> {
    const { id } = await db
      .insertInto('establishments')
      .values({
        owner_id: options.owner,
        created_by_id: options.createdBy,
        category_id: options.category,
        entity_type: 'BUSINESS',
        name: `Fiche ${randomUUID().slice(0, 8)}`,
        slug: `fiche-${randomUUID()}`,
        description: 'Une activité.',
        phone: '+22890000001',
        publication_status: options.status,
        published_at: options.status === 'PUBLISHED' ? options.createdAt : null,
        created_at: options.createdAt,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (options.commune) {
      await db
        .insertInto('locations')
        .values({
          establishment_id: id,
          commune_id: options.commune,
          location_type: 'FIXED',
          visibility: 'PUBLIC',
          geom: sql<string>`ST_SetSRID(ST_MakePoint(1.2228, 6.1319), 4326)::geography`,
          position_source: 'MANUAL_PIN',
          is_primary: true,
        })
        .execute();
    }
    return id;
  }

  /** SUBMIT, then the decision `hours` later, at `at`. */
  async function decided(
    id: string,
    actor: string,
    action: ModerationAction,
    at: Date,
    hours: number,
  ) {
    const to: Record<string, PublicationStatus> = {
      APPROVE: 'PUBLISHED',
      REJECT: 'REJECTED',
      REQUEST_CHANGES: 'DRAFT',
    };
    await db
      .insertInto('moderation_log')
      .values([
        {
          establishment_id: id,
          actor_id: actor,
          action: 'SUBMIT',
          from_status: 'DRAFT',
          to_status: 'PENDING',
          created_at: new Date(at.getTime() - hours * HOUR),
        },
        {
          establishment_id: id,
          actor_id: adminId,
          action,
          from_status: 'PENDING',
          to_status: to[action],
          reason: action === 'APPROVE' ? null : 'Motif de test.',
          created_at: at,
        },
      ])
      .execute();
  }

  const stats = async (period: string, as = moderator) =>
    (
      await http()
        .get(`/api/v1/admin/statistics?period=${period}`)
        .set('Cookie', as)
        .expect(200)
    ).body as Statistics;
  const sum = (s: Statistics, key: 'signups' | 'published') =>
    s.growth.reduce((total, week) => total + week[key], 0);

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

    const categoryId = async (slug: string) =>
      (
        await db
          .selectFrom('categories')
          .select('id')
          .where('slug', '=', slug)
          .executeTakeFirstOrThrow()
      ).id;
    const communeId = async (slug: string) =>
      (
        await db
          .selectFrom('communes')
          .select('id')
          .where('slug', '=', slug)
          .executeTakeFirstOrThrow()
      ).id;
    const repair = await categoryId('reparation');
    const shop = await categoryId('commerce');
    // A subcategory: counted under its first-level category.
    const screens = (
      await db
        .insertInto('categories')
        .values({
          parent_id: repair,
          name: 'Écrans (test)',
          slug: 'reparation-ecrans-test',
          applicable_to: 'BUSINESS',
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;
    const golfe1 = await communeId('golfe-1');
    const golfe2 = await communeId('golfe-2');

    const staffModo = await user('MODERATOR', '97790001', ago(300 * DAY));
    const staffAdmin = await user('ADMIN', '97790002', ago(300 * DAY));
    adminId = staffAdmin.id;
    moderator = await signIn('97790001', staffModo.password, '203.0.113.201');
    admin = await signIn('97790002', staffAdmin.password, '203.0.113.202');

    const p1 = (await user('PROFESSIONAL', '97790011', ago(5 * DAY))).id;
    const p2 = (await user('PROFESSIONAL', '97790012', ago(60 * DAY))).id;
    await user('PROFESSIONAL', '97790013', ago(200 * DAY));

    const l1 = await listing({
      owner: p1,
      createdBy: p1,
      category: repair,
      commune: golfe1,
      status: 'PUBLISHED',
      createdAt: ago(4 * DAY + 10 * HOUR),
    });
    await decided(l1, p1, 'APPROVE', ago(4 * DAY), 10);
    const l2 = await listing({
      owner: p2,
      createdBy: p2,
      category: screens,
      commune: golfe2,
      status: 'PUBLISHED',
      createdAt: ago(52 * DAY),
    });
    await decided(l2, p2, 'APPROVE', ago(50 * DAY), 30);
    const l3 = await listing({
      owner: p1,
      createdBy: p1,
      category: repair,
      commune: golfe1,
      status: 'PENDING',
      createdAt: ago(2 * DAY),
    });
    await db
      .insertInto('moderation_log')
      .values({
        establishment_id: l3,
        actor_id: p1,
        action: 'SUBMIT',
        from_status: 'DRAFT',
        to_status: 'PENDING',
        created_at: ago(2 * DAY),
      })
      .execute();
    // Assisted (ADR-074): no owner, created by the administrator; no place.
    const l4 = await listing({
      owner: null,
      createdBy: adminId,
      category: shop,
      commune: null,
      status: 'PUBLISHED',
      createdAt: ago(3 * DAY + 2 * HOUR),
    });
    await decided(l4, adminId, 'APPROVE', ago(3 * DAY), 2);
    const l5 = await listing({
      owner: p2,
      createdBy: p2,
      category: repair,
      commune: golfe2,
      status: 'REJECTED',
      createdAt: ago(21 * DAY),
    });
    await decided(l5, p2, 'REJECT', ago(20 * DAY), 4);
    const l6 = await listing({
      owner: p1,
      createdBy: p1,
      category: repair,
      commune: golfe1,
      status: 'DRAFT',
      createdAt: ago(1 * DAY + 6 * HOUR),
    });
    await decided(l6, p1, 'REQUEST_CHANGES', ago(1 * DAY), 6);

    await db
      .insertInto('reports')
      .values([
        {
          establishment_id: l1,
          reason: 'WRONG_INFO',
          description: 'Le numéro ne répond pas.',
          created_at: ago(1 * DAY),
        },
        {
          establishment_id: l2,
          reason: 'CLOSED',
          description: "L'atelier a fermé.",
          status: 'RESOLVED',
          handled_by_id: staffModo.id,
          resolution_note: 'Vérifié par téléphone.',
          resolved_at: ago(39 * DAY),
          created_at: ago(40 * DAY),
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('counts the last 30 days, the inventory as of today', async () => {
    const s = await stats('30');
    expect(s.period.key).toBe('30');
    expect(s.inventory.byStatus).toEqual({
      PUBLISHED: 3,
      PENDING: 1,
      REJECTED: 1,
      DRAFT: 1,
    });
    expect(s.inventory.publishedByCategory).toEqual([
      { key: 'reparation', label: 'Réparation', count: 2 },
      { key: 'commerce', label: 'Commerce', count: 1 },
    ]);
    expect(s.inventory.publishedByCommune).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'golfe-1', count: 1 }),
        expect.objectContaining({ key: 'golfe-2', count: 1 }),
        { key: '', label: '', count: 1 },
      ]),
    );
    expect(s.moderation.decisions).toEqual({
      approved: 2,
      rejected: 1,
      changesRequested: 1,
    });
    // 10 h, 2 h, 4 h and 6 h: the median is 5 h.
    expect(s.moderation).toMatchObject({ medianHours: 5, measured: 4 });
    expect(s.moderation.reportsByReason).toEqual({ WRONG_INFO: 1 });
    expect(s.moderation.reportsByStatus).toEqual({ OPEN: 1 });
    // L1, L3, L5 by their professional; L4 assisted; the draft L6 left out.
    expect(s.creation).toEqual({ assisted: 1, byProfessional: 3 });
    expect(sum(s, 'signups')).toBe(1);
    expect(sum(s, 'published')).toBe(2);
    // About five weeks, each a Monday.
    expect(s.growth.length).toBeGreaterThanOrEqual(5);
    expect(s.growth.length).toBeLessThanOrEqual(6);
    for (const week of s.growth) {
      expect(new Date(`${week.week}T00:00:00Z`).getUTCDay()).toBe(1);
    }
  });

  it('counts the whole history, and 90 days', async () => {
    const all = await stats('all');
    expect(all.period.from).toBeNull();
    expect(all.moderation.decisions.approved).toBe(3);
    // 10, 30, 2, 4 and 6 h: the median is 6 h.
    expect(all.moderation).toMatchObject({ medianHours: 6, measured: 5 });
    expect(sum(all, 'signups')).toBe(3);
    expect(sum(all, 'published')).toBe(3);
    expect(all.moderation.reportsByReason).toEqual({
      WRONG_INFO: 1,
      CLOSED: 1,
    });
    expect(all.creation).toEqual({ assisted: 1, byProfessional: 4 });
    // From the first sign-up, 200 days ago.
    expect(all.growth.length).toBeGreaterThanOrEqual(29);

    const quarter = await stats('90');
    expect(sum(quarter, 'signups')).toBe(2);
    expect(quarter.moderation.decisions.approved).toBe(3);
  });

  it('gives the same figures as a spreadsheet', async () => {
    const response = await http()
      .get('/api/v1/admin/statistics/export?period=30')
      .set('Cookie', admin)
      .expect(200);
    expect(response.headers['content-type']).toMatch(/^text\/csv/);
    expect(response.headers['content-disposition']).toMatch(/attachment/);
    expect(response.text.charCodeAt(0)).toBe(0xfeff);
    expect(response.text).toContain('section;element;nombre');
    expect(response.text).toContain('decisions;publiees;2');
    expect(response.text).toContain('delai median (heures);sur 4 decisions;5');
    expect(response.text).toContain('creation;assistee;1');
  });

  it('is the team’s alone, and refuses an unknown period', async () => {
    await stats('30', admin);
    const pro = await user('PROFESSIONAL', '97790020', ago(DAY));
    const proCookie = await signIn('97790020', pro.password, '203.0.113.203');
    await http()
      .get('/api/v1/admin/statistics')
      .set('Cookie', proCookie)
      .expect(403);
    await http().get('/api/v1/admin/statistics').expect(401);
    const refused = await http()
      .get('/api/v1/admin/statistics?period=7')
      .set('Cookie', moderator)
      .expect(400);
    expect(refused.body).toHaveProperty(['fields', 'period']);
  });
});
