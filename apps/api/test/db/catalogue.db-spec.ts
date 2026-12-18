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
import type { CatalogueCategory } from '../../src/catalogue/catalogue.service';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import { Database, UserRole } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * The catalogue screen (UC12, ADR-083), on the real application and the
 * least-privilege role: the team reads it, the administrator alone changes
 * it, nothing is deleted, and what listings use cannot be deactivated.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

describeWithDatabase('catalogue', () => {
  const origin = process.env.WEB_ORIGIN as string;
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let admin: string;
  let moderator: string;
  let proId: string;
  let ipCounter = 0;
  const http = () => request(app.getHttpServer());
  const nextIp = () => `198.51.100.${(ipCounter += 1)}`;

  async function member(role: UserRole, phone: string): Promise<string> {
    const password = `mot de passe ${phone} catalogue`;
    const { id } = await db
      .insertInto('users')
      .values({
        full_name: `Membre ${phone}`,
        phone: `+228${phone}`,
        password_hash: await hashPassword(password),
        role,
        ...phraseChosen(role),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (role === 'PROFESSIONAL') proId = id;
    if (role !== 'PROFESSIONAL') return teamCookie(db, phone);
    const response = await http()
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', nextIp())
      .set('Cookie', await deviceCookie(db, phone))
      .send({ phone, password })
      .expect(200);
    return (response.headers['set-cookie'] as unknown as string[])[0].split(
      ';',
    )[0];
  }

  const send = (
    method: 'post' | 'patch',
    path: string,
    body: object,
    cookie = admin,
  ) =>
    http()
      [method](`/api/v1/admin/catalogue${path}`)
      .set('Cookie', cookie)
      .set('Origin', origin)
      .send(body);
  const tree = (response: request.Response) =>
    (response.body as { categories: CatalogueCategory[] }).categories;
  const bySlug = (categories: CatalogueCategory[], slug: string) =>
    categories
      .flatMap((category) => [category, ...category.children])
      .find((category) => category.slug === slug) as CatalogueCategory;
  const publicCategories = async () =>
    (
      (await http().get('/api/v1/categories').expect(200)).body as {
        categories: { slug: string; name: string }[];
      }
    ).categories;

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

    admin = await member('ADMIN', '98800001');
    moderator = await member('MODERATOR', '98800002');
    await member('PROFESSIONAL', '98800003');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('shows the whole catalogue to the team, inactive entries included', async () => {
    const response = await http()
      .get('/api/v1/admin/catalogue')
      .set('Cookie', moderator)
      .expect(200);
    const reparation = bySlug(tree(response), 'reparation');
    expect(reparation).toMatchObject({
      parentId: null,
      applicableTo: 'BUSINESS',
      isActive: true,
      listings: 0,
    });
    expect(reparation.children.length).toBeGreaterThan(0);
    expect(reparation.services.length).toBeGreaterThan(0);
  });

  it('lets the administrator alone change it', async () => {
    await send(
      'post',
      '/categories',
      { name: 'Élevage', applicableTo: 'BUSINESS' },
      moderator,
    ).expect(403);
    const professional: string = await member('PROFESSIONAL', '98800004');
    await http()
      .get('/api/v1/admin/catalogue')
      .set('Cookie', professional)
      .expect(403);
  });

  it('adds a category, a subcategory and a service, with fixed addresses', async () => {
    const created = tree(
      await send('post', '/categories', {
        name: '  Élevage   et pêche ',
        applicableTo: 'BUSINESS',
      }).expect(201),
    );
    const elevage = bySlug(created, 'elevage-et-peche');
    expect(elevage).toMatchObject({ name: 'Élevage et pêche', isActive: true });
    // Last of the first level.
    expect(created.filter((c) => c.parentId === null).at(-1)?.id).toBe(
      elevage.id,
    );

    const withChild = tree(
      await send('post', '/categories', {
        name: 'Volaille',
        parentId: elevage.id,
      }).expect(201),
    );
    expect(bySlug(withChild, 'volaille')).toMatchObject({
      parentId: elevage.id,
      applicableTo: 'BUSINESS', // Its parent's.
    });
    // Two levels only.
    await send('post', '/categories', {
      name: 'Poulets',
      parentId: bySlug(withChild, 'volaille').id,
    }).expect(422);

    const withService = tree(
      await send('post', `/categories/${elevage.id}/services`, {
        name: 'Vente de poussins',
      }).expect(201),
    );
    expect(
      bySlug(withService, 'elevage-et-peche').services.map((s) => s.slug),
    ).toEqual(['vente-de-poussins']);
    await send(
      'post',
      `/categories/${bySlug(withService, 'volaille').id}/services`,
      { name: 'Plumage' },
    ).expect(422);

    // Public at once for new listings (the API keeps no cache of its own).
    expect((await publicCategories()).map((c) => c.slug)).toContain(
      'elevage-et-peche',
    );

    // A rename keeps the address; a twin name is refused, accents aside.
    const renamed = tree(
      await send('patch', `/categories/${elevage.id}`, {
        name: 'Élevage',
      }).expect(200),
    );
    expect(bySlug(renamed, 'elevage-et-peche').name).toBe('Élevage');
    const twin = await send('post', '/categories', {
      name: 'ELEVAGE',
      applicableTo: 'BUSINESS',
    }).expect(409);
    expect(twin.body).toMatchObject({ code: 'NAME_TAKEN' });
    // The same name elsewhere gets its own address.
    const other = tree(
      await send('post', '/categories', {
        name: 'Élevage et pêche',
        applicableTo: 'COMMUNITY',
      }).expect(201),
    );
    expect(bySlug(other, 'elevage-et-peche-2').applicableTo).toBe('COMMUNITY');

    await send('post', '/categories', { name: 'x' }).expect(422);
    await send('post', '/categories', { name: 'Pêche' }).expect(422);
  });

  it('moves a category among its siblings', async () => {
    const before = tree(
      await http()
        .get('/api/v1/admin/catalogue')
        .set('Cookie', admin)
        .expect(200),
    ).filter((c) => c.parentId === null);
    const second = before[1];
    const after = tree(
      await send('post', `/categories/${second.id}/move`, {
        direction: 'up',
      }).expect(200),
    ).filter((c) => c.parentId === null);
    expect(after[0].id).toBe(second.id);
    expect(after[1].id).toBe(before[0].id);
    // Already first: nothing moves.
    const again = tree(
      await send('post', `/categories/${second.id}/move`, {
        direction: 'up',
      }).expect(200),
    ).filter((c) => c.parentId === null);
    expect(again[0].id).toBe(second.id);
    await send('post', `/categories/${second.id}/move`, {
      direction: 'left',
    }).expect(422);
  });

  it('refuses to deactivate what a published, suspended or pending listing uses', async () => {
    const parent = await db
      .selectFrom('categories')
      .select('id')
      .where('slug', '=', 'reparation')
      .executeTakeFirstOrThrow();
    const child = await db
      .selectFrom('categories')
      .select('id')
      .where('parent_id', '=', parent.id)
      .orderBy('display_order')
      .executeTakeFirstOrThrow();
    const service = await db
      .selectFrom('services')
      .select('id')
      .where('category_id', '=', parent.id)
      .executeTakeFirstOrThrow();
    const { id: listingId } = await db
      .insertInto('establishments')
      .values({
        owner_id: proId,
        created_by_id: proId,
        category_id: child.id,
        entity_type: 'BUSINESS',
        name: 'Atelier du catalogue',
        description: 'Réparation.',
        slug: `fiche-${randomUUID().slice(0, 8)}`,
        phone: '+22890000001',
        publication_status: 'PUBLISHED',
        published_at: sql<Date>`now()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await db
      .insertInto('establishment_services')
      .values({ establishment_id: listingId, service_id: service.id })
      .execute();

    // The parent counts the listings of its subcategories.
    const refused = await send('patch', `/categories/${parent.id}`, {
      isActive: false,
    }).expect(409);
    expect(refused.body).toMatchObject({ code: 'IN_USE', count: 1 });
    await send('patch', `/categories/${child.id}`, { isActive: false }).expect(
      409,
    );
    await send('patch', `/services/${service.id}`, { isActive: false }).expect(
      409,
    );

    // Suspended, one click puts it back online: it still counts (ADR-097).
    await db
      .updateTable('establishments')
      .set({ publication_status: 'SUSPENDED' })
      .where('id', '=', listingId)
      .execute();
    const suspended = await send('patch', `/categories/${child.id}`, {
      isActive: false,
    }).expect(409);
    expect(suspended.body).toMatchObject({ code: 'IN_USE', count: 1 });

    // A draft does not count: deactivating is then allowed, and reversible.
    await db
      .updateTable('establishments')
      .set({ publication_status: 'DRAFT', published_at: null })
      .where('id', '=', listingId)
      .execute();
    const off = tree(
      await send('patch', `/services/${service.id}`, {
        isActive: false,
      }).expect(200),
    );
    expect(
      bySlug(off, 'reparation').services.find((s) => s.id === service.id)
        ?.isActive,
    ).toBe(false);
    const hidden = tree(
      await send('patch', `/categories/${parent.id}`, {
        isActive: false,
      }).expect(200),
    );
    expect(bySlug(hidden, 'reparation').isActive).toBe(false);
    expect((await publicCategories()).map((c) => c.slug)).not.toContain(
      'reparation',
    );

    await send('patch', `/categories/${parent.id}`, { isActive: true }).expect(
      200,
    );
    await send('patch', `/services/${service.id}`, { isActive: true }).expect(
      200,
    );
    expect((await publicCategories()).map((c) => c.slug)).toContain(
      'reparation',
    );
    await send('patch', `/services/${service.id}`, {}).expect(422);
  });

  it('keeps what the administrator changed when the seed runs again', async () => {
    const reparation = await db
      .selectFrom('categories')
      .select('id')
      .where('slug', '=', 'reparation')
      .executeTakeFirstOrThrow();
    await send('patch', `/categories/${reparation.id}`, {
      name: 'Réparations',
    }).expect(200);
    await seedReferenceData(db);
    const row = await db
      .selectFrom('categories')
      .select('name')
      .where('id', '=', reparation.id)
      .executeTakeFirstOrThrow();
    expect(row.name).toBe('Réparations');
  });
});
