import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { TeamAlertsService } from '../../src/alerts/team-alerts.service';
import { SMS_INTERVAL_MS } from '../../src/alerts/team-alerts';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { hashPassword } from '../../src/auth/password-hasher';
import { TERMS_VERSION } from '../../src/auth/account-input';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import { Database, UserRole } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import { seedReferenceData } from '../../src/database/seeder';
import {
  MAIL_SENDER,
  MailMessage,
  MailSender,
} from '../../src/mail/mail.module';
import { SMS_SENDER, SmsSender } from '../../src/sms/sms.module';
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * The team's alerts (ADR-082), on the real application and the
 * least-privilege role, with the providers replaced by recorders: who is told
 * of what, by e-mail and by SMS, and the account's own address.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

interface Member {
  id: string;
  phone: string;
  cookie: string;
}

describeWithDatabase('team alerts', () => {
  const origin = process.env.WEB_ORIGIN as string;
  let pool: Pool;
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  let alerts: TeamAlertsService;
  let categoryId: string;
  let communeId: string;
  let point: { lat: number; lng: number };
  let admin: Member;
  let moderator: Member;
  let quietModerator: Member;
  let pro: Member;
  let ipCounter = 0;
  const http = () => request(app.getHttpServer());
  const nextIp = () => `198.51.100.${(ipCounter += 1)}`;

  const emails: MailMessage[] = [];
  const sms: { to: string; text: string }[] = [];
  const mailRecorder: MailSender = {
    send: (message) => {
      emails.push(message);
      return Promise.resolve();
    },
  };
  const smsRecorder: SmsSender = {
    send: (to, text) => {
      sms.push({ to, text });
      return Promise.resolve();
    },
  };

  async function member(
    role: UserRole,
    phone: string,
    email: string | null,
    active = true,
  ): Promise<Member> {
    const password = `mot de passe ${phone} alertes`;
    const { id } = await db
      .insertInto('users')
      .values({
        full_name: `Membre ${phone}`,
        phone: `+228${phone}`,
        email,
        password_hash: await hashPassword(password),
        role,
        ...phraseChosen(role),
        // A professional who signed up accepted the conditions (ADR-089).
        ...(role === 'PROFESSIONAL'
          ? { terms_accepted_at: new Date(), terms_version: TERMS_VERSION }
          : {}),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    let cookie = '';
    if (active && role !== 'PROFESSIONAL') {
      cookie = await teamCookie(db, phone);
    } else if (active) {
      const response = await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', nextIp())
        .set('Cookie', await deviceCookie(db, phone))
        .send({ phone, password })
        .expect(200);
      cookie = (response.headers['set-cookie'] as unknown as string[])[0].split(
        ';',
      )[0];
    } else {
      await db
        .updateTable('users')
        .set({ is_active: false })
        .where('id', '=', id)
        .execute();
    }
    return { id, phone: `+228${phone}`, cookie };
  }

  /** Waits for the alerts under way, then hands over what was sent. */
  async function sent() {
    await alerts.settled();
    const result = { emails: [...emails], sms: [...sms] };
    emails.length = 0;
    sms.length = 0;
    return result;
  }

  async function published(
    name: string,
  ): Promise<{ id: string; slug: string }> {
    const slug = `fiche-${randomUUID().slice(0, 8)}`;
    const { id } = await db
      .insertInto('establishments')
      .values({
        owner_id: pro.id,
        created_by_id: pro.id,
        category_id: categoryId,
        entity_type: 'BUSINESS',
        name,
        slug,
        description: 'Réparation.',
        phone: '+22890000001',
        publication_status: 'PUBLISHED',
        published_at: sql<Date>`now()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await db
      .insertInto('business_profiles')
      .values({ establishment_id: id })
      .execute();
    return { id, slug };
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
    categoryId = (
      await db
        .selectFrom('categories')
        .select('id')
        .where('slug', '=', 'reparation')
        .executeTakeFirstOrThrow()
    ).id;
    const commune = await sql<{ id: string; lat: number; lng: number }>`
      SELECT id, ST_Y(ST_PointOnSurface(boundary::geometry)) AS lat,
             ST_X(ST_PointOnSurface(boundary::geometry)) AS lng
      FROM communes WHERE slug = 'golfe-1'
    `.execute(db);
    communeId = commune.rows[0].id;
    point = { lat: commune.rows[0].lat, lng: commune.rows[0].lng };

    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(createDatabasePool(appUrl.toString()))
      .overrideProvider(SMS_SENDER)
      .useValue(smsRecorder)
      .overrideProvider(MAIL_SENDER)
      .useValue(mailRecorder)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    alerts = app.get(TeamAlertsService);

    admin = await member('ADMIN', '97700001', 'admin@example.org');
    moderator = await member('MODERATOR', '97700002', 'modo@example.org');
    quietModerator = await member('MODERATOR', '97700003', null);
    // A closed account is told nothing.
    await member('ADMIN', '97700004', 'ancien@example.org', false);
    pro = await member('PROFESSIONAL', '97700005', 'pro@example.org');
    await sent();
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('tells the administrator alone of a listing sent for validation', async () => {
    const created = await http()
      .post('/api/v1/pro/listings')
      .set('Cookie', pro.cookie)
      .send({
        entityType: 'BUSINESS',
        categoryId,
        name: 'Atelier <Afi>',
        description: 'Réparation de téléphones.',
        phone: '90 12 34 56',
        location: {
          type: 'FIXED',
          communeId,
          point,
          source: 'MANUAL_PIN',
        },
      })
      .expect(201);
    const id = (created.body as { listing: { id: string } }).listing.id;
    expect((await sent()).emails).toEqual([]); // A draft waits for nobody.

    await http()
      .post(`/api/v1/pro/listings/${id}/submit`)
      .set('Cookie', pro.cookie)
      .expect(200);

    const { emails: mails, sms: texts } = await sent();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe('admin@example.org');
    expect(mails[0].subject).toBe(
      'CornerGood · Nouvelle fiche à valider : Atelier <Afi>',
    );
    expect(mails[0].html).toContain('Atelier &lt;Afi&gt;');
    expect(mails[0].text).toContain(`${origin}/admin/fiches/${id}`);
    expect(texts).toEqual([
      {
        to: admin.phone,
        text: expect.stringContaining('1 élément attend') as string,
      },
    ]);
  });

  it('sends one SMS an hour at most, and the e-mail every time', async () => {
    const listing = await published('Garage Mensah');
    await http()
      .patch(`/api/v1/pro/listings/${listing.id}`)
      .set('Cookie', pro.cookie)
      .send({
        categoryId,
        name: 'Garage Mensah et fils',
        description: 'Mécanique.',
        phone: '90 12 34 56',
        whatsapp: '',
      })
      .expect(200);

    const { emails: mails, sms: texts } = await sent();
    expect(mails.map((mail) => mail.subject)).toEqual([
      'CornerGood · Modification à valider : Garage Mensah',
    ]);
    // The administrator had an SMS for the listing above, minutes ago.
    expect(texts).toEqual([]);

    // A second change to the same waiting revision tells nobody again.
    await http()
      .patch(`/api/v1/pro/listings/${listing.id}`)
      .set('Cookie', pro.cookie)
      .send({
        categoryId,
        name: 'Garage Mensah frères',
        description: 'Mécanique.',
        phone: '90 12 34 56',
        whatsapp: '',
      })
      .expect(200);
    expect((await sent()).emails).toEqual([]);

    // An hour later, the SMS counts all that waits for the administrator.
    await alerts.deliver(
      { kind: 'CHANGE_PROPOSED', listingId: listing.id, listingName: 'x' },
      Date.now() + SMS_INTERVAL_MS,
    );
    expect((await sent()).sms).toEqual([
      {
        to: admin.phone,
        text: expect.stringContaining('2 éléments attendent') as string,
      },
    ]);
  });

  it('tells the administrator of a request to delete a published listing', async () => {
    const listing = await published('Salon Akossiwa');
    await http()
      .post(`/api/v1/pro/listings/${listing.id}/deletion`)
      .set('Cookie', pro.cookie)
      .expect(200);

    expect((await sent()).emails.map((mail) => mail.subject)).toEqual([
      'CornerGood · Demande de suppression : Salon Akossiwa',
    ]);
  });

  it('tells the whole team of a report: e-mail if any, SMS to each', async () => {
    const listing = await published('Boutique Yawa');
    const response = await http()
      .post(`/api/v1/listings/${listing.slug}/reports`)
      .set('Origin', origin)
      .set('X-Forwarded-For', nextIp())
      .send({ reason: 'CLOSED', description: 'Fermée.' })
      .expect(201);
    const reportId = (response.body as { id: string }).id;

    const { emails: mails, sms: texts } = await sent();
    expect(mails.map((mail) => mail.to).sort()).toEqual([
      'admin@example.org',
      'modo@example.org',
    ]);
    expect(mails[0].text).toContain(`${origin}/admin/signalements/${reportId}`);
    // The administrator had one this hour; both moderators get one, the
    // one without an address too, counting the open reports only.
    expect(texts.map((text) => text.to).sort()).toEqual(
      [moderator.phone, quietModerator.phone].sort(),
    );
    expect(texts[0].text).toContain('1 élément attend');
  });

  it('a failing provider undoes nothing and blocks no one', async () => {
    const listing = await published('Couture Ablavi');
    const failing = jest
      .spyOn(mailRecorder, 'send')
      .mockRejectedValue(new Error('Resend refused the e-mail: HTTP 500'));
    try {
      await http()
        .post(`/api/v1/listings/${listing.slug}/reports`)
        .set('Origin', origin)
        .set('X-Forwarded-For', nextIp())
        .send({ reason: 'WRONG_INFO', description: 'Mauvais numéro.' })
        .expect(201);
      await sent();
      expect(
        await db
          .selectFrom('reports')
          .select('id')
          .where('establishment_id', '=', listing.id)
          .execute(),
      ).toHaveLength(1);
    } finally {
      failing.mockRestore();
    }
  });

  describe('handing over to the administrator (UC24)', () => {
    const escalate = (as: Member, id: string, body: object) =>
      http()
        .post(`/api/v1/admin/listings/${id}/escalate`)
        .set('Cookie', as.cookie)
        .set('Origin', origin)
        .send(body);
    async function pending(name: string): Promise<string> {
      const { id } = await published(name);
      await db
        .updateTable('establishments')
        .set({ publication_status: 'PENDING', published_at: null })
        .where('id', '=', id)
        .execute();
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
      return id;
    }
    const queued = async (id: string) => {
      const response = await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', admin.cookie)
        .expect(200);
      return (
        response.body as {
          listings: { id: string; escalation: object | null }[];
        }
      ).listings.find((listing) => listing.id === id);
    };

    it('lets a moderator hand a pending listing over, once, with a note', async () => {
      const id = await pending('Forge Komla');
      await sent();

      await escalate(admin, id, { note: 'x' }).expect(403);
      const empty = await escalate(moderator, id, { note: '  ' }).expect(422);
      expect(empty.body).toMatchObject({ fields: { note: 'Note requise.' } });

      const response = await escalate(moderator, id, {
        note: 'Les photos montrent un autre atelier.',
      }).expect(200);
      expect(
        (response.body as { listing: { status: string } }).listing.status,
      ).toBe('PENDING'); // Only the log changes.
      const log = await db
        .selectFrom('moderation_log')
        .select(['action', 'actor_id', 'reason', 'from_status', 'to_status'])
        .where('establishment_id', '=', id)
        .where('action', '=', 'ESCALATE')
        .execute();
      expect(log).toEqual([
        {
          action: 'ESCALATE',
          actor_id: moderator.id,
          reason: 'Les photos montrent un autre atelier.',
          from_status: 'PENDING',
          to_status: 'PENDING',
        },
      ]);

      const { emails: mails } = await sent();
      expect(mails.map((mail) => mail.to)).toEqual(['admin@example.org']);
      expect(mails[0].subject).toBe(
        "CornerGood · Transmise à l'administrateur : Forge Komla",
      );
      expect(mails[0].text).toContain('Note de Membre 97700002 :');
      expect(mails[0].text).toContain('Les photos montrent un autre atelier.');

      expect((await queued(id))?.escalation).toMatchObject({
        by: 'Membre 97700002',
        note: 'Les photos montrent un autre atelier.',
      });
      await escalate(quietModerator, id, { note: 'Encore.' }).expect(409);

      // Sent again by its professional: a new hand-over is possible.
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
      expect((await queued(id))?.escalation).toBeNull();
    });

    it('hands over the change of a published listing, nothing else', async () => {
      const listing = await published('Quincaillerie Edem');
      await escalate(moderator, listing.id, { note: 'À voir.' }).expect(409);

      await http()
        .patch(`/api/v1/pro/listings/${listing.id}`)
        .set('Cookie', pro.cookie)
        .send({
          categoryId,
          name: 'Quincaillerie Edem et fils',
          description: 'Outils.',
          phone: '90 12 34 56',
          whatsapp: '',
        })
        .expect(200);
      await escalate(moderator, listing.id, {
        note: 'Le nouveau nom ressemble à une autre fiche.',
      }).expect(200);
      const line = await db
        .selectFrom('moderation_log')
        .select(['revision_id', 'from_status'])
        .where('establishment_id', '=', listing.id)
        .where('action', '=', 'ESCALATE')
        .executeTakeFirstOrThrow();
      expect(line.revision_id).not.toBeNull();
      expect(line.from_status).toBe('PUBLISHED');
      await sent();
    });
  });

  describe("the account's own address", () => {
    const put = (as: Member, body: object) =>
      http()
        .put('/api/v1/auth/me/email')
        .set('Cookie', as.cookie)
        .set('Origin', origin)
        .send(body);

    it('reads, sets and removes it', async () => {
      const read = await http()
        .get('/api/v1/auth/me/email')
        .set('Cookie', quietModerator.cookie)
        .expect(200);
      expect(read.body).toEqual({ email: null });

      await put(quietModerator, { email: ' Ama@Example.org ' })
        .expect(200)
        .expect({ email: 'ama@example.org' });
      await alerts.deliver(
        { kind: 'REPORT_RECEIVED', reportId: 'r', listingName: 'x' },
        Date.now(),
      );
      expect((await sent()).emails.map((mail) => mail.to)).toContain(
        'ama@example.org',
      );

      await put(quietModerator, { email: '' })
        .expect(200)
        .expect({ email: null });
    });

    it("refuses a wrong address, another account's, and no session", async () => {
      const wrong = await put(moderator, { email: 'pas-une-adresse' }).expect(
        400,
      );
      expect(wrong.body).toMatchObject({
        fields: { email: 'Adresse e-mail invalide.' },
      });
      const taken = await put(moderator, { email: 'ADMIN@example.org' }).expect(
        409,
      );
      expect(taken.body).toMatchObject({ field: 'email' });
      await http()
        .put('/api/v1/auth/me/email')
        .set('Origin', origin)
        .send({ email: 'x@example.org' })
        .expect(401);
    });
  });
});
