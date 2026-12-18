import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import { Database } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * Sprint S3 acceptance, over HTTP on the real application, the seeded
 * territory and the least-privilege role: a draft listing is created on the
 * spot, with its position and its commune.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

interface Point {
  lat: number;
  lng: number;
}

describeWithDatabase('listing form (S3), submission (S4)', () => {
  let pool: Pool;
  let appPool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  let cookie: string;
  let otherCookie: string;
  let insideAgoeNyive3: Point;
  let justOutside: Point;
  const paris: Point = { lat: 48.8566, lng: 2.3522 };
  const ids: Record<string, string> = {};

  async function signUp(phone: string, ip: string): Promise<string> {
    const response = await http()
      .post('/api/v1/auth/register')
      .set('X-Forwarded-For', ip)
      .send({
        acceptTerms: true,
        fullName: 'Pro Terrain',
        phone,
        password: 'sur le terrain',
      })
      .expect(201);
    const header = response.headers['set-cookie'] as unknown as string[];
    return header[0].split(';')[0];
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

    // Points computed from the official boundaries themselves.
    const points = await sql<{
      in_lat: number;
      in_lng: number;
      out_lat: number;
      out_lng: number;
    }>`
      WITH inside AS (
        SELECT ST_PointOnSurface(boundary::geometry) AS p
        FROM communes WHERE slug = 'agoe-nyive-3'
      ),
      northmost AS (
        SELECT (ST_DumpPoints(ST_Union(boundary::geometry))).geom AS p FROM communes
        ORDER BY ST_Y((ST_DumpPoints(ST_Union(boundary::geometry))).geom) DESC LIMIT 1
      ),
      outside AS (
        -- 20 m north of the northernmost point of Grand Lomé.
        SELECT ST_Project(p::geography, 20, 0)::geometry AS p FROM northmost
      )
      SELECT ST_Y(inside.p) AS in_lat, ST_X(inside.p) AS in_lng,
             ST_Y(outside.p) AS out_lat, ST_X(outside.p) AS out_lng
      FROM inside, outside
    `.execute(db);
    insideAgoeNyive3 = {
      lat: points.rows[0].in_lat,
      lng: points.rows[0].in_lng,
    };
    justOutside = {
      lat: points.rows[0].out_lat,
      lng: points.rows[0].out_lng,
    };

    for (const slug of ['agoe-nyive-3', 'golfe-1', 'golfe-2']) {
      ids[slug] = (
        await db
          .selectFrom('communes')
          .select('id')
          .where('slug', '=', slug)
          .executeTakeFirstOrThrow()
      ).id;
    }
    for (const slug of ['reparation', 'etablissement-scolaire']) {
      ids[slug] = (
        await db
          .selectFrom('categories')
          .select('id')
          .where('slug', '=', slug)
          .executeTakeFirstOrThrow()
      ).id;
    }

    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    appPool = createDatabasePool(appUrl.toString());
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(appPool)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    cookie = await signUp('96 10 00 01', '203.0.113.120');
    otherCookie = await signUp('96 10 00 02', '203.0.113.121');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  describe('reference data', () => {
    it('lists the 13 communes to choose from', async () => {
      const response = await http().get('/api/v1/communes').expect(200);
      expect((response.body as { communes: unknown[] }).communes).toHaveLength(
        13,
      );
    });

    it('lists the categories of one kind of listing', async () => {
      const response = await http()
        .get('/api/v1/categories?entityType=COMMUNITY')
        .expect(200);
      const categories = (
        response.body as { categories: { applicableTo: string | null }[] }
      ).categories;
      expect(categories.length).toBeGreaterThan(0);
      expect(categories.every((c) => c.applicableTo !== 'BUSINESS')).toBe(true);
    });

    it('lets the lists be kept a day, and answers 304 when they have not changed (§8)', async () => {
      for (const path of [
        '/api/v1/categories',
        '/api/v1/communes',
        '/api/v1/services?category=reparation',
      ]) {
        const first = await http()
          .get(path)
          .expect(200)
          .expect('Cache-Control', 'public, max-age=86400');
        const etag = first.headers.etag as string | undefined;
        expect(etag).toBeDefined();
        await http()
          .get(path)
          .set('If-None-Match', etag as string)
          .expect(304);
      }
      // An error, and the commune of a position, are never kept.
      await http()
        .get('/api/v1/services')
        .expect(400)
        .expect('Cache-Control', 'no-store');
      await http()
        .get('/api/v1/communes/locate?lat=6.17&lng=1.21')
        .expect('Cache-Control', 'no-store');
    });
  });

  describe('subcategories (ADR-065)', () => {
    const categoryId = async (slug: string) =>
      (
        await db
          .selectFrom('categories')
          .select('id')
          .where('slug', '=', slug)
          .executeTakeFirstOrThrow()
      ).id;
    const setActive = (slug: string, isActive: boolean) =>
      db
        .updateTable('categories')
        .set({ is_active: isActive })
        .where('slug', '=', slug)
        .execute();
    interface Listed {
      slug: string;
      parentId: string | null;
    }
    const listed = async () =>
      (
        (await http().get('/api/v1/categories').expect(200)).body as {
          categories: Listed[];
        }
      ).categories;

    it('lists each subcategory with its parent, and hides it with the parent', async () => {
      const restauration = await categoryId('restauration');
      const before = await listed();
      expect(
        before.find((c) => c.slug === 'restauration')?.parentId,
      ).toBeNull();
      expect(before.find((c) => c.slug === 'maquis')?.parentId).toBe(
        restauration,
      );
      await setActive('restauration', false);
      try {
        const after = await listed();
        expect(after.map((c) => c.slug)).not.toContain('maquis');
      } finally {
        await setActive('restauration', true);
      }
    });

    it('gives a subcategory the services of its parent', async () => {
      const response = await http()
        .get('/api/v1/services?category=mecanique-moto')
        .expect(200);
      const slugs = (
        response.body as { services: { slug: string }[] }
      ).services.map((s) => s.slug);
      expect(slugs).toContain('reparation-moto');
      expect(slugs).not.toContain('artisanat-couture');

      await setActive('reparation', false);
      try {
        const hidden = await http()
          .get('/api/v1/services?category=mecanique-moto')
          .expect(200);
        expect(hidden.body).toEqual({ services: [] });
      } finally {
        await setActive('reparation', true);
      }
    });
  });

  describe('GET /communes/locate', () => {
    const locate = (point: Point) =>
      http().get(`/api/v1/communes/locate?lat=${point.lat}&lng=${point.lng}`);

    it('finds the commune whose official boundary covers the point', async () => {
      const response = await locate(insideAgoeNyive3).expect(200);
      expect(response.body).toMatchObject({
        commune: {
          slug: 'agoe-nyive-3',
          name: 'Agoè-Nyivé 3',
          prefecture: 'Agoè-Nyivé',
        },
        method: 'inside',
      });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it('still proposes the nearest commune for a fix 20 m outside Grand Lomé', async () => {
      const response = await locate(justOutside).expect(200);
      expect(response.body).toMatchObject({ method: 'nearby' });
      expect((response.body as { commune: unknown }).commune).not.toBeNull();
    });

    it('answers no commune far from Grand Lomé', async () => {
      await locate(paris).expect(200, { commune: null, method: null });
    });

    it('refuses a missing or impossible position', async () => {
      await http().get('/api/v1/communes/locate?lat=abc&lng=1').expect(400);
      await http().get('/api/v1/communes/locate?lat=95&lng=1').expect(400);
    });
  });

  describe('POST /pro/listings (draft created on the spot)', () => {
    const create = (body: object, as = cookie) =>
      http().post('/api/v1/pro/listings').set('Cookie', as).send(body);
    const base = () => ({
      entityType: 'BUSINESS',
      categoryId: ids.reparation,
      name: 'Réparation Kossi',
    });

    it('creates a fixed activity with the position taken in front of it (sprint criterion)', async () => {
      const capturedAt = new Date().toISOString();
      const response = await create({
        ...base(),
        location: {
          type: 'FIXED',
          communeId: ids['agoe-nyive-3'],
          point: insideAgoeNyive3,
          source: 'DEVICE_GPS',
          accuracyM: 8,
          capturedAt,
        },
      }).expect(201);

      const listing = (response.body as { listing: Record<string, unknown> })
        .listing;
      expect(listing).toMatchObject({
        name: 'Réparation Kossi',
        status: 'DRAFT',
        entityType: 'BUSINESS',
        location: {
          type: 'FIXED',
          visibility: 'PUBLIC',
          commune: { id: ids['agoe-nyive-3'], name: 'Agoè-Nyivé 3' },
          accuracyM: 8,
          servedCommunes: [],
        },
      });
      const point = (listing.location as { point: Point }).point;
      expect(point.lat).toBeCloseTo(insideAgoeNyive3.lat, 6);
      expect(point.lng).toBeCloseTo(insideAgoeNyive3.lng, 6);

      const stored = await db
        .selectFrom('locations')
        .innerJoin(
          'establishments',
          'establishments.id',
          'locations.establishment_id',
        )
        .select([
          'establishments.publication_status',
          'locations.position_source',
          'locations.is_primary',
          sql<boolean>`EXISTS (SELECT 1 FROM business_profiles b WHERE b.establishment_id = establishments.id)`.as(
            'has_profile',
          ),
        ])
        .where('establishments.id', '=', listing.id as string)
        .executeTakeFirstOrThrow();
      expect(stored).toEqual({
        publication_status: 'DRAFT',
        position_source: 'DEVICE_GPS',
        is_primary: true,
        has_profile: true,
      });

      // Listed in the professional space, readable by its owner only.
      const own = await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(200);
      expect(
        (own.body as { listings: Record<string, unknown>[] }).listings[0],
      ).toMatchObject({
        id: listing.id,
        // Its public address, for « Voir » in the pro space (ADR-113).
        slug: listing.slug,
        // With what draws its icon: a first-level category has no parent.
        category: { slug: 'reparation', parentSlug: null },
      });
      await http()
        .get(`/api/v1/pro/listings/${listing.id as string}`)
        .set('Cookie', otherCookie)
        .expect(404);
    });

    it('keeps a home private: approximate, never public', async () => {
      const response = await create({
        ...base(),
        name: 'Couture à domicile',
        location: {
          type: 'HOME_BASED',
          communeId: ids['agoe-nyive-3'],
          point: insideAgoeNyive3,
          source: 'DEVICE_GPS',
        },
      }).expect(201);
      expect(
        (response.body as { listing: { location: { visibility: string } } })
          .listing.location.visibility,
      ).toBe('APPROXIMATE');
    });

    it('creates a mobile activity with the communes it serves, without a point', async () => {
      const response = await create({
        ...base(),
        name: 'Plombier mobile',
        location: {
          type: 'MOBILE',
          communeId: ids['golfe-1'],
          servedCommuneIds: [ids['golfe-1'], ids['golfe-2']],
        },
      }).expect(201);
      const location = (
        response.body as {
          listing: {
            location: { point: unknown; servedCommunes: { id: string }[] };
          };
        }
      ).listing.location;
      expect(location.point).toBeNull();
      expect(location.servedCommunes.map((c) => c.id).sort()).toEqual(
        [ids['golfe-1'], ids['golfe-2']].sort(),
      );
    });

    it('refuses a position far from Grand Lomé', async () => {
      const response = await create({
        ...base(),
        location: {
          type: 'FIXED',
          communeId: ids['agoe-nyive-3'],
          point: paris,
          source: 'DEVICE_GPS',
        },
      }).expect(400);
      expect(
        (response.body as { fields: Record<string, string> }).fields,
      ).toHaveProperty(['location.point']);
    });

    it('refuses a category of the other kind of listing', async () => {
      await create({
        ...base(),
        categoryId: ids['etablissement-scolaire'],
        location: {
          type: 'HOME_BASED',
          communeId: ids['agoe-nyive-3'],
        },
      }).expect(400);
    });

    it('needs a session', async () => {
      await http().post('/api/v1/pro/listings').send(base()).expect(401);
    });

    it('caps the drafts of one account', async () => {
      const { id: ownerId } = await db
        .selectFrom('users')
        .select('id')
        .where('phone', '=', '+22896100002')
        .executeTakeFirstOrThrow();
      for (let index = 0; index < 20; index += 1) {
        await db
          .insertInto('establishments')
          .values({
            owner_id: ownerId,
            created_by_id: ownerId,
            category_id: ids.reparation,
            entity_type: 'BUSINESS',
            name: `Brouillon ${index}`,
            slug: `brouillon-cap-${index}`,
          })
          .execute();
      }
      await create(
        {
          ...base(),
          location: { type: 'HOME_BASED', communeId: ids['golfe-1'] },
        },
        otherCookie,
      ).expect(409);
    });
  });

  describe('submission (S4)', () => {
    const details = () => ({
      categoryId: ids.reparation,
      name: 'Atelier Afi',
      description: 'Réparation de téléphones.',
      phone: '90 12 34 56',
      whatsapp: '',
    });
    const location = () => ({
      type: 'FIXED',
      communeId: ids['agoe-nyive-3'],
      point: insideAgoeNyive3,
      source: 'MANUAL_PIN',
    });
    async function draft(body: object = {}): Promise<string> {
      const response = await http()
        .post('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .send({
          entityType: 'BUSINESS',
          categoryId: ids.reparation,
          name: 'Atelier Afi',
          location: location(),
          ...body,
        })
        .expect(201);
      return (response.body as { listing: { id: string } }).listing.id;
    }
    const submit = (id: string, as = cookie) =>
      http().post(`/api/v1/pro/listings/${id}/submit`).set('Cookie', as);
    const patch = (id: string, body: object, as = cookie) =>
      http().patch(`/api/v1/pro/listings/${id}`).set('Cookie', as).send(body);
    const statusOf = async (id: string) =>
      (
        await db
          .selectFrom('establishments')
          .select('publication_status')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).publication_status;
    const logOf = (id: string) =>
      db
        .selectFrom('moderation_log')
        .select(['action', 'from_status', 'to_status', 'actor_id'])
        .where('establishment_id', '=', id)
        .orderBy('created_at')
        .execute();

    it('lets the owner choose the icon beside the name, in any state', async () => {
      // Complete, so that it may be published below.
      const id = await draft(details());
      const avatar = (body: object, as = cookie) =>
        http()
          .put(`/api/v1/pro/listings/${id}/avatar`)
          .set('Cookie', as)
          .send(body);
      // Automatic at first: the drawing of its category.
      const own = await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(200);
      expect(
        (own.body as { listings: { id: string }[] }).listings.find(
          (listing) => listing.id === id,
        ),
      ).toMatchObject({ avatar: null, coverPhotoId: null });

      const chosen = await avatar({ avatar: 'art:fruit' }).expect(200);
      expect(chosen.body).toMatchObject({ listing: { avatar: 'art:fruit' } });
      await avatar({ avatar: 'art:unicorn' }).expect(400);
      await avatar({ avatar: 'photo' }, otherCookie).expect(404);

      // A photo first, then the photo as the icon.
      const refused = await avatar({ avatar: 'photo' }).expect(400);
      expect(refused.body).toMatchObject({
        fields: { avatar: expect.any(String) as string },
      });
      const { id: photoId } = await db
        .insertInto('media')
        .values({
          establishment_id: id,
          storage_key: `test/${id}.webp`,
          mime_type: 'image/webp',
          size_bytes: 12,
          is_cover: true,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const photo = await avatar({ avatar: 'photo' }).expect(200);
      expect(photo.body).toMatchObject({
        listing: { avatar: 'photo', coverPhotoId: photoId },
      });

      // Still possible once published, and back to automatic.
      await db
        .updateTable('establishments')
        .set({ publication_status: 'PUBLISHED', published_at: new Date() })
        .where('id', '=', id)
        .execute();
      const back = await avatar({ avatar: null }).expect(200);
      expect(back.body).toMatchObject({
        listing: { status: 'PUBLISHED', avatar: null },
      });
    });

    it('names what is missing, then sends the completed draft, with its log line', async () => {
      const id = await draft();
      const refused = await submit(id).expect(422);
      expect(refused.body).toMatchObject({ code: 'SUBMISSION_INCOMPLETE' });
      expect(
        Object.keys((refused.body as { fields: object }).fields).sort(),
      ).toEqual(['description', 'phone']);
      expect(await statusOf(id)).toBe('DRAFT');
      expect(await logOf(id)).toEqual([]);

      const changed = await patch(id, details()).expect(200);
      expect(changed.body).toMatchObject({
        listing: {
          status: 'DRAFT',
          description: 'Réparation de téléphones.',
          phone: '+22890123456',
          whatsapp: null,
        },
      });
      const sent = await submit(id).expect(200);
      expect(sent.body).toMatchObject({ listing: { status: 'PENDING' } });
      const owner = await db
        .selectFrom('establishments')
        .select('owner_id')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      expect(await logOf(id)).toEqual([
        {
          action: 'SUBMIT',
          from_status: 'DRAFT',
          to_status: 'PENDING',
          actor_id: owner.owner_id,
        },
      ]);
    });

    it('submits once when tapped several times at once', async () => {
      const id = await draft(details());

      // The row is held while the four requests arrive, so they really
      // overlap: without the API's own lock, all of them would read DRAFT.
      const held = await db.transaction().execute(async (trx) => {
        await trx
          .selectFrom('establishments')
          .select('id')
          .where('id', '=', id)
          .forUpdate()
          .execute();
        const answers = Promise.all(
          Array.from({ length: 4 }, () => submit(id).then((r) => r.status)),
        );
        await new Promise((resolve) => setTimeout(resolve, 1500));
        // In an object: returned as is, it would be awaited inside the lock.
        return { answers };
      });
      expect((await held.answers).sort()).toEqual([200, 409, 409, 409]);
      expect(await logOf(id)).toHaveLength(1);
    });

    it('changes nothing while the listing is under review', async () => {
      const id = await draft(details());
      await submit(id).expect(200);
      await patch(id, { ...details(), name: 'Autre nom' }).expect(409);
      await submit(id).expect(409);
      expect(await statusOf(id)).toBe('PENDING');
    });

    it("answers 404 for someone else's listing, 401 without a session", async () => {
      const id = await draft(details());
      await submit(id, otherCookie).expect(404);
      await patch(id, details(), otherCookie).expect(404);
      await submit(id, '').expect(401);
      await patch(id, details(), '').expect(401);
      expect(await statusOf(id)).toBe('DRAFT');
    });

    it('keeps the status together with its log line', async () => {
      const id = await draft(details());
      await sql`REVOKE INSERT ON moderation_log FROM cornergood_app`.execute(
        db,
      );
      try {
        await submit(id).expect(500);
      } finally {
        await sql`GRANT INSERT ON moderation_log TO cornergood_app`.execute(db);
      }
      expect(await statusOf(id)).toBe('DRAFT');
    });

    it('asks a mobile activity for the communes it serves', async () => {
      const id = await draft({
        ...details(),
        location: {
          type: 'MOBILE',
          communeId: ids['golfe-1'],
          servedCommuneIds: [ids['golfe-1']],
        },
      });
      await sql`DELETE FROM location_served_communes WHERE location_id IN
        (SELECT id FROM locations WHERE establishment_id = ${id})`.execute(db);
      const refused = await submit(id).expect(422);
      expect((refused.body as { fields: object }).fields).toHaveProperty(
        'location',
      );
    });

    it('lets a rejected listing be corrected, then sent again', async () => {
      const id = await draft(details());
      await db
        .updateTable('establishments')
        .set({ publication_status: 'REJECTED' })
        .where('id', '=', id)
        .execute();
      await submit(id).expect(409);
      await patch(id, details()).expect(200);
      await submit(id).expect(200);
      expect((await logOf(id)).map((line) => line.action)).toEqual([
        'EDIT',
        'SUBMIT',
      ]);
    });

    it('refuses invalid details, and a category of the other kind', async () => {
      const id = await draft(details());
      const refused = await patch(id, {
        ...details(),
        name: 'x',
        phone: '12',
      });
      expect(refused.status).toBe(400);
      expect(
        Object.keys((refused.body as { fields: object }).fields).sort(),
      ).toEqual(['name', 'phone']);
      await patch(id, {
        ...details(),
        categoryId: ids['etablissement-scolaire'],
      }).expect(400);
    });

    describe('changing the place (S4)', () => {
      // An account of its own: the drafts of this file stay under the cap.
      let mine: string;
      beforeAll(async () => {
        mine = await signUp('96 10 00 03', '203.0.113.122');
      });
      async function own(body: object = {}): Promise<string> {
        const response = await http()
          .post('/api/v1/pro/listings')
          .set('Cookie', mine)
          .send({
            entityType: 'BUSINESS',
            location: location(),
            ...details(),
            ...body,
          })
          .expect(201);
        return (response.body as { listing: { id: string } }).listing.id;
      }
      const move = (id: string, place: object, as = mine) =>
        http()
          .put(`/api/v1/pro/listings/${id}/location`)
          .set('Cookie', as)
          .send({ location: place });
      const placeOf = async (id: string) => {
        const row = await db
          .selectFrom('locations')
          .select((eb) => [
            'location_type',
            'visibility',
            'commune_id',
            'position_source',
            'address_hint',
            sql<number | null>`ST_Y(geom::geometry)`.as('lat'),
            eb
              .selectFrom('location_served_communes')
              .select((inner) => inner.fn.countAll<string>().as('count'))
              .whereRef(
                'location_served_communes.location_id',
                '=',
                'locations.id',
              )
              .as('served'),
          ])
          .where('establishment_id', '=', id)
          .where('is_primary', '=', true)
          .execute();
        expect(row).toHaveLength(1);
        return { ...row[0], served: Number(row[0].served) };
      };

      it('moves the pin and changes the commune and the landmark', async () => {
        const id = await own();
        const moved = {
          lat: insideAgoeNyive3.lat + 0.001,
          lng: insideAgoeNyive3.lng,
        };
        const moveResponse = await move(id, {
          type: 'FIXED',
          communeId: ids['golfe-1'],
          point: moved,
          source: 'MANUAL_PIN',
          addressHint: 'Derrière le marché',
        }).expect(200);
        const body: unknown = moveResponse.body;
        expect(body).toMatchObject({
          listing: {
            status: 'DRAFT',
            location: {
              commune: { id: ids['golfe-1'] },
              point: moved,
              source: 'MANUAL_PIN',
              addressHint: 'Derrière le marché',
            },
          },
        });
        expect(await placeOf(id)).toMatchObject({
          commune_id: ids['golfe-1'],
          lat: moved.lat,
          served: 0,
        });
      });

      it('turns a fixed place into a mobile activity, and back', async () => {
        const id = await own();
        await move(id, {
          type: 'MOBILE',
          communeId: ids['golfe-1'],
          servedCommuneIds: [ids['golfe-1'], ids['golfe-2']],
        }).expect(200);
        expect(await placeOf(id)).toMatchObject({
          location_type: 'MOBILE',
          visibility: 'APPROXIMATE',
          lat: null,
          position_source: null,
          served: 2,
        });
        await move(id, location()).expect(200);
        expect(await placeOf(id)).toMatchObject({
          location_type: 'FIXED',
          visibility: 'PUBLIC',
          served: 0,
        });
      });

      it('keeps a home private once moved', async () => {
        const id = await own();
        await move(id, {
          type: 'HOME_BASED',
          communeId: ids['agoe-nyive-3'],
          point: insideAgoeNyive3,
          source: 'DEVICE_GPS',
        }).expect(200);
        expect(await placeOf(id)).toMatchObject({
          location_type: 'HOME_BASED',
          visibility: 'APPROXIMATE',
        });
      });

      it('refuses a wrong place, and changes nothing', async () => {
        const id = await own();
        const before = await placeOf(id);
        const far = await move(id, { ...location(), point: paris }).expect(400);
        expect(far.body).toHaveProperty(['fields', 'location.point']);
        await move(id, { ...location(), type: 'MOBILE' }).expect(400);
        await move(id, { ...location(), communeId: randomUUID() }).expect(400);
        await move(id, {}).expect(400);
        expect(await placeOf(id)).toEqual(before);
      });

      it('changes nothing under review, nor on someone else’s listing', async () => {
        const id = await own();
        await http()
          .post(`/api/v1/pro/listings/${id}/submit`)
          .set('Cookie', mine)
          .expect(200);
        const before = await placeOf(id);
        await move(id, { ...location(), communeId: ids['golfe-1'] }).expect(
          409,
        );
        expect(await placeOf(id)).toEqual(before);

        const draftOfMine = await own();
        await move(draftOfMine, location(), otherCookie).expect(404);
        await move(draftOfMine, location(), '').expect(401);
      });

      it('lets a listing refused for its position be corrected and sent again', async () => {
        const id = await own();
        await db
          .updateTable('establishments')
          .set({ publication_status: 'REJECTED' })
          .where('id', '=', id)
          .execute();
        await move(id, { ...location(), communeId: ids['golfe-1'] }).expect(
          200,
        );
        expect(await statusOf(id)).toBe('DRAFT');
        expect((await logOf(id)).map((line) => line.action)).toEqual(['EDIT']);
        await submit(id, mine).expect(200);
      });
    });

    describe('services, opening hours and email', () => {
      let account: string;
      const catalogue: Record<string, string> = {};
      beforeAll(async () => {
        account = await signUp('96 10 00 04', '203.0.113.123');
        const rows = await db
          .selectFrom('services')
          .select(['id', 'slug'])
          .where('slug', 'in', [
            'reparation-ecran-telephone',
            'reparation-moto',
            'reparation-plomberie',
            'artisanat-couture',
          ])
          .execute();
        for (const row of rows) catalogue[row.slug] = row.id;
      });
      async function own(): Promise<string> {
        const response = await http()
          .post('/api/v1/pro/listings')
          .set('Cookie', account)
          .send({
            entityType: 'BUSINESS',
            location: location(),
            ...details(),
          })
          .expect(201);
        return (response.body as { listing: { id: string } }).listing.id;
      }
      const tick = (id: string, services: object[], as = account) =>
        http()
          .put(`/api/v1/pro/listings/${id}/services`)
          .set('Cookie', as)
          .send({ services });
      const servicesOf = async (id: string) =>
        (
          await db
            .selectFrom('establishment_services')
            .select(['service_id', 'details'])
            .where('establishment_id', '=', id)
            .orderBy('service_id')
            .execute()
        ).map((row) => row.service_id);
      const hours = {
        mon: [
          ['08:00', '12:00'],
          ['14:00', '18:00'],
        ],
        sat: [['09:00', '13:00']],
        sun: [],
      };

      it('lists the catalogue of one category', async () => {
        const response = await http()
          .get('/api/v1/services?category=reparation')
          .expect(200);
        const services = (
          response.body as { services: { slug: string; name: string }[] }
        ).services;
        expect(services.map((s) => s.slug)).toContain(
          'reparation-ecran-telephone',
        );
        expect(services.map((s) => s.slug)).not.toContain('artisanat-couture');
        await db
          .updateTable('services')
          .set({ is_active: false })
          .where('slug', '=', 'reparation-plomberie')
          .execute();
        try {
          const again = await http()
            .get('/api/v1/services?category=reparation')
            .expect(200);
          expect(JSON.stringify(again.body)).not.toContain('plomberie');
        } finally {
          await db
            .updateTable('services')
            .set({ is_active: true })
            .where('slug', '=', 'reparation-plomberie')
            .execute();
        }
        await http().get('/api/v1/services').expect(400);
      });

      it('keeps the email and the opening hours of a draft', async () => {
        const id = await own();
        const saved = await patch(
          id,
          {
            ...details(),
            email: ' Atelier.Afi@Exemple.TG ',
            openingHours: hours,
          },
          account,
        ).expect(200);
        const body: unknown = saved.body;
        expect(body).toMatchObject({
          listing: { email: 'atelier.afi@exemple.tg', openingHours: hours },
        });
        // A field left empty is erased.
        const erased = await patch(id, details(), account).expect(200);
        expect(erased.body).toMatchObject({
          listing: { email: null, openingHours: null },
        });
      });

      it('explains a wrong email or wrong hours', async () => {
        const id = await own();
        const refused = await patch(
          id,
          {
            ...details(),
            email: 'pas-une-adresse',
            openingHours: { mon: [['18:00', '08:00']] },
          },
          account,
        ).expect(400);
        expect(refused.body).toHaveProperty(['fields', 'email']);
        expect(refused.body).toHaveProperty(['fields', 'openingHours']);
      });

      it('ticks services of its category, with their details', async () => {
        const id = await own();
        const ticked = await tick(id, [
          {
            serviceId: catalogue['reparation-moto'],
            details: 'Motos Haojue et Sanili',
          },
          { serviceId: catalogue['reparation-ecran-telephone'] },
        ]).expect(200);
        expect(ticked.body).toMatchObject({
          listing: {
            // In the catalogue's order of names.
            services: [
              {
                id: catalogue['reparation-moto'],
                name: 'Mécanique moto',
                details: 'Motos Haojue et Sanili',
              },
              { id: catalogue['reparation-ecran-telephone'], details: null },
            ],
          },
        });
        // Replaced as a whole.
        await tick(id, []).expect(200);
        expect(await servicesOf(id)).toEqual([]);
      });

      it('refuses a service of another category, twice the same, or inactive', async () => {
        const id = await own();
        await tick(id, [{ serviceId: catalogue['reparation-moto'] }]).expect(
          200,
        );
        const before = await servicesOf(id);

        const other = await tick(id, [
          { serviceId: catalogue['artisanat-couture'] },
        ]).expect(400);
        expect(other.body).toHaveProperty(['fields', 'services']);
        await tick(id, [
          { serviceId: catalogue['reparation-moto'] },
          { serviceId: catalogue['reparation-moto'] },
        ]).expect(400);
        await tick(id, [{ serviceId: randomUUID() }]).expect(400);
        await db
          .updateTable('services')
          .set({ is_active: false })
          .where('slug', '=', 'reparation-plomberie')
          .execute();
        try {
          await tick(id, [
            { serviceId: catalogue['reparation-plomberie'] },
          ]).expect(400);
        } finally {
          await db
            .updateTable('services')
            .set({ is_active: true })
            .where('slug', '=', 'reparation-plomberie')
            .execute();
        }
        expect(await servicesOf(id)).toEqual(before);
      });

      it('drops the services of the old category when the category changes', async () => {
        const id = await own();
        await tick(id, [{ serviceId: catalogue['reparation-moto'] }]).expect(
          200,
        );
        const artisanat = await db
          .selectFrom('categories')
          .select('id')
          .where('slug', '=', 'artisanat')
          .executeTakeFirstOrThrow();
        await patch(
          id,
          { ...details(), categoryId: artisanat.id },
          account,
        ).expect(200);
        expect(await servicesOf(id)).toEqual([]);
        // Kept when the category stays the same.
        await tick(id, [{ serviceId: catalogue['artisanat-couture'] }]).expect(
          200,
        );
        await patch(
          id,
          { ...details(), categoryId: artisanat.id },
          account,
        ).expect(200);
        expect(await servicesOf(id)).toEqual([catalogue['artisanat-couture']]);
      });

      const subcategory = async (slug: string) =>
        (
          await db
            .selectFrom('categories')
            .select('id')
            .where('slug', '=', slug)
            .executeTakeFirstOrThrow()
        ).id;

      it('ticks the services of the parent for a subcategory, and keeps them within the same parent', async () => {
        const id = await own();
        await patch(
          id,
          { ...details(), categoryId: await subcategory('mecanique-moto') },
          account,
        ).expect(200);
        await tick(id, [{ serviceId: catalogue['reparation-moto'] }]).expect(
          200,
        );
        await tick(id, [{ serviceId: catalogue['artisanat-couture'] }]).expect(
          400,
        );
        // To a sibling, then to the parent: same catalogue, ticks kept.
        await patch(
          id,
          { ...details(), categoryId: await subcategory('garage-auto') },
          account,
        ).expect(200);
        expect(await servicesOf(id)).toEqual([catalogue['reparation-moto']]);
        await patch(id, details(), account).expect(200);
        expect(await servicesOf(id)).toEqual([catalogue['reparation-moto']]);
        // To a subcategory of another parent: dropped.
        await patch(
          id,
          { ...details(), categoryId: await subcategory('couture') },
          account,
        ).expect(200);
        expect(await servicesOf(id)).toEqual([]);
      });

      it('refuses a subcategory of another kind of listing, or of a withdrawn parent', async () => {
        const id = await own();
        const church = await patch(
          id,
          { ...details(), categoryId: await subcategory('eglise') },
          account,
        ).expect(400);
        expect(Object.keys((church.body as { fields: object }).fields)).toEqual(
          ['categoryId'],
        );

        await patch(
          id,
          { ...details(), categoryId: await subcategory('maquis') },
          account,
        ).expect(200);
        await db
          .updateTable('categories')
          .set({ is_active: false })
          .where('slug', '=', 'restauration')
          .execute();
        try {
          await patch(
            id,
            { ...details(), categoryId: await subcategory('maquis') },
            account,
          ).expect(400);
          // Nor can it be sent for validation in that category.
          const refused = await submit(id, account).expect(422);
          expect(
            Object.keys((refused.body as { fields: object }).fields),
          ).toContain('categoryId');
        } finally {
          await db
            .updateTable('categories')
            .set({ is_active: true })
            .where('slug', '=', 'restauration')
            .execute();
        }
      });

      it('changes nothing under review nor on someone else’s listing, and reopens a rejected one', async () => {
        const id = await own();
        await tick(id, [{ serviceId: catalogue['reparation-moto'] }]).expect(
          200,
        );
        await tick(id, [], otherCookie).expect(404);
        await tick(id, [], '').expect(401);
        await submit(id, account).expect(200);
        await tick(id, []).expect(409);
        expect(await servicesOf(id)).toEqual([catalogue['reparation-moto']]);

        await db
          .updateTable('establishments')
          .set({ publication_status: 'REJECTED' })
          .where('id', '=', id)
          .execute();
        await tick(id, []).expect(200);
        expect(await statusOf(id)).toBe('DRAFT');
        expect((await logOf(id)).map((line) => line.action)).toEqual([
          'SUBMIT',
          'EDIT',
        ]);
      });

      it('keeps the optional links, rewritten, and refuses a wrong one', async () => {
        const id = await own();
        await patch(
          id,
          {
            ...details(),
            links: { website: 'www.atelier-afi.tg', facebook: '' },
          },
          account,
        ).expect(200);
        const response = await patch(
          id,
          { ...details(), links: { instagram: 'pas une adresse !' } },
          account,
        ).expect(400);
        expect(JSON.stringify(response.body)).toContain('Compte Instagram');

        const row = await db
          .selectFrom('establishments')
          .select('links')
          .where('id', '=', id)
          .executeTakeFirstOrThrow();
        expect(row.links).toEqual({ website: 'https://www.atelier-afi.tg/' });

        // Erased when the fields are emptied.
        await patch(
          id,
          { ...details(), links: { website: '' } },
          account,
        ).expect(200);
        const emptied = await db
          .selectFrom('establishments')
          .select('links')
          .where('id', '=', id)
          .executeTakeFirstOrThrow();
        expect(emptied.links).toBeNull();
      });

      it('lets the database refuse links of an unknown shape', async () => {
        const id = await own();
        for (const links of [
          { youtube: 'https://youtube.com/x' },
          { website: 'javascript:alert(1)' },
          { website: 42 },
          ['https://site.tg'],
        ]) {
          await expect(
            sql`UPDATE establishments SET links = ${JSON.stringify(links)}::jsonb
              WHERE id = ${id}`.execute(db),
          ).rejects.toThrow(/establishment_links_shape/);
        }
      });

      it('shows them on the public page once published', async () => {
        const id = await own();
        await patch(
          id,
          { ...details(), email: 'atelier@exemple.tg', openingHours: hours },
          account,
        ).expect(200);
        await tick(id, [
          { serviceId: catalogue['reparation-moto'], details: 'Pièces neuves' },
        ]).expect(200);
        const { slug } = await db
          .updateTable('establishments')
          .set({ publication_status: 'PUBLISHED', published_at: new Date() })
          .where('id', '=', id)
          .returning('slug')
          .executeTakeFirstOrThrow();
        const page = await http().get(`/api/v1/listings/${slug}`).expect(200);
        expect(page.body).toMatchObject({
          listing: {
            email: 'atelier@exemple.tg',
            openingHours: hours,
            services: [{ name: 'Mécanique moto', details: 'Pièces neuves' }],
          },
        });
      });
    });

    it('counts the listings under review in the limit of one account', async () => {
      await sql`UPDATE establishments SET publication_status = 'PENDING',
        description = 'x', phone = '+22890000000'
        WHERE slug LIKE 'brouillon-cap-%'`.execute(db);
      await http()
        .post('/api/v1/pro/listings')
        .set('Cookie', otherCookie)
        .send({
          entityType: 'BUSINESS',
          categoryId: ids.reparation,
          name: 'Une de plus',
          location: location(),
        })
        .expect(409);
    });
  });
});
