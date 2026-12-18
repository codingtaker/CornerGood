import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import type { Announcement } from '../../src/announcements/announcements.service';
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
import { phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * The announcements under the bell (ADR-108) through HTTP, on a real
 * database run as cornergood_app: everyone reads them, only the
 * administrator writes or takes them back.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

describeWithDatabase('Announcements (ADR-108)', () => {
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let admin: string;
  let moderator: string;
  let professional: string;
  const origin = process.env.WEB_ORIGIN ?? 'http://localhost:3000';
  const http = () => request(app.getHttpServer());
  const send = (cookie: string, body: object) =>
    http()
      .post('/api/v1/admin/announcements')
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  const publicList = async () =>
    (
      (await http().get('/api/v1/announcements').expect(200)).body as {
        data: Announcement[];
      }
    ).data;

  async function user(role: UserRole, phone: string) {
    await db
      .insertInto('users')
      .values({
        full_name: `Compte ${phone}`,
        phone: `+228${phone}`,
        password_hash: await hashPassword('mot de passe annonces'),
        role,
        ...phraseChosen(role),
      })
      .execute();
    return teamCookie(db, phone);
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

    admin = await user('ADMIN', '97840001');
    moderator = await user('MODERATOR', '97840002');
    professional = await user('PROFESSIONAL', '97840003');
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('lets only the administrator write one', async () => {
    const body = { title: 'Mise à jour', body: 'Nouvelle version.' };
    await send(moderator, body).expect(403);
    await send(professional, body).expect(403);
    await http()
      .post('/api/v1/admin/announcements')
      .set('Origin', origin)
      .send(body)
      .expect(401);
    expect(await publicList()).toEqual([]);
  });

  it('shows them to everyone, newest first, and takes one back', async () => {
    const first = await send(admin, {
      title: 'Coupure ce soir',
      body: 'Maintenance de 22 h à 23 h.',
    }).expect(201);
    const second = await send(admin, {
      title: 'Nouveau : les carrousels',
      body: 'La page de la semaine défile.',
      linkUrl: 'https://cornergoodtg.com/cette-semaine',
    }).expect(201);

    const list = await publicList();
    expect(list.map((item) => [item.title, item.linkUrl])).toEqual([
      ['Nouveau : les carrousels', 'https://cornergoodtg.com/cette-semaine'],
      ['Coupure ce soir', null],
    ]);
    expect(Date.parse(list[0].publishedAt)).not.toBeNaN();

    const firstId = (first.body as { announcement: Announcement }).announcement
      .id;
    await http()
      .delete(`/api/v1/admin/announcements/${firstId}`)
      .set('Origin', origin)
      .set('Cookie', moderator)
      .expect(403);
    await http()
      .delete(`/api/v1/admin/announcements/${firstId}`)
      .set('Origin', origin)
      .set('Cookie', admin)
      .expect(204);
    await http()
      .delete(`/api/v1/admin/announcements/${firstId}`)
      .set('Origin', origin)
      .set('Cookie', admin)
      .expect(404);
    expect((await publicList()).map((item) => item.id)).toEqual([
      (second.body as { announcement: Announcement }).announcement.id,
    ]);
  });

  it('refuses a message without title, and a link that is not https', async () => {
    const answer = await send(admin, {
      title: ' ',
      body: 'Texte',
      linkUrl: 'http://exemple.tg',
    }).expect(400);
    expect((answer.body as { fields: Record<string, string> }).fields).toEqual({
      title: 'Un titre de 1 à 80 caractères.',
      linkUrl: 'Un lien complet, qui commence par https://.',
    });
  });
});
