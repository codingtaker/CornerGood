import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  LocationType,
  MediaStatus,
  PublicationStatus,
} from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { randomGenerator } from '../../src/evaluation/performance';
import {
  readReferenceQueries,
  type ReferenceQuery,
} from '../../src/evaluation/sensitivity';
import { REFERENCE_QUERIES_FILE } from '../../src/search/search.controller';
import { insertSyntheticListings } from '../../src/evaluation/synthetic-listings';
import { LocalDiskStorage } from '../../src/media/media-storage';
import { readSearchQuery } from '../../src/search/search-input';
import {
  SCORE_WEIGHTS,
  SearchService,
  type ScoreWeights,
} from '../../src/search/search.service';
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * The public search (contract §4.1, ADR-014, ADR-015, ADR-064), over HTTP on
 * the real application and the least-privilege role.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

/** In Golfe 1, far from any grid line of 0.005°. */
const HERE = { lat: 6.13123, lng: 1.22281 };
/**
 * Identifiers that sort first and last: ties are broken by id, so giving the
 * expected loser the first id makes a wrong ranking fail every time.
 */
const FIRST_ID = '00000000-0000-4000-8000-000000000000';
const LAST_ID = 'ffffffff-ffff-4fff-bfff-ffffffffffff';
/** About 200 m and 2 km north of HERE. */
const NEAR = { lat: HERE.lat + 0.0018, lng: HERE.lng };
const FAR = { lat: HERE.lat + 0.018, lng: HERE.lng };

interface Result {
  slug: string;
  name: string;
  category: { slug: string; name: string; parentSlug: string | null };
  openNow: boolean | null;
  matchedServices: string[];
  position: { lat: number; lng: number } | null;
  distanceMeters: number | null;
  coverPhotoUrl: string | null;
  locationType: LocationType;
}
interface Page {
  data: Result[];
  meta: { page: number; limit: number; total: number };
}

