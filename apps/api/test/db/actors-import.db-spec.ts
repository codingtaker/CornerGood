import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Kysely, sql } from 'kysely';
import { Pool } from 'pg';
import sharp from 'sharp';
import {
  ActorSeed,
  ActorsFileError,
  importActors,
  RECATALOGUE_NOTE,
  recatalogueActors,
  SURVEY_NOTE,
  VISIT_NOTE,
} from '../../src/admin/actors-import';
import { TERMS_VERSION } from '../../src/auth/account-input';
import { checkCredentials } from '../../src/auth/credentials';
import { hashPassword } from '../../src/auth/password-hasher';
import { createDatabasePool } from '../../src/database/database.module';
import { Database } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { ACTOR_CONSENT_NOTE } from '../../src/listings/ownership';
import { LocalDiskStorage } from '../../src/media/media-storage';
import { phraseChosen } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * Import of the field survey actors (ADR-090), on fictitious actors only.
 * The import runs as cornergood_app, as the API in production: the test
 * also proves its grants are enough.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

describeWithDatabase('import of the field survey actors (ADR-090)', () => {
  let pool: Pool; // owner: sets up and inspects
  let appPool: Pool; // the import, least privilege
  let db: Kysely<Database>;
  let appDb: Kysely<Database>;
  let adminId: string;
  let photosDir: string;
  let mediaDir: string;
  let storage: LocalDiskStorage;
  let inside: { lat: number; lng: number };

  const shop = (overrides: Partial<ActorSeed> = {}): ActorSeed => ({
    key: 'boutique-fictive',
    name: 'Boutique Fictive Test',
    entityType: 'BUSINESS',
    category: 'restauration',
    subcategory: 'maquis',
    services: ['restauration-plats-locaux', 'restauration-boissons'],
    description: 'Plats locaux. Autre numéro : +228 99 00 00 02.',
    accountPhone: '+22890990001',
    phone: '+22890990001',
    openingHours: { mon: [['07:30', '19:00']], sun: [] },
    addressHint: 'Derrière le marché fictif',
    lat: inside.lat,
    lng: inside.lng,
    photos: ['devanture.jpeg', 'interieur.png'],
    ...overrides,
  });
  const run = (
    actors: ActorSeed[],
    credentials: Record<string, string> = {
      'boutique-fictive': 'Abcd-Efgh-Jkmn',
    },
  ) =>
    importActors(appDb, { actors, photosDir, credentials, adminId, storage });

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
    appPool = createDatabasePool(appUrl.toString());
    appDb = createKysely(appPool);

    ({ id: adminId } = await db
      .insertInto('users')
      .values({
        full_name: 'Admin Import',
        phone: '+22890990099',
        password_hash: await hashPassword('mot de passe admin import'),
        role: 'ADMIN',
        ...phraseChosen('ADMIN'),
      })
      .returning('id')
      .executeTakeFirstOrThrow());

    const centre = await sql<{ lat: number; lng: number }>`
      SELECT ST_Y(ST_PointOnSurface(boundary::geometry)) AS lat,
             ST_X(ST_PointOnSurface(boundary::geometry)) AS lng
      FROM communes WHERE slug = 'golfe-1'`.execute(db);
    inside = centre.rows[0];

    photosDir = mkdtempSync(join(tmpdir(), 'cg-import-photos-'));
    mediaDir = mkdtempSync(join(tmpdir(), 'cg-import-media-'));
    storage = new LocalDiskStorage(mediaDir);
    const image = sharp({
      create: { width: 40, height: 30, channels: 3, background: '#c05a2b' },
    });
    writeFileSync(
      join(photosDir, 'devanture.jpeg'),
      await image.clone().jpeg().toBuffer(),
    );
    writeFileSync(
      join(photosDir, 'interieur.png'),
      await image.clone().png().toBuffer(),
    );
    writeFileSync(join(photosDir, 'pas-une-image.jpeg'), 'texte');
  });

  afterAll(async () => {
    await appDb.destroy();
    await pool.end();
    rmSync(photosDir, { recursive: true, force: true });
    rmSync(mediaDir, { recursive: true, force: true });
  });

  it('creates the account, the published listing verified by the visit, and its photos', async () => {
    const [outcome] = await run([shop()]);
    expect(outcome).toMatchObject({
      status: 'CREATED',
      photos: 2,
      error: null,
    });
    expect(outcome.slug).toMatch(/^boutique-fictive-test-/);

    // The account: the given password works, consent waits (ADR-089).
    const user = await checkCredentials(db, '+22890990001', 'Abcd-Efgh-Jkmn');
    expect(user).toMatchObject({
      role: 'PROFESSIONAL',
      fullName: 'Boutique Fictive Test',
      termsPending: true,
    });

    const listing = await db
      .selectFrom('establishments')
      .selectAll()
      .where('slug', '=', outcome.slug as string)
      .executeTakeFirstOrThrow();
    expect(listing).toMatchObject({
      owner_id: user?.id,
      created_by_id: adminId,
      entity_type: 'BUSINESS',
      publication_status: 'PUBLISHED',
      verification_status: 'VERIFIED',
      phone: '+22890990001',
      opening_hours: { mon: [['07:30', '19:00']], sun: [] },
    });
    expect(listing.published_at).toBeInstanceOf(Date);

    const location = await db
      .selectFrom('locations')
      .innerJoin('communes', 'communes.id', 'locations.commune_id')
      .select([
        'communes.slug',
        'locations.location_type',
        'locations.visibility',
        'locations.position_source',
        'locations.address_hint',
      ])
      .where('establishment_id', '=', listing.id)
      .executeTakeFirstOrThrow();
    expect(location).toEqual({
      slug: 'golfe-1',
      location_type: 'FIXED',
      visibility: 'PUBLIC',
      position_source: 'ADMIN',
      address_hint: 'Derrière le marché fictif',
    });

    const services = await db
      .selectFrom('establishment_services')
      .innerJoin('services', 'services.id', 'service_id')
      .select('services.slug')
      .where('establishment_id', '=', listing.id)
      .orderBy('services.slug')
      .execute();
    expect(services.map((s) => s.slug)).toEqual([
      'restauration-boissons',
      'restauration-plats-locaux',
    ]);

    const media = await db
      .selectFrom('media')
      .select([
        'storage_key',
        'status',
        'is_cover',
        'display_order',
        'mime_type',
      ])
      .where('establishment_id', '=', listing.id)
      .orderBy('display_order')
      .execute();
    expect(media).toMatchObject([
      {
        status: 'APPROVED',
        is_cover: true,
        display_order: 0,
        mime_type: 'image/webp',
      },
      {
        status: 'APPROVED',
        is_cover: false,
        display_order: 1,
        mime_type: 'image/webp',
      },
    ]);
    for (const { storage_key } of media) {
      const stored = await storage.get(storage_key);
      expect((await sharp(stored as Buffer).metadata()).format).toBe('webp');
    }

    const log = await db
      .selectFrom('moderation_log')
      .select([
        'action',
        'from_status',
        'to_status',
        'reason',
        'verification_method',
        'actor_id',
      ])
      .where('establishment_id', '=', listing.id)
      .orderBy('created_at')
      .execute();
    expect(log).toEqual([
      {
        action: 'EDIT',
        from_status: null,
        to_status: 'DRAFT',
        reason: SURVEY_NOTE,
        verification_method: null,
        actor_id: adminId,
      },
      {
        action: 'APPROVE',
        from_status: 'DRAFT',
        to_status: 'PUBLISHED',
        reason: null,
        verification_method: null,
        actor_id: adminId,
      },
      {
        action: 'VERIFY',
        from_status: 'PUBLISHED',
        to_status: 'PUBLISHED',
        reason: VISIT_NOTE,
        verification_method: 'VISIT',
        actor_id: adminId,
      },
    ]);
  });

  it('skips what an earlier run imported', async () => {
    const [outcome] = await run([shop()]);
    expect(outcome.status).toBe('ALREADY_IMPORTED');
    expect(outcome.slug).toMatch(/^boutique-fictive-test-/);
    const { total } = await db
      .selectFrom('establishments')
      .select((eb) => eb.fn.countAll<string>().as('total'))
      .where('name', '=', 'Boutique Fictive Test')
      .executeTakeFirstOrThrow();
    expect(Number(total)).toBe(1);
  });

  it('lists a community place without an account, managed by the team', async () => {
    const [outcome] = await run([
      shop({
        key: 'paroisse-fictive',
        name: 'Paroisse Fictive Test',
        entityType: 'COMMUNITY',
        category: 'lieu-de-culte',
        subcategory: 'eglise',
        services: ['culte-offices'],
        description: 'Église catholique, lieu communautaire.',
        accountPhone: null,
        phone: null,
        openingHours: undefined,
        managingBody: 'Archidiocèse fictif',
        photos: [],
      }),
    ]);
    expect(outcome).toMatchObject({ status: 'CREATED', photos: 0 });
    const listing = await db
      .selectFrom('establishments')
      .innerJoin('community_profiles', 'establishment_id', 'establishments.id')
      .select([
        'owner_id',
        'created_by_id',
        'managing_body',
        'establishments.id',
      ])
      .where('slug', '=', outcome.slug as string)
      .executeTakeFirstOrThrow();
    expect(listing).toMatchObject({
      owner_id: null,
      created_by_id: adminId,
      managing_body: 'Archidiocèse fictif',
    });
    const first = await db
      .selectFrom('moderation_log')
      .select('reason')
      .where('establishment_id', '=', listing.id)
      .where('action', '=', 'EDIT')
      .executeTakeFirstOrThrow();
    expect(first.reason).toBe(ACTOR_CONSENT_NOTE);
  });

  it('keeps a business without a number as a draft of the administrator', async () => {
    const [outcome] = await run([
      shop({
        key: 'bar-sans-numero',
        name: 'Bar Sans Numéro Test',
        accountPhone: null,
        phone: null,
        photos: ['devanture.jpeg'],
      }),
    ]);
    expect(outcome).toMatchObject({
      status: 'CREATED',
      published: false,
      photos: 1,
    });
    const listing = await db
      .selectFrom('establishments')
      .select([
        'id',
        'owner_id',
        'created_by_id',
        'publication_status',
        'verification_status',
        'published_at',
      ])
      .where('slug', '=', outcome.slug as string)
      .executeTakeFirstOrThrow();
    // A published business must have a number (submitted_listing_is_complete).
    expect(listing).toMatchObject({
      owner_id: null,
      created_by_id: adminId,
      publication_status: 'DRAFT',
      verification_status: 'UNVERIFIED',
      published_at: null,
    });
    const log = await db
      .selectFrom('moderation_log')
      .select(['action', 'reason'])
      .where('establishment_id', '=', listing.id)
      .execute();
    expect(log).toEqual([{ action: 'EDIT', reason: ACTOR_CONSENT_NOTE }]);
    const shown = await db
      .selectFrom('public_locations')
      .select('id')
      .where('establishment_id', '=', listing.id)
      .executeTakeFirst();
    expect(shown).toBeUndefined();
  });

  it('never hands a listing to a number that already has an account', async () => {
    const [outcome] = await run([
      shop({
        key: 'boutique-fictive',
        name: 'Autre Boutique Test',
        photos: [],
      }),
    ]);
    expect(outcome.status).toBe('PHONE_TAKEN');
    const found = await db
      .selectFrom('establishments')
      .select('id')
      .where('name', '=', 'Autre Boutique Test')
      .executeTakeFirst();
    expect(found).toBeUndefined();
  });

  it('writes nothing of an actor it cannot import', async () => {
    const before = await countRows();
    const outcomes = await run(
      [
        shop({
          key: 'a',
          name: 'Photo Illisible Test',
          accountPhone: '+22890990011',
          photos: ['pas-une-image.jpeg'],
        }),
        shop({
          key: 'b',
          name: 'Service Inconnu Test',
          accountPhone: '+22890990012',
          services: ['n-existe-pas'],
          photos: ['devanture.jpeg'],
        }),
        shop({
          key: 'c',
          name: 'Hors Commune Test',
          accountPhone: '+22890990013',
          lat: 0,
          lng: 0,
          photos: ['devanture.jpeg'],
        }),
        shop({
          key: 'd',
          name: 'Horaires Faux Test',
          accountPhone: '+22890990014',
          openingHours: { lundi: [] },
          photos: [],
        }),
      ],
      {
        a: 'Abcd-Efgh-Jkm1',
        b: 'Abcd-Efgh-Jkm2',
        c: 'Abcd-Efgh-Jkm3',
        d: 'Abcd-Efgh-Jkm4',
      },
    );
    expect(outcomes.map((o) => o.status)).toEqual([
      'FAILED',
      'FAILED',
      'FAILED',
      'FAILED',
    ]);
    expect(outcomes[0].error).toMatch(/pas-une-image\.jpeg/);
    expect(outcomes[1].error).toMatch(/n-existe-pas/);
    expect(outcomes[2].error).toMatch(/no commune/);
    expect(outcomes[3].error).toMatch(/openingHours/);
    expect(await countRows()).toEqual(before);
  });

  it('refuses to start while an account has no password', async () => {
    await expect(
      run(
        [shop({ key: 'sans-mot-de-passe', accountPhone: '+22890990021' })],
        {},
      ),
    ).rejects.toThrow(ActorsFileError);
  });

  describe('after the catalogue grew (ADR-063, ADR-065)', () => {
    const listingOf = async (name: string) => {
      const listing = await db
        .selectFrom('establishments as e')
        .innerJoin('categories as c', 'c.id', 'e.category_id')
        .select(['e.id', 'e.owner_id', 'e.publication_status', 'c.slug'])
        .where('e.name', '=', name)
        .executeTakeFirstOrThrow();
      const services = await db
        .selectFrom('establishment_services as es')
        .innerJoin('services as s', 's.id', 'es.service_id')
        .select('s.slug')
        .where('es.establishment_id', '=', listing.id)
        .orderBy('s.slug')
        .execute();
      return { ...listing, services: services.map((s) => s.slug) };
    };

    it('puts the new subcategory and services on a listing nobody has touched', async () => {
      const before = await listingOf('Boutique Fictive Test');
      const moved = shop({
        subcategory: 'fast-food',
        services: ['restauration-a-emporter'],
      });

      const [outcome] = await recatalogueActors(appDb, [moved], adminId);
      expect(outcome).toMatchObject({ status: 'UPDATED', error: null });
      const after = await listingOf('Boutique Fictive Test');
      expect(after).toMatchObject({
        slug: 'fast-food',
        services: ['restauration-a-emporter'],
        publication_status: before.publication_status,
        owner_id: before.owner_id,
      });
      const line = await db
        .selectFrom('moderation_log')
        .select(['action', 'actor_id', 'from_status', 'to_status'])
        .where('establishment_id', '=', after.id)
        .where('reason', '=', RECATALOGUE_NOTE)
        .executeTakeFirstOrThrow();
      expect(line).toEqual({
        action: 'EDIT',
        actor_id: adminId,
        from_status: 'PUBLISHED',
        to_status: 'PUBLISHED',
      });

      const [again] = await recatalogueActors(appDb, [moved], adminId);
      expect(again.status).toBe('UNCHANGED');
    });

    it('uses the entries added from the survey, on a place of the team', async () => {
      const bus = shop({
        key: 'bus-fictif',
        name: 'Compagnie de Bus Fictive Test',
        entityType: 'COMMUNITY',
        category: 'service-public',
        subcategory: null,
        services: [],
        accountPhone: null,
        phone: null,
        openingHours: undefined,
        photos: [],
      });
      expect((await run([bus], {}))[0].status).toBe('CREATED');

      const [outcome] = await recatalogueActors(
        appDb,
        [
          {
            ...bus,
            subcategory: 'transport-en-commun',
            services: ['public-transport'],
          },
        ],
        adminId,
      );
      expect(outcome.status).toBe('UPDATED');
      expect(await listingOf('Compagnie de Bus Fictive Test')).toMatchObject({
        slug: 'transport-en-commun',
        services: ['public-transport'],
      });
    });

    it('leaves a listing whose professional has accepted the conditions', async () => {
      const before = await listingOf('Boutique Fictive Test');
      await db
        .updateTable('users')
        .set({ terms_version: TERMS_VERSION, terms_accepted_at: sql`now()` })
        .where('id', '=', before.owner_id as string)
        .execute();

      const [outcome] = await recatalogueActors(
        appDb,
        [shop({ subcategory: 'restaurant', services: [] })],
        adminId,
      );
      expect(outcome.status).toBe('OWNER_ACTIVE');
      expect(await listingOf('Boutique Fictive Test')).toEqual(before);
    });

    it('reports an unknown listing, and changes nothing on a wrong service', async () => {
      const before = await listingOf('Compagnie de Bus Fictive Test');
      const outcomes = await recatalogueActors(
        appDb,
        [
          shop({ key: 'absente', name: "N'existe Pas Test" }),
          shop({
            key: 'bus-fictif',
            name: 'Compagnie de Bus Fictive Test',
            entityType: 'COMMUNITY',
            category: 'service-public',
            subcategory: 'transport-en-commun',
            services: ['public-transport', 'n-existe-pas'],
          }),
        ],
        adminId,
      );
      expect(outcomes.map((o) => o.status)).toEqual(['NOT_FOUND', 'FAILED']);
      expect(outcomes[1].error).toMatch(/n-existe-pas/);
      expect(await listingOf('Compagnie de Bus Fictive Test')).toEqual(before);
    });
  });

  async function countRows() {
    const count = async (table: 'users' | 'establishments' | 'media') =>
      Number(
        (
          await db
            .selectFrom(table)
            .select((eb) => eb.fn.countAll<string>().as('n'))
            .executeTakeFirstOrThrow()
        ).n,
      );
    return {
      users: await count('users'),
      establishments: await count('establishments'),
      media: await count('media'),
      files: readdirSync(mediaDir, { recursive: true }).filter((f) =>
        String(f).endsWith('.webp'),
      ).length,
    };
  }
});
