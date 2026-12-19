import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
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
  PublicationStatus,
  UserRole,
} from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import {
  LocalDiskStorage,
  MEDIA_STORAGE,
  newMediaKey,
} from '../../src/media/media-storage';
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * Back-office (S4), over HTTP on the real application and the least-privilege
 * role: who may decide, what each decision changes, and that the status and
 * its log line never part (ADR-010, ADR-011, ADR-019, ADR-039).
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

interface Account {
  id: string;
  cookie: string;
}

describeWithDatabase('back-office (S4)', () => {
  const origin = process.env.WEB_ORIGIN as string;
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let storage: LocalDiskStorage;
  let folder: string;
  let categoryId: string;
  let communeId: string;
  let pro: Account;
  let moderator: Account;
  let admin: Account;
  const http = () => request(app.getHttpServer());

  function cookieOf(response: request.Response): string {
    const header = response.headers['set-cookie'] as unknown as string[];
    return header[0].split(';')[0];
  }

  async function staff(role: UserRole, phone: string, ip: string) {
    const password = `mot de passe ${role.toLowerCase()}`;
    const { id } = await db
      .insertInto('users')
      .values({
        full_name: role === 'ADMIN' ? 'Admin Kodjo' : 'Modo Ama',
        phone: `+228${phone.replace(/ /g, '')}`,
        password_hash: await hashPassword(password),
        role,
        ...phraseChosen(role),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    void ip;
    void password;
    return { id, cookie: await teamCookie(db, phone) };
  }

  /** A complete listing in the given status, with its primary location. */
  async function listing(
    status: PublicationStatus = 'PENDING',
    name = 'Atelier Afi',
  ): Promise<string> {
    const { id } = await db
      .insertInto('establishments')
      .values({
        owner_id: pro.id,
        created_by_id: pro.id,
        category_id: categoryId,
        entity_type: 'BUSINESS',
        name,
        slug: `fiche-${randomUUID()}`,
        description: 'Réparation de téléphones.',
        phone: '+22890000001',
        publication_status: status,
        published_at: status === 'PUBLISHED' ? sql<Date>`now()` : null,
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
        commune_id: communeId,
        location_type: 'FIXED',
        visibility: 'PUBLIC',
        geom: sql<string>`ST_SetSRID(ST_MakePoint(1.2228, 6.1319), 4326)::geography`,
        position_source: 'MANUAL_PIN',
        is_primary: true,
      })
      .execute();
    if (status === 'PENDING') {
      await db
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: pro.id,
          action: 'SUBMIT',
          from_status: 'DRAFT',
          to_status: 'PENDING',
        })
        .execute();
    }
    return id;
  }

  async function photo(
    listingId: string,
    kind: 'PHOTO' | 'ICON' = 'PHOTO',
  ): Promise<string> {
    const key = newMediaKey(listingId);
    await storage.put(key, Buffer.from('RIFF....WEBP'));
    const { id } = await db
      .insertInto('media')
      .values({
        establishment_id: listingId,
        storage_key: key,
        mime_type: 'image/webp',
        size_bytes: 12,
        kind,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  }

  const post = (path: string, as: Account | null, body?: object) => {
    const call = http()
      .post(`/api/v1/admin/${path}`)
      .set('Cookie', as?.cookie ?? '')
      .set('Origin', origin);
    return body ? call.send(body) : call;
  };
  const get = (path: string, as: Account | null) =>
    http()
      .get(`/api/v1/${path}`)
      .set('Cookie', as?.cookie ?? '');
  const statusOf = async (id: string) =>
    db
      .selectFrom('establishments')
      .select(['publication_status', 'published_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  const slugFor = async (id: string) =>
    (
      await db
        .selectFrom('establishments')
        .select('slug')
        .where('id', '=', id)
        .executeTakeFirstOrThrow()
    ).slug;
  const decisionsOf = (id: string) =>
    db
      .selectFrom('moderation_log')
      .select([
        'action',
        'from_status',
        'to_status',
        'reason',
        'actor_id',
        'media_id',
      ])
      .where('establishment_id', '=', id)
      .where('action', '!=', 'SUBMIT')
      .orderBy('created_at')
      .execute();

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
    categoryId = (
      await db
        .selectFrom('categories')
        .select('id')
        .where('slug', '=', 'reparation')
        .executeTakeFirstOrThrow()
    ).id;
    communeId = (
      await db
        .selectFrom('communes')
        .select('id')
        .where('slug', '=', 'golfe-1')
        .executeTakeFirstOrThrow()
    ).id;
    folder = await mkdtemp(join(tmpdir(), 'cornergood-moderation-'));
    storage = new LocalDiskStorage(folder);

    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(createDatabasePool(appUrl.toString()))
      .overrideProvider(MEDIA_STORAGE)
      .useValue(storage)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const registered = await http()
      .post('/api/v1/auth/register')
      .set('X-Forwarded-For', '203.0.113.140')
      .send({
        acceptTerms: true,
        fullName: 'Pro Afi',
        phone: '96 30 00 01',
        password: 'sur le terrain',
      })
      .expect(201);
    pro = {
      id: (registered.body as { user: { id: string } }).user.id,
      cookie: cookieOf(registered),
    };
    moderator = await staff('MODERATOR', '96 30 00 02', '203.0.113.141');
    admin = await staff('ADMIN', '96 30 00 03', '203.0.113.142');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
    await rm(folder, { recursive: true, force: true });
  });

  describe('queue and decision page', () => {
    it('is closed to professionals and to visitors', async () => {
      const id = await listing();
      await get('admin/moderation', pro).expect(403);
      await get('admin/moderation', null).expect(401);
      await get(`admin/listings/${id}`, pro).expect(403);
    });

    it('lists what awaits a decision, the oldest submission first', async () => {
      const first = await listing('PENDING', 'Première');
      const second = await listing('PENDING', 'Seconde');
      const draft = await listing('DRAFT', 'Brouillon');
      await photo(second);
      await photo(second);

      const body: unknown = (
        await get('admin/moderation', moderator).expect(200)
      ).body;
      const queue = (
        body as { listings: { id: string; pendingPhotos: number }[] }
      ).listings;
      const ids = queue.map((item) => item.id);
      expect(ids.indexOf(first)).toBeLessThan(ids.indexOf(second));
      expect(ids).not.toContain(draft);
      expect(queue.find((item) => item.id === second)).toMatchObject({
        name: 'Seconde',
        category: expect.any(String) as string,
        commune: 'Golfe 1',
        pendingPhotos: 2,
      });
    });

    it('shows the private data, the photos and the history', async () => {
      const id = await listing();
      const photoId = await photo(id);
      const body: unknown = (
        await get(`admin/listings/${id}`, moderator).expect(200)
      ).body;
      expect(body).toMatchObject({
        listing: {
          id,
          status: 'PENDING',
          phone: '+22890000001',
          owner: { name: 'Pro Afi', phone: '+22896300001' },
          location: {
            point: { lat: 6.1319, lng: 1.2228 },
            source: 'MANUAL_PIN',
          },
          photos: [{ id: photoId, status: 'PENDING' }],
          log: [{ action: 'SUBMIT', actor: { name: 'Pro Afi' } }],
        },
      });
      await get(`admin/listings/${randomUUID()}`, moderator).expect(404);
      await get('admin/listings/pas-un-id', moderator).expect(404);
    });

    it('shows a photo to moderators only, never cached', async () => {
      const photoId = await photo(await listing());
      await get(`admin/media/${photoId}`, moderator)
        .expect(200)
        .expect('Content-Type', 'image/webp')
        .expect('Cache-Control', 'no-store');
      await get(`admin/media/${photoId}`, pro).expect(403);
      await get(`admin/media/${randomUUID()}`, moderator).expect(404);
    });
  });

  describe('listing decisions (ADR-010, ADR-011)', () => {
    it('lets the administrator publish, with its log line', async () => {
      const id = await listing();
      const body: unknown = (
        await post(`listings/${id}/approve`, admin).expect(200)
      ).body;
      expect(body).toMatchObject({ listing: { status: 'PUBLISHED' } });

      const after = await statusOf(id);
      expect(after.publication_status).toBe('PUBLISHED');
      expect(after.published_at).toBeInstanceOf(Date);
      expect(await decisionsOf(id)).toEqual([
        {
          action: 'APPROVE',
          from_status: 'PENDING',
          to_status: 'PUBLISHED',
          reason: null,
          actor_id: admin.id,
          media_id: null,
        },
      ]);
      // Now public: the public view returns its location.
      const visible = await db
        .selectFrom('public_locations')
        .select('id')
        .where('establishment_id', '=', id)
        .execute();
      expect(visible).toHaveLength(1);
    });

    it('keeps publication and rejection for the administrator', async () => {
      const id = await listing();
      await post(`listings/${id}/approve`, moderator).expect(403);
      await post(`listings/${id}/reject`, moderator, { reason: 'Non' }).expect(
        403,
      );
      await post(`listings/${id}/approve`, pro).expect(403);
      expect((await statusOf(id)).publication_status).toBe('PENDING');
      expect(await decisionsOf(id)).toEqual([]);
    });

    it('decides once: a second decision fails cleanly', async () => {
      const id = await listing();
      await post(`listings/${id}/approve`, admin).expect(200);
      const again = await post(`listings/${id}/approve`, admin).expect(409);
      expect(again.body).toMatchObject({ code: 'INVALID_STATE' });
      await post(`listings/${id}/reject`, admin, {
        reason: 'Trop tard',
      }).expect(409);
      await post(`listings/${await listing('DRAFT')}/approve`, admin).expect(
        409,
      );
      await post(`listings/${randomUUID()}/approve`, admin).expect(404);
      expect(await decisionsOf(id)).toHaveLength(1);
    });

    it('takes one of two simultaneous decisions', async () => {
      const id = await listing();
      // The row is held while both requests arrive, so they really overlap:
      // without the API's own lock, both would read PENDING.
      const held = await db.transaction().execute(async (trx) => {
        await trx
          .selectFrom('establishments')
          .select('id')
          .where('id', '=', id)
          .forUpdate()
          .execute();
        const answers = Promise.all([
          post(`listings/${id}/approve`, admin).then((r) => r.status),
          post(`listings/${id}/reject`, admin, { reason: 'Doublon' }).then(
            (r) => r.status,
          ),
        ]);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        // In an object: returned as is, it would be awaited inside the lock.
        return { answers };
      });
      expect((await held.answers).sort()).toEqual([200, 409]);
      expect(await decisionsOf(id)).toHaveLength(1);
    });

    it('keeps the status together with its log line', async () => {
      const id = await listing();
      await sql`REVOKE INSERT ON moderation_log FROM cornergood_app`.execute(
        db,
      );
      try {
        await post(`listings/${id}/approve`, admin).expect(500);
      } finally {
        await sql`GRANT INSERT ON moderation_log TO cornergood_app`.execute(db);
      }
      const after = await statusOf(id);
      expect(after.publication_status).toBe('PENDING');
      expect(after.published_at).toBeNull();
    });

    it('requires a reason to reject, and changes nothing without one', async () => {
      const id = await listing();
      for (const body of [
        {},
        { reason: '   ' },
        { reason: 'x'.repeat(501) },
        { reason: 4 },
      ]) {
        const refused = await post(`listings/${id}/reject`, admin, body).expect(
          422,
        );
        expect(refused.body).toMatchObject({ code: 'REASON_REQUIRED' });
      }
      expect((await statusOf(id)).publication_status).toBe('PENDING');
      expect(await decisionsOf(id)).toEqual([]);
    });

    it('goes from draft to published: rejected, corrected, sent again, approved', async () => {
      const id = await listing();
      await post(`listings/${id}/reject`, admin, {
        reason: '  Ajoutez une description de vos services.  ',
      }).expect(200);

      // The professional sees why, while correcting.
      const own = () => get(`pro/listings/${id}`, pro).expect(200);
      expect((await own()).body).toMatchObject({
        listing: {
          status: 'REJECTED',
          rejection: { reason: 'Ajoutez une description de vos services.' },
        },
      });
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .send({
          name: 'Atelier Afi',
          categoryId,
          description: 'Réparation de téléphones et de radios, sur place.',
          phone: '90 00 00 01',
          whatsapp: '',
        })
        .expect(200);
      expect((await own()).body).toMatchObject({
        listing: {
          status: 'DRAFT',
          rejection: { reason: expect.any(String) as string },
        },
      });
      await http()
        .post(`/api/v1/pro/listings/${id}/submit`)
        .set('Cookie', pro.cookie)
        .expect(200);
      expect((await own()).body).toMatchObject({
        listing: { status: 'PENDING', rejection: null },
      });

      await post(`listings/${id}/approve`, admin).expect(200);
      expect((await own()).body).toMatchObject({
        listing: { status: 'PUBLISHED', rejection: null },
      });
      expect((await decisionsOf(id)).map((line) => line.action)).toEqual([
        'REJECT',
        'EDIT',
        'APPROVE',
      ]);
    });
  });

  describe('changes to a published listing (ADR-008, ADR-023)', () => {
    const pro_ = (method: 'patch' | 'put' | 'post', path: string) =>
      http()
        [method](`/api/v1/pro/listings/${path}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin);
    const details = (name: string) => ({
      categoryId,
      name,
      description: 'Réparation de téléphones et de tablettes.',
      phone: '90 12 34 56',
      whatsapp: '',
    });
    const place = (commune: string) => ({
      type: 'FIXED',
      communeId: commune,
      point: { lat: 6.1319, lng: 1.2228 },
      source: 'MANUAL_PIN',
    });
    const publicOf = async (id: string) => {
      const { slug } = await db
        .selectFrom('establishments')
        .select('slug')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      return (await get(`listings/${slug}`, null).expect(200)).body as {
        listing: {
          name: string;
          slug: string;
          commune: { name: string } | null;
          services: { name: string }[];
        };
      };
    };
    type Own = {
      listing: {
        name: string;
        rejection: unknown;
        revision: {
          status: string;
          rejectionReason: string | null;
          proposed: {
            details?: { name: string };
            location?: { commune: { name: string } };
            services?: { name: string }[];
          };
        } | null;
      };
    };
    const own = async (id: string) =>
      (await get(`pro/listings/${id}`, pro).expect(200)).body as Own;
    const revisionsOf = (id: string) =>
      db
        .selectFrom('establishment_revisions')
        .select(['status', 'reviewed_by_id', 'rejection_reason'])
        .where('establishment_id', '=', id)
        .orderBy('created_at')
        .execute();
    const queued = async () =>
      (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string; pendingRevision: boolean }[];
        }
      ).listings;
    let golfe2: string;
    let mechanic: string;

    beforeAll(async () => {
      golfe2 = (
        await db
          .selectFrom('communes')
          .select('id')
          .where('slug', '=', 'golfe-2')
          .executeTakeFirstOrThrow()
      ).id;
      mechanic = (
        await db
          .selectFrom('services')
          .select('id')
          .where('slug', '=', 'reparation-moto')
          .executeTakeFirstOrThrow()
      ).id;
    });

    it('keeps the public listing as it is, gathers the parts in one change, and applies it once approved', async () => {
      const id = await listing('PUBLISHED', 'Atelier Afi');
      const before = await publicOf(id);

      await pro_('patch', id).send(details('Atelier Afi et fils')).expect(200);
      await pro_('put', `${id}/location`)
        .send({ location: place(golfe2) })
        .expect(200);
      await pro_('put', `${id}/services`)
        .send({ services: [{ serviceId: mechanic }] })
        .expect(200);

      // Still public, unchanged.
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'PUBLISHED',
      });
      expect((await publicOf(id)).listing).toMatchObject({
        name: 'Atelier Afi',
        services: [],
      });
      const waiting = (await own(id)).listing;
      expect(waiting.name).toBe('Atelier Afi');
      expect(waiting.revision).toMatchObject({
        status: 'PENDING',
        proposed: {
          details: { name: 'Atelier Afi et fils' },
          location: { commune: { name: 'Golfe 2' } },
          services: [{ name: 'Mécanique moto' }],
        },
      });
      expect(await revisionsOf(id)).toHaveLength(1);
      expect((await queued()).find((item) => item.id === id)).toMatchObject({
        pendingRevision: true,
      });

      await post(`listings/${id}/revision/approve`, moderator).expect(403);
      await post(`listings/${id}/revision/approve`, admin).expect(200);

      const after = (await publicOf(id)).listing;
      expect(after).toMatchObject({
        name: 'Atelier Afi et fils',
        // Its address may have been shared: it stays.
        slug: before.listing.slug,
        services: [{ name: 'Mécanique moto' }],
      });
      expect(await revisionsOf(id)).toEqual([
        {
          status: 'APPROVED',
          reviewed_by_id: admin.id,
          rejection_reason: null,
        },
      ]);
      const log = await db
        .selectFrom('moderation_log')
        .select(['action', 'from_status', 'to_status', 'revision_id'])
        .where('establishment_id', '=', id)
        .orderBy('created_at')
        .execute();
      expect(log).toEqual([
        expect.objectContaining({
          action: 'SUBMIT',
          from_status: 'PUBLISHED',
          to_status: 'PUBLISHED',
        }),
        expect.objectContaining({ action: 'APPROVE' }),
      ]);
      expect(log.every((line) => line.revision_id !== null)).toBe(true);
      expect((await queued()).map((item) => item.id)).not.toContain(id);
      expect((await own(id)).listing.revision).toMatchObject({
        status: 'APPROVED',
      });
      // Decided once.
      await post(`listings/${id}/revision/approve`, admin).expect(409);
    });

    it('refuses with a reason the professional reads, the listing unchanged', async () => {
      const id = await listing('PUBLISHED', 'Atelier Koffi');
      await pro_('patch', id).send(details('Autre chose')).expect(200);

      await post(`listings/${id}/revision/reject`, admin, {}).expect(422);
      await post(`listings/${id}/revision/reject`, admin, {
        reason: 'Le nom ne correspond pas à l’enseigne.',
      }).expect(200);

      expect((await publicOf(id)).listing.name).toBe('Atelier Koffi');
      const seen = (await own(id)).listing;
      expect(seen.revision).toMatchObject({
        status: 'REJECTED',
        rejectionReason: 'Le nom ne correspond pas à l’enseigne.',
      });
      // A refused change is not a refused listing.
      expect(seen.rejection).toBeNull();

      // A new change opens a new revision.
      await pro_('patch', id).send(details('Atelier Koffi')).expect(200);
      expect((await revisionsOf(id)).map((r) => r.status)).toEqual([
        'REJECTED',
        'PENDING',
      ]);
    });

    it('checks new links before they are public, as the other details', async () => {
      const id = await listing('PUBLISHED', 'Atelier Sena');
      const links = { website: 'atelier-sena.tg', tiktok: '@atelier.sena' };
      await pro_('patch', id)
        .send({ ...details('Atelier Sena'), links })
        .expect(200);

      const linksOf = async () =>
        ((await publicOf(id)).listing as unknown as { links: unknown }).links;
      expect(await linksOf()).toBeNull();
      expect((await own(id)).listing.revision).toMatchObject({
        status: 'PENDING',
        proposed: {
          details: {
            links: {
              website: 'https://atelier-sena.tg/',
              tiktok: 'https://www.tiktok.com/@atelier.sena',
            },
          },
        },
      });

      await post(`listings/${id}/revision/approve`, admin).expect(200);
      expect(await linksOf()).toEqual({
        website: 'https://atelier-sena.tg/',
        tiktok: 'https://www.tiktok.com/@atelier.sena',
      });
    });

    it('lets the professional withdraw the change before the decision', async () => {
      const id = await listing('PUBLISHED', 'Atelier Yawa');
      await pro_('post', `${id}/revision/cancel`).expect(404);
      await pro_('patch', id).send(details('Atelier Yawa 2')).expect(200);
      await http()
        .post(`/api/v1/pro/listings/${id}/revision/cancel`)
        .set('Origin', origin)
        .expect(401);

      await pro_('post', `${id}/revision/cancel`).expect(200);
      expect((await own(id)).listing.revision).toBeNull();
      expect((await queued()).map((item) => item.id)).not.toContain(id);
      await post(`listings/${id}/revision/approve`, admin).expect(409);
      expect((await revisionsOf(id)).map((r) => r.status)).toEqual([
        'CANCELLED',
      ]);
    });

    it('checks the services again when they are proposed', async () => {
      const id = await listing('PUBLISHED', 'Atelier Edem');
      await pro_('put', `${id}/services`)
        .send({ services: [{ serviceId: randomUUID() }] })
        .expect(400);
      expect(await revisionsOf(id)).toEqual([]);
    });
  });

  describe('deleting a listing (ADR-010)', () => {
    const ask = (id: string, as: Account | null = pro) =>
      http()
        .post(`/api/v1/pro/listings/${id}/deletion`)
        .set('Cookie', as?.cookie ?? '')
        .set('Origin', origin);
    const slugOf = async (id: string) =>
      (
        await db
          .selectFrom('establishments')
          .select('slug')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).slug;
    const revisionsOf = (id: string) =>
      db
        .selectFrom('establishment_revisions')
        .select(['status', 'proposed_changes'])
        .where('establishment_id', '=', id)
        .orderBy('created_at')
        .execute();
    const queuedItem = async (id: string) =>
      (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string; pendingDeletion: boolean }[];
        }
      ).listings.find((item) => item.id === id);
    const ownList = async () =>
      (
        (await get('pro/listings', pro).expect(200)).body as {
          listings: { id: string }[];
        }
      ).listings.map((item) => item.id);

    it('deletes a published listing only once the administrator agrees', async () => {
      const id = await listing('PUBLISHED', 'Atelier Sena');
      const slug = await slugOf(id);
      const photoId = await photo(id);
      const { storage_key } = await db
        .selectFrom('media')
        .select('storage_key')
        .where('id', '=', photoId)
        .executeTakeFirstOrThrow();

      await ask(id, null).expect(401);
      const asked = (await ask(id).expect(200)).body as {
        listing: { status: string; revision: { proposed: object } };
      };
      expect(asked.listing).toMatchObject({
        status: 'PUBLISHED',
        revision: { status: 'PENDING', proposed: { deletion: true } },
      });
      // Asked twice: still one request.
      await ask(id).expect(200);
      expect(await revisionsOf(id)).toHaveLength(1);
      // Still public meanwhile, and nothing else can change.
      await get(`listings/${slug}`, null).expect(200);
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .send({
          categoryId,
          name: 'Autre nom',
          description: 'Réparation de téléphones.',
          phone: '90 12 34 56',
        })
        .expect(409);
      expect(await queuedItem(id)).toMatchObject({ pendingDeletion: true });

      await post(`listings/${id}/revision/approve`, moderator).expect(403);
      const decided = (
        await post(`listings/${id}/revision/approve`, admin).expect(200)
      ).body as { listing: { status: string; log: object[] } };
      expect(decided.listing.status).toBe('ARCHIVED');
      expect(decided.listing.log[0]).toMatchObject({
        action: 'APPROVE',
        toStatus: 'ARCHIVED',
        deletion: true,
      });

      // Gone for the public and for its professional; its photos too.
      await get(`listings/${slug}`, null).expect(404);
      await get(`pro/listings/${id}`, pro).expect(404);
      expect(await ownList()).not.toContain(id);
      expect(await queuedItem(id)).toBeUndefined();
      expect(
        await db
          .selectFrom('media')
          .select('id')
          .where('establishment_id', '=', id)
          .execute(),
      ).toEqual([]);
      expect(await storage.get(storage_key)).toBeNull();
      // The log keeps the request and the decision.
      const log = await db
        .selectFrom('moderation_log')
        .select(['action', 'to_status'])
        .where('establishment_id', '=', id)
        .orderBy('created_at')
        .execute();
      expect(log).toEqual([
        { action: 'SUBMIT', to_status: 'PUBLISHED' },
        { action: 'APPROVE', to_status: 'ARCHIVED' },
      ]);
    });

    it('takes the place of a waiting change; refused or withdrawn, the listing stays', async () => {
      const id = await listing('PUBLISHED', 'Atelier Mawuli');
      const slug = await slugOf(id);
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .send({
          categoryId,
          name: 'Atelier Mawuli 2',
          description: 'Réparation de téléphones.',
          phone: '90 12 34 56',
        })
        .expect(200);
      await ask(id).expect(200);
      expect((await revisionsOf(id)).map((r) => r.status)).toEqual([
        'CANCELLED',
        'PENDING',
      ]);

      await post(`listings/${id}/revision/reject`, admin, {
        reason: 'Des clients vous cherchent encore : appelez-nous.',
      }).expect(200);
      await get(`listings/${slug}`, null).expect(200);
      const seen = (await get(`pro/listings/${id}`, pro).expect(200)).body as {
        listing: { status: string; revision: object };
      };
      expect(seen.listing).toMatchObject({
        status: 'PUBLISHED',
        revision: {
          status: 'REJECTED',
          rejectionReason: 'Des clients vous cherchent encore : appelez-nous.',
          proposed: { deletion: true },
        },
      });

      // Asked again, then withdrawn.
      await ask(id).expect(200);
      await http()
        .post(`/api/v1/pro/listings/${id}/revision/cancel`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .expect(200);
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'PUBLISHED',
      });
      await post(`listings/${id}/revision/approve`, admin).expect(409);
    });

    it('deletes a draft at once, but not a listing under review', async () => {
      const draft = await listing('DRAFT', 'Brouillon Ama');
      const photoId = await photo(draft);
      const { storage_key } = await db
        .selectFrom('media')
        .select('storage_key')
        .where('id', '=', photoId)
        .executeTakeFirstOrThrow();
      expect((await ask(draft).expect(200)).body).toEqual({ listing: null });
      expect(await statusOf(draft)).toMatchObject({
        publication_status: 'ARCHIVED',
      });
      expect(await storage.get(storage_key)).toBeNull();
      expect(await decisionsOf(draft)).toEqual([
        expect.objectContaining({
          action: 'ARCHIVE',
          from_status: 'DRAFT',
          to_status: 'ARCHIVED',
          actor_id: pro.id,
        }),
      ]);
      expect(await ownList()).not.toContain(draft);
      await ask(draft).expect(404);

      const pending = await listing('PENDING', 'En attente Kodjo');
      await ask(pending).expect(409);
      expect(await statusOf(pending)).toMatchObject({
        publication_status: 'PENDING',
      });
    });
  });

  describe('asking for corrections (ADR-010, ADR-072)', () => {
    const asked = 'Ajoutez une photo de votre atelier et vos horaires.';
    type Own = {
      listing: {
        status: string;
        changeRequest: { reason: string } | null;
        rejection: unknown;
      };
    };
    const own = async (id: string) =>
      ((await get(`pro/listings/${id}`, pro).expect(200)).body as Own).listing;
    const queuedIds = async () =>
      (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string }[];
        }
      ).listings.map((item) => item.id);

    it('lets a moderator send a listing back to its professional, who corrects and sends it again', async () => {
      const id = await listing('PENDING', 'Atelier À Corriger');
      expect(await queuedIds()).toContain(id);

      const { body } = (await post(
        `listings/${id}/request-changes`,
        moderator,
        { reason: `  ${asked}  ` },
      ).expect(200)) as { body: { listing: { status: string } } };
      expect(body.listing.status).toBe('DRAFT');
      expect(await statusOf(id)).toMatchObject({ publication_status: 'DRAFT' });
      expect(await decisionsOf(id)).toEqual([
        expect.objectContaining({
          action: 'REQUEST_CHANGES',
          from_status: 'PENDING',
          to_status: 'DRAFT',
          reason: asked,
          actor_id: moderator.id,
        }),
      ]);
      expect(await queuedIds()).not.toContain(id);

      // The professional reads what to correct, as a request, not a refusal.
      expect(await own(id)).toMatchObject({
        status: 'DRAFT',
        changeRequest: { reason: asked },
        rejection: null,
      });
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .send({
          name: 'Atelier À Corriger',
          categoryId,
          description: 'Réparation de téléphones, ouvert du lundi au samedi.',
          phone: '90 00 00 01',
          whatsapp: '',
        })
        .expect(200);
      expect(await own(id)).toMatchObject({ changeRequest: { reason: asked } });
      await http()
        .post(`/api/v1/pro/listings/${id}/submit`)
        .set('Cookie', pro.cookie)
        .expect(200);
      expect(await own(id)).toMatchObject({
        status: 'PENDING',
        changeRequest: null,
      });
      expect(await queuedIds()).toContain(id);
    });

    it('is open to the administrator too, needs a reason, and only fits a listing under review', async () => {
      const id = await listing('PENDING', 'Atelier Règles Corrections');
      await post(`listings/${id}/request-changes`, pro, {
        reason: asked,
      }).expect(403);
      await post(`listings/${id}/request-changes`, null, {
        reason: asked,
      }).expect(401);
      const missing = await post(`listings/${id}/request-changes`, moderator, {
        reason: '',
      }).expect(422);
      expect((missing.body as { code: string }).code).toBe('REASON_REQUIRED');
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'PENDING',
      });
      expect(await decisionsOf(id)).toEqual([]);

      await post(`listings/${id}/request-changes`, admin, {
        reason: asked,
      }).expect(200);
      // Already back with its professional: a second decision fails cleanly.
      const late = await post(`listings/${id}/request-changes`, moderator, {
        reason: asked,
      }).expect(409);
      expect((late.body as { code: string }).code).toBe('INVALID_STATE');
      await post(`listings/${id}/approve`, admin).expect(409);

      const published = await listing('PUBLISHED', 'Atelier Déjà Publié');
      await post(`listings/${published}/request-changes`, moderator, {
        reason: asked,
      }).expect(409);
      await post(`listings/${randomUUID()}/request-changes`, moderator, {
        reason: asked,
      }).expect(404);
    });
  });

  describe('creating a listing for an actor without an account (ADR-012)', () => {
    let point: { lat: number; lng: number };
    beforeAll(async () => {
      const { rows } = await sql<{ lat: number; lng: number }>`
        SELECT ST_Y(p) AS lat, ST_X(p) AS lng FROM (
          SELECT ST_PointOnSurface(boundary::geometry) AS p
          FROM communes WHERE slug = 'golfe-1'
        ) AS inside
      `.execute(db);
      point = rows[0];
    });
    const body = (name: string, extra: object = {}) => ({
      entityType: 'BUSINESS',
      categoryId,
      name,
      description: 'Couture sur mesure, retouches.',
      phone: '90 44 55 66',
      whatsapp: '',
      location: {
        type: 'FIXED',
        communeId,
        point,
        source: 'DEVICE_GPS',
        accuracyM: 12,
        capturedAt: new Date().toISOString(),
      },
      forActorWithoutAccount: true,
      actorConsent: true,
      ...extra,
    });
    const create = (as: Account, payload: object) =>
      http()
        .post('/api/v1/pro/listings')
        .set('Cookie', as.cookie)
        .set('Origin', origin)
        .send(payload);
    type Created = {
      listing: {
        id: string;
        status: string;
        assisted: boolean;
        teamEdit: unknown;
      };
    };
    const rowOf = (id: string) =>
      db
        .selectFrom('establishments')
        .select(['owner_id', 'created_by_id', 'publication_status'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();

    it('lets the administrator create it with the actor’s consent, complete it and publish it through the queue', async () => {
      const { body: created } = (await create(
        admin,
        body('Couture Mama Ablavi'),
      ).expect(201)) as { body: Created };
      const { id } = created.listing;
      expect(created.listing).toMatchObject({
        status: 'DRAFT',
        assisted: true,
        teamEdit: null,
      });
      expect(await rowOf(id)).toEqual({
        owner_id: null,
        created_by_id: admin.id,
        publication_status: 'DRAFT',
      });
      // The consent is in the log, with who collected it.
      const consent = await db
        .selectFrom('moderation_log')
        .select(['action', 'from_status', 'to_status', 'reason', 'actor_id'])
        .where('establishment_id', '=', id)
        .execute();
      expect(consent).toEqual([
        {
          action: 'EDIT',
          from_status: null,
          to_status: 'DRAFT',
          reason: expect.stringContaining('acteur sans compte') as string,
          actor_id: admin.id,
        },
      ]);

      // In the administrator's pro space, worked on like their own.
      const mine = (
        (await get('pro/listings', admin).expect(200)).body as {
          listings: { id: string; assisted: boolean }[];
        }
      ).listings;
      expect(mine).toContainEqual(
        expect.objectContaining({ id, assisted: true }),
      );
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', admin.cookie)
        .send({
          name: 'Couture Mama Ablavi',
          categoryId,
          description: 'Couture sur mesure, retouches et uniformes scolaires.',
          phone: '90 44 55 66',
          whatsapp: '90 44 55 67',
        })
        .expect(200);
      await get(`pro/listings/${id}/media`, admin).expect(200);
      await http()
        .post(`/api/v1/pro/listings/${id}/submit`)
        .set('Cookie', admin.cookie)
        .expect(200);
      expect(await rowOf(id)).toMatchObject({ publication_status: 'PENDING' });

      // Then decided like any other.
      const review = (
        (await get(`admin/listings/${id}`, moderator).expect(200)).body as {
          listing: { owner: unknown; assisted: boolean };
        }
      ).listing;
      expect(review).toMatchObject({ owner: null, assisted: true });
      await post(`listings/${id}/approve`, admin).expect(200);
      expect(await rowOf(id)).toMatchObject({
        owner_id: null,
        publication_status: 'PUBLISHED',
      });
    });

    it('is the administrator’s alone, needs the consent, and stays out of other accounts', async () => {
      const before = await db
        .selectFrom('establishments')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .executeTakeFirstOrThrow();
      await create(pro, body('Couture Pro')).expect(403);
      await create(moderator, body('Couture Modo')).expect(403);
      const missing = await create(
        admin,
        body('Couture Sans Accord', { actorConsent: false }),
      ).expect(400);
      expect(
        (missing.body as { fields: Record<string, string> }).fields,
      ).toHaveProperty('actorConsent');
      const after = await db
        .selectFrom('establishments')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .executeTakeFirstOrThrow();
      expect(after.n).toBe(before.n);

      // A professional's own listing is unchanged by the flags' absence.
      const { body: own } = (await create(admin, {
        ...body('Fiche De L’Administrateur'),
        forActorWithoutAccount: undefined,
        actorConsent: undefined,
      }).expect(201)) as { body: Created };
      expect(own.listing.assisted).toBe(false);
      expect(await rowOf(own.listing.id)).toMatchObject({ owner_id: admin.id });

      // Nobody else works on an assisted listing from their pro space.
      const { body: assisted } = (await create(
        admin,
        body('Couture Hors De Portée'),
      ).expect(201)) as { body: Created };
      await get(`pro/listings/${assisted.listing.id}`, pro).expect(404);
      await get(`pro/listings/${assisted.listing.id}`, moderator).expect(404);
      await http()
        .post(`/api/v1/pro/listings/${assisted.listing.id}/submit`)
        .set('Cookie', pro.cookie)
        .expect(404);
    });
  });

  describe('correcting the position of a published listing (ADR-098)', () => {
    const reason = 'Position relevée sur place.';
    /** In Golfe 2, about 3 km from where the test listings are. */
    const there = { lat: 6.157323, lng: 1.233431 };
    const move = (id: string, as: Account | null, body: object) =>
      http()
        .patch(`/api/v1/admin/listings/${id}/position`)
        .set('Cookie', as?.cookie ?? '')
        .set('Origin', origin)
        .send(body);
    const placeOf = async (id: string) => {
      const row = await db
        .selectFrom('locations')
        .innerJoin('communes', 'communes.id', 'locations.commune_id')
        .select([
          'communes.slug',
          'locations.position_source as source',
          'locations.address_hint as hint',
          sql<number>`ST_Y(locations.geom::geometry)`.as('lat'),
          sql<number>`ST_X(locations.geom::geometry)`.as('lng'),
        ])
        .where('locations.establishment_id', '=', id)
        .executeTakeFirstOrThrow();
      return row;
    };

    it('moves it at once, in the commune of the point, and keeps a trace', async () => {
      const id = await listing('PUBLISHED', 'Garage Déplacé Mensah');
      const { body } = (await move(id, admin, {
        ...there,
        addressHint: 'En face de la pharmacie.',
        reason,
      }).expect(200)) as {
        body: { listing: { location: { point: object; source: string } } };
      };
      expect(body.listing.location).toMatchObject({
        point: there,
        source: 'ADMIN',
      });
      expect(await placeOf(id)).toEqual({
        ...there,
        slug: 'golfe-2',
        source: 'ADMIN',
        hint: 'En face de la pharmacie.',
      });
      expect(await decisionsOf(id)).toEqual([
        expect.objectContaining({
          action: 'EDIT',
          from_status: 'PUBLISHED',
          to_status: 'PUBLISHED',
          reason,
          actor_id: admin.id,
        }),
      ]);
      const page = await get(`listings/${await slugFor(id)}`, null).expect(200);
      expect(
        (page.body as { listing: { location: object } }).listing.location,
      ).toMatchObject({ position: there, commune: { slug: 'golfe-2' } });
    });

    it('is the administrator’s alone, inside Grand Lomé, with a note', async () => {
      const id = await listing('PUBLISHED', 'Garage Immobile Edem');
      const before = await placeOf(id);
      await move(id, moderator, { ...there, reason }).expect(403);
      await move(id, pro, { ...there, reason }).expect(403);
      await move(id, null, { ...there, reason }).expect(401);
      await move(id, admin, there).expect(422);
      for (const wrong of [
        {},
        { lat: 'ici', lng: 1.2 },
        // Latitude and longitude the wrong way round: at sea.
        { lat: there.lng, lng: there.lat },
      ]) {
        const { body } = (await move(id, admin, { ...wrong, reason }).expect(
          400,
        )) as { body: { fields: object } };
        expect(body.fields).toHaveProperty('point');
      }
      expect(await placeOf(id)).toEqual(before);
      expect(await decisionsOf(id)).toEqual([]);
    });

    it('leaves a home to its professional (ADR-046), and what is not public', async () => {
      const home = await listing('PUBLISHED', 'Couture à domicile Ama');
      await db
        .updateTable('locations')
        .set({ location_type: 'HOME_BASED', visibility: 'APPROXIMATE' })
        .where('establishment_id', '=', home)
        .execute();
      await move(home, admin, { ...there, reason }).expect(409);
      expect((await placeOf(home)).slug).not.toBe('golfe-2');
      expect(await decisionsOf(home)).toEqual([]);
      const draft = await listing('DRAFT', 'Garage Brouillon Position');
      await move(draft, admin, { ...there, reason }).expect(409);
    });
  });

  describe('correcting a published listing (ADR-010, ADR-073)', () => {
    const note = 'Numéro corrigé après un signalement.';
    const details = (name: string, phone = '90 11 22 33') => ({
      name,
      categoryId,
      description: 'Réparation de téléphones et de tablettes.',
      phone,
      whatsapp: '',
      reason: note,
    });
    const patch = (id: string, as: Account | null, body: object) =>
      http()
        .patch(`/api/v1/admin/listings/${id}`)
        .set('Cookie', as?.cookie ?? '')
        .set('Origin', origin)
        .send(body);
    const rowOf = (id: string) =>
      db
        .selectFrom('establishments')
        .select(['name', 'slug', 'phone', 'publication_status', 'published_at'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
    const searched = async (q: string) =>
      (
        (await http().get('/api/v1/search').query({ q }).expect(200)).body as {
          data: { name: string }[];
        }
      ).data.map((result) => result.name);
    type Own = {
      listing: { status: string; teamEdit: { reason: string } | null };
    };
    const own = async (id: string) =>
      ((await get(`pro/listings/${id}`, pro).expect(200)).body as Own).listing;

    it('lets the administrator correct it at once, keeping its address, and tells its professional', async () => {
      const id = await listing('PUBLISHED', 'Garage Erroné Mensah');
      const before = await rowOf(id);

      const { body } = (await patch(
        id,
        admin,
        details('Garage Corrigé Mensah'),
      ).expect(200)) as {
        body: { listing: { name: string; status: string } };
      };
      expect(body.listing).toMatchObject({
        name: 'Garage Corrigé Mensah',
        status: 'PUBLISHED',
      });
      // Public at once, at the same address, with its date of publication.
      expect(await rowOf(id)).toEqual({
        name: 'Garage Corrigé Mensah',
        slug: before.slug,
        phone: '+22890112233',
        publication_status: 'PUBLISHED',
        published_at: before.published_at,
      });
      expect(await searched('Corrigé Mensah')).toContain(
        'Garage Corrigé Mensah',
      );
      expect(await decisionsOf(id)).toEqual([
        expect.objectContaining({
          action: 'EDIT',
          from_status: 'PUBLISHED',
          to_status: 'PUBLISHED',
          reason: note,
          actor_id: admin.id,
        }),
      ]);
      // No revision: nothing waits for a decision.
      const revisions = await db
        .selectFrom('establishment_revisions')
        .select('id')
        .where('establishment_id', '=', id)
        .execute();
      expect(revisions).toEqual([]);

      // Its professional reads what was corrected, until they propose a change.
      expect(await own(id)).toMatchObject({ teamEdit: { reason: note } });
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .send({ ...details('Garage Mensah et Fils'), reason: undefined })
        .expect(200);
      expect(await own(id)).toMatchObject({ teamEdit: null });
    });

    it('is the administrator’s alone, needs a note, and waits for a pending change to be decided', async () => {
      const id = await listing('PUBLISHED', 'Garage Règles Édition');
      await patch(id, moderator, details('Autre nom')).expect(403);
      await patch(id, pro, details('Autre nom')).expect(403);
      await patch(id, null, details('Autre nom')).expect(401);
      const missing = await patch(id, admin, {
        ...details('Autre nom'),
        reason: ' ',
      }).expect(422);
      expect((missing.body as { code: string }).code).toBe('REASON_REQUIRED');
      const wrong = await patch(id, admin, {
        ...details('Autre nom'),
        phone: '12',
      }).expect(400);
      expect(
        (wrong.body as { fields: Record<string, string> }).fields,
      ).toHaveProperty('phone');
      expect(await rowOf(id)).toMatchObject({ name: 'Garage Règles Édition' });
      expect(await decisionsOf(id)).toEqual([]);

      // A change of the professional waits: decided first.
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .send({ ...details('Garage Proposé'), reason: undefined })
        .expect(200);
      const waiting = await patch(id, admin, details('Autre nom')).expect(409);
      expect((waiting.body as { code: string }).code).toBe('REVISION_PENDING');
      await post(`listings/${id}/revision/approve`, admin).expect(200);
      await patch(id, admin, details('Garage Revu')).expect(200);

      // A suspended listing is corrected and stays suspended.
      const suspended = await listing('SUSPENDED', 'Garage Suspendu Édité');
      await patch(suspended, admin, details('Garage Suspendu Revu')).expect(
        200,
      );
      expect(await rowOf(suspended)).toMatchObject({
        name: 'Garage Suspendu Revu',
        publication_status: 'SUSPENDED',
      });

      // The others are in their professional's hands.
      for (const status of ['DRAFT', 'PENDING', 'REJECTED'] as const) {
        const other = await listing(status, `Garage ${status}`);
        const refused = await patch(other, admin, details('Autre nom')).expect(
          409,
        );
        expect((refused.body as { code: string }).code).toBe('INVALID_STATE');
      }
      await patch(randomUUID(), admin, details('Autre nom')).expect(404);
    });
  });

  describe('suspending a published listing (ADR-010, ADR-071)', () => {
    const slugOf = async (id: string) =>
      (
        await db
          .selectFrom('establishments')
          .select('slug')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).slug;
    const searched = async (q: string) =>
      (
        (await http().get('/api/v1/search').query({ q }).expect(200)).body as {
          data: { name: string }[];
        }
      ).data.map((result) => result.name);
    type Own = {
      listing: {
        status: string;
        suspension: { reason: string } | null;
        revision: { status: string } | null;
      };
    };
    const own = async (id: string) =>
      ((await get(`pro/listings/${id}`, pro).expect(200)).body as Own).listing;
    const reason = 'Le numéro affiché appartient à une autre personne.';

    it('takes it off search and its public page at once, with its reason', async () => {
      const id = await listing('PUBLISHED', 'Garage Suspendu Koffi');
      const slug = await slugOf(id);
      expect(await searched('Suspendu')).toContain('Garage Suspendu Koffi');
      const { published_at } = await statusOf(id);

      const suspended = await post(`listings/${id}/suspend`, admin, {
        reason,
      }).expect(200);
      const { body } = suspended as { body: { listing: { status: string } } };
      expect(body.listing.status).toBe('SUSPENDED');
      expect(await statusOf(id)).toEqual({
        publication_status: 'SUSPENDED',
        published_at,
      });
      expect(await decisionsOf(id)).toEqual([
        expect.objectContaining({
          action: 'SUSPEND',
          from_status: 'PUBLISHED',
          to_status: 'SUSPENDED',
          reason,
          actor_id: admin.id,
        }),
      ]);
      await get(`listings/${slug}`, null).expect(404);
      expect(await searched('Suspendu')).not.toContain('Garage Suspendu Koffi');

      // Its professional reads why.
      expect(await own(id)).toMatchObject({
        status: 'SUSPENDED',
        suspension: { reason },
      });
    });

    it('puts it back online as it was', async () => {
      const id = await listing('PUBLISHED', 'Garage Retour Ama');
      const slug = await slugOf(id);
      const { published_at } = await statusOf(id);
      await post(`listings/${id}/suspend`, admin, { reason }).expect(200);

      await post(`listings/${id}/reinstate`, admin).expect(200);
      expect(await statusOf(id)).toEqual({
        publication_status: 'PUBLISHED',
        published_at,
      });
      expect((await decisionsOf(id)).map((entry) => entry.action)).toEqual([
        'SUSPEND',
        'REINSTATE',
      ]);
      await get(`listings/${slug}`, null).expect(200);
      expect(await own(id)).toMatchObject({
        status: 'PUBLISHED',
        suspension: null,
      });
    });

    it('stays offline while its category is switched off (ADR-097)', async () => {
      const id = await listing('PUBLISHED', 'Garage Catégorie Fermée');
      await post(`listings/${id}/suspend`, admin, { reason }).expect(200);
      const { category_id } = await db
        .selectFrom('establishments')
        .select('category_id')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      const offer = (is_active: boolean) =>
        db
          .updateTable('categories')
          .set({ is_active })
          .where('id', '=', category_id)
          .execute();

      await offer(false);
      try {
        const refused = await post(`listings/${id}/reinstate`, admin).expect(
          409,
        );
        expect((refused.body as { code: string }).code).toBe(
          'CATEGORY_INACTIVE',
        );
        expect(await statusOf(id)).toMatchObject({
          publication_status: 'SUSPENDED',
        });
      } finally {
        await offer(true);
      }
      await post(`listings/${id}/reinstate`, admin).expect(200);
    });

    it('is the administrator’s alone, needs a reason, and only fits its status', async () => {
      const id = await listing('PUBLISHED', 'Garage Règles Edem');
      await post(`listings/${id}/suspend`, moderator, { reason }).expect(403);
      await post(`listings/${id}/suspend`, pro, { reason }).expect(403);
      await post(`listings/${id}/suspend`, null, { reason }).expect(401);
      const missing = await post(`listings/${id}/suspend`, admin, {
        reason: '  ',
      }).expect(422);
      expect((missing.body as { code: string }).code).toBe('REASON_REQUIRED');
      await post(`listings/${id}/reinstate`, admin).expect(409);
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'PUBLISHED',
      });
      expect(await decisionsOf(id)).toEqual([]);

      const pending = await listing('PENDING', 'Garage Attente Edem');
      const refused = await post(`listings/${pending}/suspend`, admin, {
        reason,
      }).expect(409);
      expect((refused.body as { code: string }).code).toBe('INVALID_STATE');

      await post(`listings/${id}/suspend`, admin, { reason }).expect(200);
      await post(`listings/${id}/suspend`, admin, { reason }).expect(409);
      await post(`listings/${id}/reinstate`, moderator).expect(403);
      await post(`listings/${randomUUID()}/suspend`, admin, {
        reason,
      }).expect(404);
    });

    it('lets the professional propose a correction, decided while it stays suspended', async () => {
      const id = await listing('PUBLISHED', 'Garage Correction Afi');
      await post(`listings/${id}/suspend`, admin, { reason }).expect(200);

      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .send({
          categoryId,
          name: 'Garage Correction Afi',
          description: 'Réparation de motos.',
          phone: '90 12 34 99',
          whatsapp: '',
        })
        .expect(200);
      expect(await own(id)).toMatchObject({
        status: 'SUSPENDED',
        revision: { status: 'PENDING' },
      });
      // The correction waits in the queue; the listing is still not public.
      const queue = (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string; status: string; pendingRevision: boolean }[];
        }
      ).listings;
      expect(queue).toContainEqual(
        expect.objectContaining({
          id,
          status: 'SUSPENDED',
          pendingRevision: true,
        }),
      );

      await post(`listings/${id}/revision/approve`, admin).expect(200);
      const { phone } = await db
        .selectFrom('establishments')
        .select('phone')
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
      expect(phone).toBe('+22890123499');
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'SUSPENDED',
      });

      await post(`listings/${id}/reinstate`, admin).expect(200);
      await get(`listings/${await slugOf(id)}`, null).expect(200);
    });

    it('lets the professional delete it at once, its waiting change with it', async () => {
      const id = await listing('PUBLISHED', 'Garage Fin Kossi');
      const photoId = await photo(id);
      await post(`listings/${id}/suspend`, admin, { reason }).expect(200);
      await http()
        .patch(`/api/v1/pro/listings/${id}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .send({
          categoryId,
          name: 'Garage Fin Kossi',
          description: 'Réparation de motos.',
          phone: '90 12 34 98',
          whatsapp: '',
        })
        .expect(200);

      const deleted = await http()
        .post(`/api/v1/pro/listings/${id}/deletion`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .expect(200);
      expect(deleted.body).toEqual({ listing: null });
      expect(await statusOf(id)).toMatchObject({
        publication_status: 'ARCHIVED',
      });
      const revisions = await db
        .selectFrom('establishment_revisions')
        .select('status')
        .where('establishment_id', '=', id)
        .execute();
      expect(revisions).toEqual([{ status: 'CANCELLED' }]);
      expect(
        await db
          .selectFrom('media')
          .select('id')
          .where('id', '=', photoId)
          .executeTakeFirst(),
      ).toBeUndefined();
      expect((await decisionsOf(id)).at(-1)).toMatchObject({
        action: 'ARCHIVE',
        from_status: 'SUSPENDED',
        to_status: 'ARCHIVED',
      });
    });
  });

  describe('archiving a listing (ADR-087)', () => {
    const reason = 'Activité fermée pour de bon, confirmé par téléphone.';
    const slugOf = async (id: string) =>
      (
        await db
          .selectFrom('establishments')
          .select('slug')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).slug;
    const ownList = async () =>
      (
        (await get('pro/listings', pro).expect(200)).body as {
          listings: { id: string }[];
        }
      ).listings.map((item) => item.id);

    it('takes a published listing off for good, its photos deleted, the reason kept', async () => {
      const id = await listing('PUBLISHED', 'Atelier Archivé Kossi');
      const slug = await slugOf(id);
      const photoId = await photo(id);
      const { storage_key } = await db
        .selectFrom('media')
        .select('storage_key')
        .where('id', '=', photoId)
        .executeTakeFirstOrThrow();

      const archived = (
        await post(`listings/${id}/archive`, admin, { reason }).expect(200)
      ).body as {
        listing: { status: string; log: { action: string; reason: string }[] };
      };
      expect(archived.listing.status).toBe('ARCHIVED');
      expect(archived.listing.log[0]).toMatchObject({
        action: 'ARCHIVE',
        reason,
      });
      expect(await decisionsOf(id)).toEqual([
        expect.objectContaining({
          action: 'ARCHIVE',
          from_status: 'PUBLISHED',
          to_status: 'ARCHIVED',
          reason,
          actor_id: admin.id,
        }),
      ]);
      // Gone for the public and for its professional; its photos too.
      await get(`listings/${slug}`, null).expect(404);
      await get(`pro/listings/${id}`, pro).expect(404);
      expect(await ownList()).not.toContain(id);
      expect(
        await db
          .selectFrom('media')
          .select('id')
          .where('establishment_id', '=', id)
          .execute(),
      ).toEqual([]);
      expect(await storage.get(storage_key)).toBeNull();
      // The team still reads it, with its history.
      await get(`admin/listings/${id}`, moderator).expect(200);
    });

    it('archives a suspended or refused listing, and cancels a waiting change', async () => {
      const suspended = await listing('PUBLISHED', 'Garage Archivé Ama');
      await post(`listings/${suspended}/suspend`, admin, {
        reason: 'Numéro faux.',
      }).expect(200);
      await http()
        .patch(`/api/v1/pro/listings/${suspended}`)
        .set('Cookie', pro.cookie)
        .set('Origin', origin)
        .send({
          categoryId,
          name: 'Garage Archivé Ama',
          description: 'Mécanique et vidange.',
          phone: '90 12 34 57',
        })
        .expect(200);
      await post(`listings/${suspended}/archive`, admin, { reason }).expect(
        200,
      );
      expect(
        await db
          .selectFrom('establishment_revisions')
          .select('status')
          .where('establishment_id', '=', suspended)
          .execute(),
      ).toEqual([{ status: 'CANCELLED' }]);

      const refused = await listing('REJECTED', 'Garage Refusé Edem');
      await post(`listings/${refused}/archive`, admin, { reason }).expect(200);
      expect(await statusOf(refused)).toMatchObject({
        publication_status: 'ARCHIVED',
      });
    });

    it('is the administrator’s alone, needs a reason, and only fits its status', async () => {
      const id = await listing('PUBLISHED', 'Atelier Règles Afi');
      await post(`listings/${id}/archive`, moderator, { reason }).expect(403);
      await post(`listings/${id}/archive`, pro, { reason }).expect(403);
      await post(`listings/${id}/archive`, null, { reason }).expect(401);
      const missing = await post(`listings/${id}/archive`, admin, {
        reason: '  ',
      }).expect(422);
      expect((missing.body as { code: string }).code).toBe('REASON_REQUIRED');
      expect(await decisionsOf(id)).toEqual([]);

      // A draft is its professional's; a pending one is decided instead.
      for (const status of ['DRAFT', 'PENDING'] as const) {
        const other = await listing(status, `Atelier ${status} Afi`);
        const refusal = await post(`listings/${other}/archive`, admin, {
          reason,
        }).expect(409);
        expect((refusal.body as { code: string }).code).toBe('INVALID_STATE');
      }

      await post(`listings/${id}/archive`, admin, { reason }).expect(200);
      await post(`listings/${id}/archive`, admin, { reason }).expect(409);
      await post(`listings/${randomUUID()}/archive`, admin, {
        reason,
      }).expect(404);
    });
  });

  describe('the list of all listings (ADR-077)', () => {
    type Line = {
      id: string;
      name: string;
      status: string;
      assisted: boolean;
      ownerName: string | null;
      commune: string | null;
    };
    type Page = { listings: Line[]; meta: { page: number; total: number } };
    const list = async (query: string, as: Account | null = moderator) =>
      (await get(`admin/listings?${query}`, as).expect(200)).body as Page;
    const names = (page: Page) => page.listings.map((l) => l.name).sort();
    let suspended: string;
    let assisted: string;

    beforeAll(async () => {
      await listing('PENDING', 'Annuaire Écran');
      await listing('PUBLISHED', 'Annuaire Couture');
      await listing('DRAFT', 'Annuaire Brouillon');
      suspended = await listing('SUSPENDED', 'Annuaire Forge');
      assisted = await listing('PUBLISHED', 'Annuaire Sans Compte');
      await db
        .updateTable('establishments')
        .set({ owner_id: null, created_by_id: admin.id })
        .where('id', '=', assisted)
        .execute();
    });

    it('shows every listing sent for validation, never a draft', async () => {
      const page = await list('q=annuaire');
      expect(names(page)).toEqual([
        'Annuaire Couture',
        'Annuaire Forge',
        'Annuaire Sans Compte',
        'Annuaire Écran',
      ]);
      expect(page.meta).toMatchObject({ page: 1, total: 4 });
      const line = page.listings.find((l) => l.id === assisted);
      expect(line).toMatchObject({ assisted: true, ownerName: null });
      const own = page.listings.find((l) => l.name === 'Annuaire Couture');
      expect(own).toMatchObject({ assisted: false, ownerName: 'Pro Afi' });
      // The draft is refused as a filter too.
      await get('admin/listings?status=DRAFT', moderator).expect(400);
    });

    it('finds a name without accents or capitals, % taken as a letter', async () => {
      expect(names(await list('q=ANNUAIRE%20ecran'))).toEqual([
        'Annuaire Écran',
      ]);
      expect((await list('q=%25')).meta.total).toBe(0);
      expect((await list('q=annuaire_')).meta.total).toBe(0);
    });

    it('filters by status, category and commune', async () => {
      const onlySuspended = await list('q=annuaire&status=SUSPENDED');
      expect(onlySuspended.listings.map((l) => l.id)).toEqual([suspended]);
      expect((await list('q=annuaire&category=reparation')).meta.total).toBe(4);
      expect((await list('q=annuaire&category=sante')).meta.total).toBe(0);
      const inGolfe1 = await list('q=annuaire&commune=golfe-1');
      expect(inGolfe1.meta.total).toBe(4);
      expect(inGolfe1.listings[0].commune).toBeTruthy();
      expect((await list('q=annuaire&commune=golfe-2')).meta.total).toBe(0);
    });

    it('pages the results', async () => {
      const second = await list('q=annuaire&page=2');
      expect(second.listings).toEqual([]);
      expect(second.meta).toMatchObject({ page: 2, total: 4 });
      const invalid = await get('admin/listings?page=0', moderator).expect(400);
      expect(invalid.body).toHaveProperty(['fields', 'page']);
    });

    it('is the team’s alone', async () => {
      expect((await list('q=annuaire', admin)).meta.total).toBe(4);
      await get('admin/listings', pro).expect(403);
      await get('admin/listings', null).expect(401);
    });
  });

  describe('professional accounts (ADR-078)', () => {
    const person = { phone: '96 78 00 01', password: 'compte à gérer' };
    let target: Account;
    let published: string;
    let pending: string;
    let draft: string;

    type Summary = {
      id: string;
      fullName: string;
      isActive: boolean;
      listings: number;
    };
    type Detail = Summary & {
      listingsByStatus: Record<string, number>;
      history: {
        action: string;
        reason: string | null;
        actor: { name: string };
      }[];
    };
    const accounts = async (query: string) =>
      (await get(`admin/accounts?${query}`, admin).expect(200)).body as {
        accounts: Summary[];
        meta: { total: number };
      };
    const detail = async () =>
      (
        (await get(`admin/accounts/${target.id}`, admin).expect(200)).body as {
          account: Detail;
        }
      ).account;
    // A device where the code was already entered (ADR-121).
    let device = '';
    const signIn = () =>
      http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.178')
        .set('Cookie', device)
        .send(person);

    beforeAll(async () => {
      const registered = await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.177')
        .send({ acceptTerms: true, fullName: 'Kodjo Élégant', ...person })
        .expect(201);
      target = {
        id: (registered.body as { user: { id: string } }).user.id,
        cookie: cookieOf(registered),
      };
      device = await deviceCookie(db, person.phone);
      published = await listing('PUBLISHED', 'Compte Publiée');
      pending = await listing('PENDING', 'Compte En Attente');
      draft = await listing('DRAFT', 'Compte Brouillon');
      await db
        .updateTable('establishments')
        .set({ owner_id: target.id, created_by_id: target.id })
        .where('id', 'in', [published, pending, draft])
        .execute();
    });

    it('lists professional accounts, found by name or number', async () => {
      const byName = await accounts('q=ELEGANT');
      expect(byName.accounts).toEqual([
        expect.objectContaining({
          id: target.id,
          fullName: 'Kodjo Élégant',
          isActive: true,
          listings: 2, // the draft is not counted
        }),
      ]);
      const byPhone = await accounts('q=7800');
      expect(byPhone.accounts.map((a) => a.id)).toEqual([target.id]);
      // Staff accounts are not managed here.
      expect((await accounts('q=Modo')).meta.total).toBe(0);
      expect((await accounts('q=elegant&status=inactive')).meta.total).toBe(0);
      const listings = (
        await get(`admin/listings?owner=${target.id}`, moderator).expect(200)
      ).body as { listings: { id: string }[] };
      expect(listings.listings.map((l) => l.id).sort()).toEqual(
        [published, pending].sort(),
      );
    });

    it('is the administrator’s alone', async () => {
      await get('admin/accounts', moderator).expect(403);
      await get('admin/accounts', pro).expect(403);
      await get('admin/accounts', null).expect(401);
      await post(`accounts/${target.id}/deactivate`, moderator, {
        reason: 'Essai',
      }).expect(403);
      // A staff account or an unknown id is not a professional account.
      await get(`admin/accounts/${moderator.id}`, admin).expect(404);
      await get(`admin/accounts/${randomUUID()}`, admin).expect(404);
    });

    it('deactivates: no access, published listings suspended, a line kept', async () => {
      await post(`accounts/${target.id}/deactivate`, admin, {
        reason: ' ',
      }).expect(422);
      const response = await post(`accounts/${target.id}/deactivate`, admin, {
        reason: 'Fausses fiches signalées par trois visiteurs.',
      }).expect(200);
      expect(response.body).toMatchObject({
        suspendedListings: 1,
        account: { isActive: false },
      });
      // The open session stops at once, and the password no longer opens.
      await get('auth/me', target).expect(401);
      await signIn().expect(401);

      expect((await statusOf(published)).publication_status).toBe('SUSPENDED');
      expect((await statusOf(pending)).publication_status).toBe('PENDING');
      expect((await statusOf(draft)).publication_status).toBe('DRAFT');
      expect(await decisionsOf(published)).toEqual([
        expect.objectContaining({
          action: 'SUSPEND',
          from_status: 'PUBLISHED',
          to_status: 'SUSPENDED',
          actor_id: admin.id,
          reason: "Compte du professionnel désactivé par l'administrateur.",
        }),
      ]);
      const account = await detail();
      expect(account.history).toEqual([
        expect.objectContaining({
          action: 'DEACTIVATE',
          reason: 'Fausses fiches signalées par trois visiteurs.',
          actor: expect.objectContaining({ name: 'Admin Kodjo' }) as object,
        }),
      ]);
      expect(account.listingsByStatus).toEqual({ SUSPENDED: 1, PENDING: 1 });
      expect((await accounts('q=elegant&status=inactive')).meta.total).toBe(1);
      await post(`accounts/${target.id}/deactivate`, admin, {
        reason: 'Encore',
      }).expect(409);
    });

    it('reactivates: access back, listings left suspended', async () => {
      await post(`accounts/${target.id}/reactivate`, admin).expect(200);
      await signIn().expect(200);
      expect((await statusOf(published)).publication_status).toBe('SUSPENDED');
      const account = await detail();
      expect(account.isActive).toBe(true);
      expect(account.history.map((h) => h.action)).toEqual([
        'REACTIVATE',
        'DEACTIVATE',
      ]);
      await post(`accounts/${target.id}/reactivate`, admin).expect(409);
    });
  });

  describe('checking a listing (ADR-018, ADR-080)', () => {
    const slugOf = async (id: string) =>
      (
        await db
          .selectFrom('establishments')
          .select('slug')
          .where('id', '=', id)
          .executeTakeFirstOrThrow()
      ).slug;
    const checkOf = (id: string) =>
      db
        .selectFrom('establishments')
        .select([
          'publication_status',
          'verification_status',
          'last_verified_at',
        ])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();
    const checksOf = (id: string) =>
      db
        .selectFrom('moderation_log')
        .select([
          'action',
          'from_status',
          'to_status',
          'reason',
          'verification_method',
          'actor_id',
        ])
        .where('establishment_id', '=', id)
        .where('action', 'in', ['VERIFY', 'UNVERIFY'])
        .orderBy('created_at')
        .execute();
    type Public = { verificationStatus: string; verifiedAt: string | null };
    const publicOf = async (slug: string) =>
      (
        (await get(`listings/${slug}`, null).expect(200)).body as {
          listing: Public;
        }
      ).listing;
    type Detail = {
      listing: {
        verification: { status: string; lastVerifiedAt: string | null };
        log: { action: string; verificationMethod: string | null }[];
      };
    };

    it('a moderator marks it verified after a visit; visitors see the date', async () => {
      const id = await listing('PUBLISHED', 'Atelier Vérifié Kossi');
      const slug = await slugOf(id);
      expect(await publicOf(slug)).toMatchObject({
        verificationStatus: 'UNVERIFIED',
        verifiedAt: null,
      });

      const { body } = (await post(`listings/${id}/verify`, moderator, {
        method: 'VISIT',
        note: '  Atelier trouvé à l’adresse indiquée.  ',
      }).expect(200)) as { body: Detail };
      expect(body.listing.verification.status).toBe('VERIFIED');
      expect(body.listing.verification.lastVerifiedAt).not.toBeNull();
      expect(body.listing.log[0]).toMatchObject({
        action: 'VERIFY',
        verificationMethod: 'VISIT',
      });
      const row = await checkOf(id);
      expect(row).toMatchObject({
        publication_status: 'PUBLISHED',
        verification_status: 'VERIFIED',
      });
      expect(row.last_verified_at).toBeInstanceOf(Date);
      expect(await checksOf(id)).toEqual([
        {
          action: 'VERIFY',
          from_status: 'PUBLISHED',
          to_status: 'PUBLISHED',
          reason: 'Atelier trouvé à l’adresse indiquée.',
          verification_method: 'VISIT',
          actor_id: moderator.id,
        },
      ]);
      const seen = await publicOf(slug);
      expect(seen.verificationStatus).toBe('VERIFIED');
      expect(new Date(seen.verifiedAt as string).getTime()).toBe(
        row.last_verified_at?.getTime(),
      );
    });

    it('after a report, the team confirms again or says why it could not', async () => {
      const id = await listing('PUBLISHED', 'Atelier Signalé Abla');
      const slug = await slugOf(id);
      await post(`listings/${id}/verify`, moderator, {
        method: 'PHONE',
      }).expect(200);
      const first = (await checkOf(id)).last_verified_at as Date;

      await http()
        .post(`/api/v1/listings/${slug}/reports`)
        .set('Origin', origin)
        .set('X-Forwarded-For', '10.80.0.1')
        .send({
          reason: 'CLOSED',
          description: "L'atelier a fermé.",
          reporterContact: '91 23 45 67',
        })
        .expect(201);
      expect((await checkOf(id)).verification_status).toBe(
        'VERIFICATION_PENDING',
      );
      expect((await publicOf(slug)).verifiedAt).toBeNull();

      // Not confirmed: how, and why, are both required.
      const refused = await post(`listings/${id}/unverify`, admin, {
        method: 'VISIT',
      }).expect(422);
      const fieldsOf = (r: request.Response) =>
        Object.keys((r.body as { fields: object }).fields);
      expect(fieldsOf(refused)).toEqual(['note']);
      const badMethod = await post(`listings/${id}/unverify`, admin, {
        method: 'SMS',
        note: 'Personne sur place.',
      }).expect(422);
      expect(fieldsOf(badMethod)).toEqual(['method']);
      await post(`listings/${id}/unverify`, admin, {
        method: 'VISIT',
        note: 'x'.repeat(501),
      }).expect(422);
      expect((await checkOf(id)).verification_status).toBe(
        'VERIFICATION_PENDING',
      );

      await post(`listings/${id}/unverify`, admin, {
        method: 'VISIT',
        note: 'Personne sur place, rideau baissé.',
      }).expect(200);
      const row = await checkOf(id);
      expect(row.verification_status).toBe('UNVERIFIED');
      // The last good check stays in base, but visitors no longer see it.
      expect(row.last_verified_at?.getTime()).toBe(first.getTime());
      expect(await publicOf(slug)).toMatchObject({
        verificationStatus: 'UNVERIFIED',
        verifiedAt: null,
      });
      await post(`listings/${id}/unverify`, admin, {
        method: 'PHONE',
        note: 'Toujours pas de réponse.',
      }).expect(409);

      // Confirmed again later: verified, with a new date.
      await post(`listings/${id}/verify`, moderator, {
        method: 'PHONE',
        note: 'Rouvert après travaux.',
      }).expect(200);
      const again = await checkOf(id);
      expect(again.verification_status).toBe('VERIFIED');
      expect(again.last_verified_at?.getTime()).toBeGreaterThan(
        first.getTime(),
      );
      expect((await checksOf(id)).map((c) => c.action)).toEqual([
        'VERIFY',
        'UNVERIFY',
        'VERIFY',
      ]);
    });

    it('only the team, only a listing out of its professional’s hands', async () => {
      const id = await listing('PUBLISHED', 'Atelier Gardé');
      const draft = await listing('DRAFT', 'Brouillon Pas Prêt');
      const pending = await listing('PENDING', 'Fiche En Attente Vue');
      const visit = { method: 'VISIT' };

      await post(`listings/${id}/verify`, null, visit).expect(401);
      await post(`listings/${id}/verify`, pro, visit).expect(403);
      await post(`listings/${randomUUID()}/verify`, moderator, visit).expect(
        404,
      );
      await post(`listings/${draft}/verify`, moderator, visit).expect(409);
      expect((await checkOf(draft)).verification_status).toBe('UNVERIFIED');
      // Checked before publication (an assisted listing, say): status kept.
      await post(`listings/${pending}/verify`, moderator, visit).expect(200);
      expect(await checkOf(pending)).toMatchObject({
        publication_status: 'PENDING',
        verification_status: 'VERIFIED',
      });
      expect(await checksOf(id)).toEqual([]);
    });

    it('the base keeps the method on check lines only', async () => {
      const id = await listing('PUBLISHED', 'Atelier Contrainte');
      const line = (action: 'VERIFY' | 'APPROVE', method: 'VISIT' | null) =>
        db
          .insertInto('moderation_log')
          .values({
            establishment_id: id,
            actor_id: admin.id,
            action,
            verification_method: method,
          })
          .execute();
      await expect(line('VERIFY', null)).rejects.toThrow(
        /moderation_log_verification_method/,
      );
      await expect(line('APPROVE', 'VISIT')).rejects.toThrow(
        /moderation_log_verification_method/,
      );
    });
  });

  describe('photo decisions (ADR-019, ADR-039)', () => {
    const photoOf = (id: string) =>
      db
        .selectFrom('media')
        .select(['status', 'rejection_reason'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();

    it("brings the image of a published listing's icon to the queue, public once approved", async () => {
      const listingId = await listing('PUBLISHED', 'Avec une icône');
      const quiet = await listing('PUBLISHED', 'Sans rien à voir');
      await db
        .updateTable('establishments')
        .set({ avatar: 'image' })
        .where('id', '=', listingId)
        .execute();
      const id = await photo(listingId, 'ICON');

      const queue = (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string; pendingPhotos: number }[];
        }
      ).listings;
      expect(queue.find((item) => item.id === listingId)).toMatchObject({
        pendingPhotos: 1,
      });
      expect(queue.map((item) => item.id)).not.toContain(quiet);
      const page = (
        await get(`admin/listings/${listingId}`, moderator).expect(200)
      ).body as { listing: { photos: { id: string; kind: string }[] } };
      expect(page.listing.photos).toEqual([
        expect.objectContaining({ id, kind: 'ICON' }),
      ]);

      const { slug } = await db
        .selectFrom('establishments')
        .select('slug')
        .where('id', '=', listingId)
        .executeTakeFirstOrThrow();
      const before = (await get(`listings/${slug}`, null).expect(200)).body as {
        listing: { iconImageId: string | null; photos: unknown[] };
      };
      expect(before.listing.iconImageId).toBeNull();

      await post(`media/${id}/approve`, moderator).expect(200);
      const after = (await get(`listings/${slug}`, null).expect(200)).body as {
        listing: { avatar: string; iconImageId: string; photos: unknown[] };
      };
      // Its icon, never one of the photos of its gallery.
      expect(after.listing).toMatchObject({ avatar: 'image', iconImageId: id });
      expect(after.listing.photos).toEqual([]);
      await get(`listings/${slug}/photos/${id}`, null).expect(200);
      const queued = (
        (await get('admin/moderation', moderator).expect(200)).body as {
          listings: { id: string }[];
        }
      ).listings;
      expect(queued.map((item) => item.id)).not.toContain(listingId);
    });

    it('lets a moderator approve a photo, once, with its log line', async () => {
      const listingId = await listing();
      const id = await photo(listingId);
      const body: unknown = (
        await post(`media/${id}/approve`, moderator).expect(200)
      ).body;
      expect(body).toMatchObject({ photo: { id, status: 'APPROVED' } });
      expect(await photoOf(id)).toEqual({
        status: 'APPROVED',
        rejection_reason: null,
      });
      expect(await decisionsOf(listingId)).toEqual([
        {
          action: 'APPROVE_MEDIA',
          from_status: null,
          to_status: null,
          reason: null,
          actor_id: moderator.id,
          media_id: id,
        },
      ]);
      const again = await post(`media/${id}/approve`, admin).expect(409);
      expect(again.body).toMatchObject({ code: 'INVALID_STATE' });
      await post(`media/${id}/approve`, pro).expect(403);
    });

    it('refuses a photo with a reason the professional reads', async () => {
      const listingId = await listing();
      const id = await photo(listingId);
      await post(`media/${id}/reject`, moderator, { reason: ' ' }).expect(422);
      expect((await photoOf(id)).status).toBe('PENDING');

      await post(`media/${id}/reject`, moderator, {
        reason: 'On lit le numéro de la maison.',
      }).expect(200);
      const body: unknown = (
        await get(`pro/listings/${listingId}/media`, pro).expect(200)
      ).body;
      expect(body).toEqual({
        photos: [
          {
            id,
            status: 'REJECTED',
            isCover: false,
            rejectionReason: 'On lit le numéro de la maison.',
          },
        ],
      });
    });

    it('leaves the photos of a draft to its owner', async () => {
      const id = await photo(await listing('DRAFT'));
      await post(`media/${id}/approve`, moderator).expect(409);
      expect((await photoOf(id)).status).toBe('PENDING');
      await post(`media/${randomUUID()}/approve`, moderator).expect(404);
    });

    it('keeps the decision once the refused photo is deleted', async () => {
      const listingId = await listing();
      const id = await photo(listingId);
      await post(`media/${id}/reject`, moderator, { reason: 'Floue.' }).expect(
        200,
      );
      await post(`listings/${listingId}/reject`, admin, {
        reason: 'Remplacez la photo floue.',
      }).expect(200);
      await http()
        .delete(`/api/v1/pro/listings/${listingId}/media/${id}`)
        .set('Cookie', pro.cookie)
        .expect(204);
      expect(
        (await decisionsOf(listingId)).map((line) => line.media_id),
      ).toEqual([id, null]);
    });

    it('keeps the photo status together with its log line', async () => {
      const id = await photo(await listing());
      await sql`REVOKE INSERT ON moderation_log FROM cornergood_app`.execute(
        db,
      );
      try {
        await post(`media/${id}/approve`, moderator).expect(500);
      } finally {
        await sql`GRANT INSERT ON moderation_log TO cornergood_app`.execute(db);
      }
      expect((await photoOf(id)).status).toBe('PENDING');
    });
  });
});