describeWithDatabase('public search', () => {
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let ownerId: string;
  const categories: Record<string, string> = {};
  const services: Record<string, string> = {};
  const communes: Record<string, string> = {};
  /** A point inside Golfe 2, for mobile activities. */
  let golfe2Point: { lat: number; lng: number };

  async function listing(
    options: {
      id?: string;
      name?: string;
      category?: string;
      status?: PublicationStatus;
      type?: LocationType;
      at?: { lat: number; lng: number };
      commune?: string;
      served?: string[];
      services?: string[];
      /** true: Monday 08:00-18:00; or the hours themselves (ADR-062). */
      hours?: boolean | Record<string, [string, string][]>;
      whatsapp?: boolean;
      photo?: MediaStatus;
      /** The approved image imported for its icon (a logo). */
      icon?: boolean;
      description?: string;
    } = {},
  ): Promise<{ id: string; slug: string }> {
    const status = options.status ?? 'PUBLISHED';
    const type = options.type ?? 'FIXED';
    const slug = `fiche-${randomUUID().slice(0, 8)}`;
    const { id } = await db
      .insertInto('establishments')
      .values({
        id: options.id ?? randomUUID(),
        owner_id: ownerId,
        created_by_id: ownerId,
        category_id: categories[options.category ?? 'reparation'],
        entity_type: 'BUSINESS',
        name: options.name ?? 'Atelier',
        slug,
        description: options.description ?? 'Une activité du quartier.',
        phone: '+22890000001',
        whatsapp: options.whatsapp ? '+22890000002' : null,
        opening_hours: options.hours
          ? JSON.stringify(
              options.hours === true
                ? { mon: [['08:00', '18:00']] }
                : options.hours,
            )
          : null,
        publication_status: status,
        published_at: status === 'PUBLISHED' ? sql<Date>`now()` : null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const at = options.at ?? HERE;
    const location = await db
      .insertInto('locations')
      .values({
        establishment_id: id,
        commune_id: communes[options.commune ?? 'golfe-1'],
        location_type: type,
        visibility: type === 'FIXED' ? 'PUBLIC' : 'APPROXIMATE',
        geom:
          type === 'MOBILE'
            ? null
            : sql<string>`ST_SetSRID(ST_MakePoint(${at.lng}, ${at.lat}), 4326)::geography`,
        position_source: type === 'MOBILE' ? null : 'DEVICE_GPS',
        is_primary: true,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (options.served?.length) {
      await db
        .insertInto('location_served_communes')
        .values(
          options.served.map((commune) => ({
            location_id: location.id,
            commune_id: communes[commune],
          })),
        )
        .execute();
    }
    if (options.services?.length) {
      await db
        .insertInto('establishment_services')
        .values(
          options.services.map((service) => ({
            establishment_id: id,
            service_id: services[service],
          })),
        )
        .execute();
    }
    if (options.photo) {
      await db
        .insertInto('media')
        .values({
          establishment_id: id,
          storage_key: `test/${randomUUID()}.webp`,
          mime_type: 'image/webp',
          size_bytes: 12,
          status: options.photo,
          is_cover: true,
          rejection_reason: options.photo === 'REJECTED' ? 'Floue.' : null,
        })
        .execute();
    }
    if (options.icon) {
      await db
        .insertInto('media')
        .values({
          establishment_id: id,
          storage_key: `test/${randomUUID()}.webp`,
          mime_type: 'image/webp',
          size_bytes: 12,
          status: 'APPROVED',
          kind: 'ICON',
          is_cover: false,
        })
        .execute();
    }
    return { id, slug };
  }

  const search = (query: Record<string, string | number>) =>
    request(app.getHttpServer()).get('/api/v1/search').query(query);
  async function found(query: Record<string, string | number>): Promise<Page> {
    const response = await search(query).expect(200);
    return response.body as Page;
  }
  const names = (page: Page) => page.data.map((result) => result.name);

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

    for (const row of await db
      .selectFrom('categories')
      .select(['id', 'slug'])
      .execute()) {
      categories[row.slug] = row.id;
    }
    for (const row of await db
      .selectFrom('services')
      .select(['id', 'slug'])
      .execute()) {
      services[row.slug] = row.id;
    }
    for (const row of await db
      .selectFrom('communes')
      .select(['id', 'slug'])
      .execute()) {
      communes[row.slug] = row.id;
    }
    const inside = await sql<{ lat: number; lng: number }>`
      SELECT ST_Y(p) AS lat, ST_X(p) AS lng
      FROM (SELECT ST_PointOnSurface(boundary::geometry) AS p
            FROM communes WHERE slug = 'golfe-2') AS points`.execute(db);
    golfe2Point = inside.rows[0];
    ownerId = (
      await db
        .insertInto('users')
        .values({
          full_name: 'Afi Propriétaire',
          phone: '+22896600001',
          password_hash: await hashPassword('mot de passe du pro'),
          role: 'PROFESSIONAL',
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    ).id;

    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(createDatabasePool(appUrl.toString()))
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  beforeEach(async () => {
    // Each test sees only its own listings, and has its own 60 searches.
    await db.deleteFrom('establishments').execute();
    await db.deleteFrom('auth_throttle').execute();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('finds published listings only', async () => {
    await listing({ name: 'Garage Publié' });
    for (const status of [
      'DRAFT',
      'PENDING',
      'REJECTED',
      'SUSPENDED',
      'ARCHIVED',
    ] as const) {
      await listing({ name: `Garage ${status}`, status });
    }
    const page = await found({ q: 'garage' });
    expect(names(page)).toEqual(['Garage Publié']);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 1 });
  });

  it('matches name, category and services, without accents or case', async () => {
    await listing({
      name: 'Chez Kossi',
      services: ['reparation-ecran-telephone'],
    });
    await listing({ name: 'Boutique Ama', category: 'commerce' });
    expect(names(await found({ q: 'ECRAN' }))).toEqual(['Chez Kossi']);
    expect(names(await found({ q: 'réparation' }))).toEqual(['Chez Kossi']);
    expect(names(await found({ q: 'boutique' }))).toEqual(['Boutique Ama']);
    // Every word must be found somewhere in the listing.
    expect(names(await found({ q: 'ecran boutique' }))).toEqual([]);
  });

  it('finds the subcategories of a first-level category (ADR-065)', async () => {
    await listing({ name: 'Chez Ama', category: 'maquis' });
    await listing({ name: 'Le Palmier', category: 'restauration' });
    await listing({ name: 'Atelier Kossi' });
    expect(names(await found({ category: 'restauration' })).sort()).toEqual([
      'Chez Ama',
      'Le Palmier',
    ]);
    expect(names(await found({ category: 'maquis' }))).toEqual(['Chez Ama']);
    // The parent's name counts for the words.
    expect(names(await found({ q: 'restauration' })).sort()).toEqual([
      'Chez Ama',
      'Le Palmier',
    ]);
    expect(names(await found({ q: 'maquis' }))).toEqual(['Chez Ama']);
    // Each result names its first-level category, for its drawing.
    const ama = (await found({ q: 'ama' })).data[0];
    expect(ama.category).toEqual({
      slug: 'maquis',
      name: 'Maquis',
      parentSlug: 'restauration',
    });
    const palmier = (await found({ q: 'palmier' })).data[0];
    expect(palmier.category.parentSlug).toBeNull();
  });

  describe('open now (ADR-062, Lomé time)', () => {
    const at = (iso: string) => {
      app.get(SearchService).now = () => new Date(iso);
    };
    afterEach(() => {
      app.get(SearchService).now = () => new Date();
    });

    beforeEach(async () => {
      const day: [string, string][] = [
        ['08:00', '12:00'],
        ['14:00', '18:00'],
      ];
      await listing({ name: 'Journée', hours: { mon: day, tue: day } });
      await listing({ name: 'Soir', hours: { mon: [['14:00', '24:00']] } });
      await listing({ name: 'Fermé le lundi', hours: { mon: [], tue: day } });
      await listing({ name: 'Mardi seulement', hours: { tue: day } });
      await listing({ name: 'Sans horaires' });
    });

    const state = async (query: Record<string, string> = {}) =>
      Object.fromEntries(
        (await found({ category: 'reparation', ...query })).data.map((r) => [
          r.name,
          r.openNow,
        ]),
      );

    it('tells which listings are open, closed or unknown at that moment', async () => {
      at('2026-11-30T10:00:00Z'); // a Monday, 10:00 in Lomé
      expect(await state()).toEqual({
        Journée: true,
        Soir: false,
        'Fermé le lundi': false,
        'Mardi seulement': null,
        'Sans horaires': null,
      });
      at('2026-11-30T13:00:00Z'); // the midday break
      expect((await state()).Journée).toBe(false);
      at('2026-11-30T18:00:00Z'); // closing time: closed
      expect(await state()).toMatchObject({ Journée: false, Soir: true });
      at('2026-11-30T23:59:00Z'); // until midnight, "24:00"
      expect((await state()).Soir).toBe(true);
      at('2026-12-01T09:00:00Z'); // Tuesday
      expect(await state()).toMatchObject({
        'Fermé le lundi': true,
        'Mardi seulement': true,
        Soir: null,
      });
    });

    it('keeps only the open ones with open=now', async () => {
      at('2026-11-30T15:00:00Z');
      expect(
        names(await found({ category: 'reparation', open: 'now' })).sort(),
      ).toEqual(['Journée', 'Soir']);
      const page = await found({ category: 'reparation', open: 'now' });
      expect(page.meta.total).toBe(2);
    });
  });

  it('puts the nearest first with sort=distance, mobile activities last', async () => {
    // Around a point of Golfe 2, which the mobile activity serves.
    const centre = golfe2Point;
    // The far one is more complete and wins on the score.
    await listing({
      id: FIRST_ID,
      name: 'Loin et complet',
      at: { lat: centre.lat + 0.018, lng: centre.lng },
      commune: 'golfe-2',
      hours: true,
      whatsapp: true,
      photo: 'APPROVED',
      services: ['reparation-ecran-telephone'],
    });
    await listing({
      id: LAST_ID,
      name: 'Près',
      at: { lat: centre.lat + 0.0018, lng: centre.lng },
      commune: 'golfe-2',
    });
    await listing({ name: 'Se déplace', type: 'MOBILE', served: ['golfe-2'] });
    const near = {
      category: 'reparation',
      lat: centre.lat,
      lng: centre.lng,
      radius: 5000,
    };
    expect(names(await found(near))[0]).toBe('Loin et complet');
    expect(names(await found({ ...near, sort: 'distance' }))).toEqual([
      'Près',
      'Loin et complet',
      'Se déplace',
    ]);
  });

  it('names the services that answer the query', async () => {
    await listing({
      name: 'Chez Kossi',
      services: ['reparation-ecran-telephone', 'reparation-ordinateurs'],
    });
    const [result] = (await found({ q: 'telephone' })).data;
    expect(result.matchedServices).toEqual([
      "Remplacement d'écran de téléphone",
    ]);
    const [byService] = (await found({ service: 'reparation-ordinateurs' }))
      .data;
    expect(byService.matchedServices).toEqual(["Réparation d'ordinateurs"]);
  });

  it('keeps to the listings that offer the requested service', async () => {
    await listing({
      name: 'Chez Kossi',
      services: ['reparation-ecran-telephone'],
    });
    await listing({
      name: 'Atelier Kodjo',
      services: ['reparation-ordinateurs'],
    });
    await listing({ name: 'Sans service' });
    expect(
      names(await found({ service: 'reparation-ecran-telephone' })),
    ).toEqual(['Chez Kossi']);
  });

  it('ignores a service the catalogue has deactivated', async () => {
    await listing({
      name: 'Chez Kossi',
      services: ['reparation-ecran-telephone'],
    });
    await db
      .updateTable('services')
      .set({ is_active: false })
      .where('slug', '=', 'reparation-ecran-telephone')
      .execute();
    try {
      expect(names(await found({ q: 'ecran' }))).toEqual([]);
      expect(
        names(await found({ service: 'reparation-ecran-telephone' })),
      ).toEqual([]);
    } finally {
      await db
        .updateTable('services')
        .set({ is_active: true })
        .where('slug', '=', 'reparation-ecran-telephone')
        .execute();
    }
  });

  it('ranks by category, then service, then proximity, then completeness (ADR-015)', async () => {
    // "telephone" is in the name of A, in a service of B, and B is far away
    // while A is next door and complete: the service still weighs more.
    await listing({
      id: FIRST_ID,
      name: 'Téléphones Afi',
      category: 'commerce',
      at: NEAR,
      hours: true,
      whatsapp: true,
      photo: 'APPROVED',
    });
    await listing({
      id: LAST_ID,
      name: 'Atelier Kodjo',
      at: FAR,
      services: ['reparation-ecran-telephone'],
    });
    const page = await found({
      q: 'telephone',
      lat: HERE.lat,
      lng: HERE.lng,
      radius: 5000,
    });
    expect(names(page)).toEqual(['Atelier Kodjo', 'Téléphones Afi']);
  });

  it('ranks the requested category above a name, however near and complete', async () => {
    await listing({
      id: FIRST_ID,
      name: 'Réparation Express',
      category: 'commerce',
      at: NEAR,
      hours: true,
      whatsapp: true,
      photo: 'APPROVED',
    });
    await listing({ id: LAST_ID, name: 'Atelier Kodjo', at: FAR });
    const page = await found({
      q: 'reparation',
      lat: HERE.lat,
      lng: HERE.lng,
      radius: 5000,
    });
    expect(names(page)).toEqual(['Atelier Kodjo', 'Réparation Express']);
  });

  it('puts the nearer listing first and leaves out those beyond the radius', async () => {
    await listing({ id: FIRST_ID, name: 'Loin', at: FAR });
    await listing({ id: LAST_ID, name: 'Près', at: NEAR });
    const page = await found({
      category: 'reparation',
      lat: HERE.lat,
      lng: HERE.lng,
      radius: 5000,
    });
    expect(names(page)).toEqual(['Près', 'Loin']);
    expect(page.data[0].distanceMeters).toBeGreaterThan(150);
    expect(page.data[0].distanceMeters).toBeLessThan(250);

    const close = await found({
      category: 'reparation',
      lat: HERE.lat,
      lng: HERE.lng,
      radius: 1000,
    });
    expect(names(close)).toEqual(['Près']);
  });

  it('puts the more complete listing first, all else equal', async () => {
    await listing({ id: FIRST_ID, name: 'Simple' });
    await listing({
      id: LAST_ID,
      name: 'Complète',
      services: ['reparation-ordinateurs'],
      hours: true,
      whatsapp: true,
      photo: 'APPROVED',
    });
    expect(names(await found({ category: 'reparation' }))).toEqual([
      'Complète',
      'Simple',
    ]);
  });

  it('does not count a photo that awaits a decision, nor show it', async () => {
    await listing({ id: FIRST_ID, name: 'Photo en attente', photo: 'PENDING' });
    const approved = await listing({
      id: LAST_ID,
      name: 'Photo validée',
      photo: 'APPROVED',
    });
    const page = await found({ category: 'reparation' });
    expect(names(page)).toEqual(['Photo validée', 'Photo en attente']);
    expect(page.data[0].coverPhotoUrl).toMatch(
      new RegExp(`^/api/v1/listings/${approved.slug}/photos/[0-9a-f-]{36}$`),
    );
    expect(page.data[1].coverPhotoUrl).toBeNull();
  });

  it('takes a logo neither for a photo nor for a cover (ADR-064)', async () => {
    // Equal scores: the first id wins. Counted as a photo, the logo would win.
    await listing({ id: FIRST_ID, name: 'Sans image' });
    await listing({ id: LAST_ID, name: 'Logo seul', icon: true });
    const page = await found({ category: 'reparation' });
    expect(names(page)).toEqual(['Sans image', 'Logo seul']);
    expect(page.data[1].coverPhotoUrl).toBeNull();
  });

  it('finds a mobile activity where it works, without a point (RM-023)', async () => {
    await listing({
      name: 'Plombier mobile',
      type: 'MOBILE',
      commune: 'golfe-1',
      served: ['golfe-2'],
    });
    await listing({ name: 'Atelier fixe', commune: 'golfe-1' });

    expect(names(await found({ commune: 'golfe-2' }))).toEqual([
      'Plombier mobile',
    ]);
    // 100 m: the fixed place of Golfe 1 is out of reach.
    const near = await found({
      lat: golfe2Point.lat,
      lng: golfe2Point.lng,
      radius: 100,
    });
    expect(near.data).toEqual([
      expect.objectContaining({
        name: 'Plombier mobile',
        locationType: 'MOBILE',
        position: null,
        distanceMeters: null,
      }),
    ]);
  });

  it('never reveals the exact point of a home (ADR-046)', async () => {
    await listing({ name: 'Couture à domicile', type: 'HOME_BASED' });
    const [result] = (await found({ q: 'couture' })).data;
    const { lat, lng } = result.position ?? { lat: NaN, lng: NaN };
    // Snapped to the grid of 0.005°, about 550 m (migration 0007).
    expect(lat).toBeCloseTo(6.13, 6);
    expect(lng).toBeCloseTo(1.225, 6);
  });

  it('lists the published listings for the map, never the point of a home (ADR-046, ADR-094)', async () => {
    await listing({ name: 'A domicile', type: 'HOME_BASED' });
    await listing({ name: 'Boutique', at: HERE });
    await listing({ name: 'Mobile', type: 'MOBILE', served: ['golfe-1'] });
    await listing({ name: 'Brouillon', status: 'DRAFT' });
    const response = await request(app.getHttpServer())
      .get('/api/v1/search/places')
      .expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    const { data } = response.body as {
      data: {
        name: string;
        position: { lat: number; lng: number } | null;
        hidden: boolean;
      }[];
    };
    expect(data.map(({ name, hidden }) => [name, hidden])).toEqual([
      ['A domicile', true],
      ['Boutique', false],
      ['Mobile', true],
    ]);
    expect(data[0].position?.lat).toBeCloseTo(6.13, 6);
    expect(data[0].position?.lng).toBeCloseTo(1.225, 6);
    expect(data[1].position?.lat).toBeCloseTo(HERE.lat, 6);
    expect(data[2].position).toBeNull();
  });

  it('keeps to the map viewport, only listings with a point', async () => {
    await listing({ name: 'Dans la zone', at: NEAR });
    await listing({ name: 'Hors zone', at: FAR });
    await listing({ name: 'Mobile', type: 'MOBILE', served: ['golfe-1'] });
    const bbox = [
      HERE.lng - 0.01,
      HERE.lat - 0.01,
      HERE.lng + 0.01,
      HERE.lat + 0.01,
    ].join(',');
    expect(names(await found({ bbox }))).toEqual(['Dans la zone']);
  });

  it('filters on the kind of listing and the category', async () => {
    await listing({ name: 'Atelier' });
    await db
      .updateTable('establishments')
      .set({
        entity_type: 'COMMUNITY',
        category_id: categories['bibliotheque'],
      })
      .where(
        'id',
        '=',
        (await listing({ name: 'Bibliothèque du quartier' })).id,
      )
      .execute();
    expect(names(await found({ entityType: 'COMMUNITY' }))).toEqual([
      'Bibliothèque du quartier',
    ]);
    expect(names(await found({ category: 'bibliotheque' }))).toEqual([
      'Bibliothèque du quartier',
    ]);
    expect(names(await found({ category: 'inconnue' }))).toEqual([]);
  });

  it('pages in a stable order and tells the total past the end', async () => {
    for (let index = 0; index < 5; index += 1) {
      await listing({ name: `Atelier ${index}` });
    }
    const first = await found({ category: 'reparation', limit: 2 });
    const second = await found({ category: 'reparation', limit: 2, page: 2 });
    const third = await found({ category: 'reparation', limit: 2, page: 3 });
    const all = [...names(first), ...names(second), ...names(third)];
    expect(new Set(all).size).toBe(5);
    expect(first.meta).toEqual({ page: 1, limit: 2, total: 5 });
    const beyond = await found({ category: 'reparation', limit: 2, page: 4 });
    expect(beyond).toEqual({ data: [], meta: { page: 4, limit: 2, total: 5 } });
  });

  it('answers 400 for a distance sort without a position, or an unknown filter', async () => {
    await search({ category: 'reparation', sort: 'distance' }).expect(400);
    await search({ category: 'reparation', open: 'tomorrow' }).expect(400);
    await search({ category: 'reparation', sort: 'name' }).expect(400);
  });

  it('answers 400 for an empty or invalid search', async () => {
    const response = await search({}).expect(400);
    const body = response.body as { fields: Record<string, string> };
    expect(Object.keys(body.fields)).toEqual(['q']);
    await search({ q: 'couture', radius: 500 }).expect(400);
  });

  it('is cached briefly, privately when it carries a position (ADR-022)', async () => {
    await search({ q: 'couture' }).expect(
      'Cache-Control',
      'public, max-age=60',
    );
    await search({ lat: HERE.lat, lng: HERE.lng }).expect(
      'Cache-Control',
      'private, max-age=60',
    );
  });

  it('allows 60 searches a minute from one address (§9)', async () => {
    for (let index = 0; index < 60; index += 1) {
      await search({ q: 'couture' }).expect(200);
    }
    const blocked = await search({ q: 'couture' }).expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  describe('other weights, for the sensitivity analysis (ADR-034)', () => {
    it('ranks with the weights given, the public search keeping ADR-015', async () => {
      // Complete but 2.5 km away, against bare but here: the word is only
      // in their names, so proximity and completeness decide.
      const far = await listing({
        name: 'Zorblux complet',
        at: { lat: HERE.lat + 2500 / 111320, lng: HERE.lng },
        services: ['reparation-ecran-telephone'],
        hours: true,
        whatsapp: true,
        photo: 'APPROVED',
      });
      const near = await listing({ name: 'Zorblux nu', at: HERE });
      const searchService = app.get(SearchService);
      const query = readSearchQuery({
        q: 'zorblux',
        lat: String(HERE.lat),
        lng: String(HERE.lng),
      });
      const slugs = async (weights?: ScoreWeights) =>
        (await searchService.search(query, weights)).data.map((r) => r.slug);

      // 0.20 × 1 for the near one; 0.20 × 1/6 + 0.10 × 1 for the far one.
      expect(await slugs()).toEqual([near.slug, far.slug]);
      expect(await slugs(SCORE_WEIGHTS)).toEqual([near.slug, far.slug]);
      expect(
        await slugs({
          category: 0.4,
          service: 0.3,
          proximity: 0,
          completeness: 0.3,
        }),
      ).toEqual([far.slug, near.slug]);
      // The public search is unchanged.
      expect(
        names(await found({ q: 'zorblux', lat: HERE.lat, lng: HERE.lng })),
      ).toEqual(['Zorblux nu', 'Zorblux complet']);
    });
  });

  it('runs without JIT compilation, which cost a search with a position 120 ms (ADR-088)', async () => {
    // Every connection of the pool, the first and the later ones.
    const clients = await Promise.all([pool.connect(), pool.connect()]);
    try {
      for (const client of clients) {
        const { rows } = await client.query<{ jit: string }>('SHOW jit');
        expect(rows[0].jit).toBe('off');
      }
    } finally {
      clients.forEach((client) => client.release());
    }
  });

  describe('fictitious listings, to time the search (ADR-085)', () => {
    it('are accepted by the database and found by the public search', async () => {
      await insertSyntheticListings(db, 60, randomGenerator(1), [
        'plombier',
        'pharmacie',
      ]);
      const { count } = await db
        .selectFrom('establishments')
        .select((eb) => eb.fn.countAll<string>().as('count'))
        .where('publication_status', '=', 'PUBLISHED')
        .executeTakeFirstOrThrow();
      expect(Number(count)).toBe(60);
      // Each name holds one of the two queries, so each listing is found at
      // least once (a category or a service may match the other word too).
      const plumbers = await found({ q: 'plombier', limit: 50 });
      const pharmacies = await found({ q: 'pharmacie', limit: 50 });
      expect(plumbers.meta.total).toBeGreaterThan(0);
      expect(
        plumbers.meta.total + pharmacies.meta.total,
      ).toBeGreaterThanOrEqual(60);
    });

    it('give their cover photos keys the photo storage accepts', async () => {
      // The page measurements write a photo under each key: a key of another
      // shape made every photo of the search page fail (Invalid media key).
      const keys = await insertSyntheticListings(
        db,
        20,
        randomGenerator(2),
        ['plombier'],
        100,
        68_000,
      );
      expect(keys.length).toBeGreaterThan(0);
      const folder = mkdtempSync(join(tmpdir(), 'cornergood-keys-'));
      try {
        const storage = new LocalDiskStorage(folder);
        for (const key of keys) await storage.put(key, Buffer.from('x'));
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
      const sizes = await db
        .selectFrom('media')
        .select('size_bytes')
        .where('storage_key', 'in', keys)
        .execute();
      expect(sizes.map((m) => m.size_bytes)).toEqual(keys.map(() => 68_000));
    });
  });

  describe('the keyword-only method, to measure H4 (ADR-016, ADR-075)', () => {
    async function staff(role: 'MODERATOR' | 'PROFESSIONAL', phone: string) {
      const password = `mot de passe ${role.toLowerCase()}`;
      await db
        .insertInto('users')
        .values({
          full_name: `Équipe ${role}`,
          phone: `+228${phone}`,
          password_hash: await hashPassword(password),
          role,
          ...phraseChosen(role),
        })
        .onConflict((oc) => oc.column('phone').doNothing())
        .execute();
      if (role !== 'PROFESSIONAL') return teamCookie(db, phone);
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', `203.0.113.${phone.slice(-2)}`)
        .set('Cookie', await deviceCookie(db, phone))
        .send({ phone, password })
        .expect(200);
      const header = response.headers['set-cookie'] as unknown as string[];
      return header[0].split(';')[0];
    }
    const evaluate = (cookie: string, query: Record<string, string | number>) =>
      request(app.getHttpServer())
        .get('/api/v1/admin/evaluation/search')
        .set('Cookie', cookie)
        .query(query);
    const compared = async (
      cookie: string,
      query: Record<string, string | number>,
    ) => {
      const response = await evaluate(cookie, query).expect(200);
      return response.body as Page & { method: string };
    };

    it('searches only the name and the description, ranked by words found, then by name', async () => {
      const cookie = await staff('MODERATOR', '96600010');
      await listing({
        name: 'Plomberie Kodjo',
        description: 'Débouchage, fuites et robinets.',
        at: { lat: 6.2, lng: 1.2 },
      });
      await listing({
        name: 'Chez Ama',
        description: 'Plomberie et électricité.',
      });
      await listing({
        name: 'Atelier Bè',
        description: 'Petite plomberie à domicile.',
      });
      // Its category and service answer, but it never says so in its text.
      await listing({
        name: 'Chez Kossi',
        services: ['reparation-ecran-telephone'],
      });

      const keyword = await compared(cookie, {
        method: 'keyword',
        q: 'plomberie fuites',
        lat: HERE.lat,
        lng: HERE.lng,
      });
      expect(keyword.method).toBe('keyword');
      // Two words found first; then one word, by name. The position does
      // not change the order, the distance is only told.
      expect(names(keyword)).toEqual([
        'Plomberie Kodjo',
        'Atelier Bè',
        'Chez Ama',
      ]);
      expect(keyword.data[0].distanceMeters).toBeGreaterThan(5000);
      expect(keyword.data[0].matchedServices).toEqual([]);
      expect(keyword.meta.total).toBe(3);

      // Category and services are left to the multi-criteria method.
      expect(
        names(await compared(cookie, { method: 'keyword', q: 'ecran' })),
      ).toEqual([]);
      const multi = await compared(cookie, {
        method: 'multicriteria',
        q: 'ecran',
      });
      expect(multi.method).toBe('multicriteria');
      expect(names(multi)).toEqual(['Chez Kossi']);
      // The public search is the multi-criteria one, as before.
      expect(names(await found({ q: 'ecran' }))).toEqual(['Chez Kossi']);
    });

    it('is for the team only, and needs a method and words', async () => {
      await listing({ name: 'Plomberie Kodjo' });
      await request(app.getHttpServer())
        .get('/api/v1/admin/evaluation/search')
        .query({ method: 'keyword', q: 'plomberie' })
        .expect(401);
      const pro = await staff('PROFESSIONAL', '96600011');
      await evaluate(pro, { method: 'keyword', q: 'plomberie' }).expect(403);

      const cookie = await staff('MODERATOR', '96600012');
      const noMethod = await evaluate(cookie, { q: 'plomberie' }).expect(400);
      expect(
        (noMethod.body as { fields: Record<string, string> }).fields,
      ).toHaveProperty('method');
      const noWords = await evaluate(cookie, {
        method: 'keyword',
        category: 'reparation',
      }).expect(400);
      expect(
        (noWords.body as { fields: Record<string, string> }).fields,
      ).toHaveProperty('q');
    });

    it('gives the team the reference queries of the sensitivity analysis (ADR-086)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/admin/evaluation/queries')
        .expect(401);
      const pro = await staff('PROFESSIONAL', '96600013');
      await request(app.getHttpServer())
        .get('/api/v1/admin/evaluation/queries')
        .set('Cookie', pro)
        .expect(403);

      const cookie = await staff('MODERATOR', '96600014');
      const response = await request(app.getHttpServer())
        .get('/api/v1/admin/evaluation/queries')
        .set('Cookie', cookie)
        .expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      // The very file the sensitivity analysis reads.
      const file = readReferenceQueries(
        JSON.parse(readFileSync(REFERENCE_QUERIES_FILE, 'utf8')) as unknown,
      );
      const { queries } = response.body as { queries: ReferenceQuery[] };
      expect(queries).toEqual(file);
      expect(queries).toHaveLength(20);
      expect(queries[0].id).toBe('R01');
    });
  });
});
