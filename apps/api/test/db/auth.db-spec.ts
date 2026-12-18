import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Kysely, sql } from 'kysely';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { createFirstAdmin } from '../../src/admin/first-admin';
import { issueTeamCode } from '../../src/admin/team-code';
import { OtpService } from '../../src/auth/otp.service';
import { AppModule } from '../../src/app.module';
import { TERMS_VERSION } from '../../src/auth/account-input';
import { MaintenanceService } from '../../src/auth/maintenance.service';
import { hashPassword } from '../../src/auth/password-hasher';
import { hashToken } from '../../src/auth/session.service';
import { configureApp } from '../../src/app.setup';
import {
  createDatabasePool,
  DATABASE_POOL,
} from '../../src/database/database.module';
import { Database } from '../../src/database/database.types';
import { createKysely } from '../../src/database/kysely';
import { runMigrations } from '../../src/database/migrator';
import {
  SMS_SENDER,
  SmsSender,
  WHATSAPP_SENDER,
  type WhatsappSender,
} from '../../src/sms/sms.module';
import {
  MAIL_SENDER,
  type MailMessage,
  type MailSender,
} from '../../src/mail/mail.module';

/** Keeps the SMS in memory instead of sending them. */
class FakeSms implements SmsSender {
  readonly sent: { to: string; text: string }[] = [];
  send(to: string, text: string): Promise<void> {
    this.sent.push({ to, text });
    return Promise.resolve();
  }
  /** The code of the last SMS to `to`, waiting a little: it is sent in the background. */
  async codeFor(to: string): Promise<string> {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const last = [...this.sent].reverse().find((sms) => sms.to === to);
      // "482913", or "482 913" in a team message (ADR-101).
      const found = last && /\b(\d{3}) ?(\d{3})\b/.exec(last.text);
      const code = found && `${found[1]}${found[2]}`;
      if (code) return code;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`No SMS sent to ${to}`);
  }
}
const sms = new FakeSms();
/** WhatsApp codes kept here (ADR-121); `failing` makes the provider refuse. */
class FakeWhatsapp implements WhatsappSender {
  readonly whatsappEnabled = true;
  failing = false;
  readonly sent: { to: string; code: string }[] = [];
  sendCode(to: string, code: string): Promise<void> {
    if (this.failing) return Promise.reject(new Error('Koonexia refused'));
    this.sent.push({ to, code });
    return Promise.resolve();
  }
}
const whatsapp = new FakeWhatsapp();
/** E-mails kept here instead of sent (the team sign-in, ADR-101). */
const mails: MailMessage[] = [];
const mail: MailSender = {
  send: (message) => {
    mails.push(message);
    return Promise.resolve();
  },
};
import { deviceCookie, phraseChosen, teamCookie } from './staff-phrase';
import {
  assertDisposableConnectedDatabase,
  assertDisposableTestDatabaseUrl,
} from './test-database-guard';

/*
 * Sprint S2 acceptance, through HTTP on the real application and a real
 * database: a professional creates an account and signs in; /admin refuses
 * them. Same guard as schema.db-spec.ts: the public schema is wiped.
 */
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (process.env.CI && !testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required in CI');
}
if (testDatabaseUrl) {
  assertDisposableTestDatabaseUrl(testDatabaseUrl, process.env.DATABASE_URL);
}
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;

const COOKIE = 'cg_session';

function sessionCookie(response: request.Response): string {
  const header = response.headers['set-cookie'] as unknown as
    string[] | undefined;
  const cookie = header?.find((value) => value.startsWith(`${COOKIE}=`));
  if (!cookie) throw new Error('No session cookie in the response');
  return cookie.split(';')[0];
}

describeWithDatabase('accounts, sessions and roles (S2)', () => {
  let pool: Pool; // owner: sets up and inspects the database
  let appPool: Pool; // API
  let db: Kysely<Database>;
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  /** The cookie of the team's waiting step (ADR-101). */
  const stepCookie = (response: request.Response) => {
    const header = response.headers['set-cookie'] as unknown as
      string[] | undefined;
    const cookie = header?.find((value) => value.startsWith('cg_team_step='));
    if (!cookie) throw new Error('No step cookie in the response');
    return cookie.split(';')[0];
  };
  /** The whole team sign-in: three elements, a code by SMS, the code. */
  async function teamSignIn(
    account: { email: string; phone: string; password: string },
    ip: string,
  ): Promise<string> {
    const step = stepCookie(
      await http()
        .post('/api/v1/auth/team/login')
        .set('X-Forwarded-For', ip)
        .send(account)
        .expect(200),
    );
    sms.sent.length = 0;
    await http()
      .post('/api/v1/auth/team/code')
      .set('Cookie', step)
      .set('X-Forwarded-For', ip)
      .send({ channel: 'SMS' })
      .expect(202);
    const code = await sms.codeFor(
      `+228${account.phone.replace(/\D/g, '').slice(-8)}`,
    );
    return sessionCookie(
      await http()
        .post('/api/v1/auth/team/verify')
        .set('Cookie', step)
        .set('X-Forwarded-For', ip)
        .send({ code })
        .expect(200),
    );
  }

  const professional = {
    fullName: 'Kossi Mensah',
    phone: '90 12 34 56',
    password: 'mon mot de passe',
  };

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

    // The API runs as the least-privilege role, as in production: every test
    // below also proves that its grants are enough (migration 0003).
    const appUrl = new URL(testDatabaseUrl as string);
    appUrl.searchParams.set('options', '-c role=cornergood_app');
    appPool = createDatabasePool(appUrl.toString());

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DATABASE_POOL)
      .useValue(appPool)
      .overrideProvider(SMS_SENDER)
      .useValue(sms)
      .overrideProvider(WHATSAPP_SENDER)
      .useValue(whatsapp)
      .overrideProvider(MAIL_SENDER)
      .useValue(mail)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close(); // also ends appPool (DatabaseModule shutdown hook)
    await pool.end();
  });

  it('runs the API as cornergood_app', async () => {
    const { rows } = await appPool.query<{ role: string }>(
      'SELECT current_user AS role',
    );
    expect(rows[0].role).toBe('cornergood_app');
  });

  describe('the sprint scenario', () => {
    let cookie: string;

    it('lets a professional create an account, signed in at once', async () => {
      const response = await http()
        .post('/api/v1/auth/register')
        // A sign-up form cannot choose its role.
        .send({ acceptTerms: true, ...professional, role: 'ADMIN' })
        .expect(201);

      expect(response.body).toEqual({
        user: {
          id: expect.any(String) as string,
          role: 'PROFESSIONAL',
          fullName: 'Kossi Mensah',
          termsPending: false,
          phrasePending: false,
        },
      });
      const header = (response.headers['set-cookie'] as unknown as string[])[0];
      expect(header).toMatch(/HttpOnly/i);
      expect(header).toMatch(/SameSite=Lax/i);
      cookie = sessionCookie(response);

      const stored = await db
        .selectFrom('users')
        .select(['phone', 'role', 'terms_accepted_at', 'terms_version'])
        .executeTakeFirstOrThrow();
      // The proof of consent (ADR-031): when, and which conditions.
      expect(stored).toEqual({
        phone: '+22890123456',
        role: 'PROFESSIONAL',
        terms_accepted_at: expect.any(Date) as Date,
        terms_version: TERMS_VERSION,
      });
    });

    it('opens the professional space', async () => {
      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200)
        .expect((response) => {
          expect((response.body as { user: { role: string } }).user.role).toBe(
            'PROFESSIONAL',
          );
        });
      await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(200, { listings: [] });
    });

    it('refuses /admin to the professional', async () => {
      await http()
        .get('/api/v1/admin/overview')
        .set('Cookie', cookie)
        .expect(403, {
          message: "Vous n'avez pas accès à cet espace.",
        });
    });

    it('signs out: the old cookie no longer opens anything', async () => {
      await http()
        .post('/api/v1/auth/logout')
        .set('Cookie', cookie)
        .expect(204);
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(401);
      await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(401);
    });

    it('signs in again with the phone written another way', async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, professional.phone))
        .send({ phone: '+228 90.12.34.56', password: professional.password })
        .expect(200);
      cookie = sessionCookie(response);
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
      const { last_login_at } = await db
        .selectFrom('users')
        .select('last_login_at')
        .executeTakeFirstOrThrow();
      expect(last_login_at).not.toBeNull();
    });
  });

  describe('sign-in failures', () => {
    const failed = { message: 'Numéro ou mot de passe incorrect.' };

    it('gives one answer for a wrong password, an unknown number or bad input', async () => {
      await http()
        .post('/api/v1/auth/login')
        .send({ phone: professional.phone, password: 'pas le bon' })
        .expect(401)
        .expect((response) => expect(response.body).toMatchObject(failed));
      await http()
        .post('/api/v1/auth/login')
        .send({ phone: '91 00 00 00', password: professional.password })
        .expect(401)
        .expect((response) => expect(response.body).toMatchObject(failed));
      await http()
        .post('/api/v1/auth/login')
        .send({ phone: 'abc' })
        .expect(401)
        .expect((response) => expect(response.body).toMatchObject(failed));
    });

    it('answers in English to a visitor who chose it (ADR-070)', async () => {
      await http()
        .post('/api/v1/auth/login')
        .set('Cookie', 'cornergood-lang=en')
        .send({ phone: professional.phone, password: 'pas le bon' })
        .expect(401)
        .expect((response) =>
          expect(response.body).toMatchObject({
            message: 'Wrong number or password.',
          }),
        );
      await http()
        .post('/api/v1/auth/register')
        .set('Cookie', 'cornergood-lang=en')
        .send({ fullName: 'Ama', phone: 'abc', password: 'court' })
        .expect(400)
        .expect((response) =>
          expect(response.body).toMatchObject({
            message: 'Check the fields shown.',
            fields: {
              phone: 'Invalid number. Example: 90 12 34 56.',
              password: 'The password must have at least 8 characters.',
            },
          }),
        );
    });

    it('refuses a deactivated account and closes its open sessions', async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, professional.phone))
        .send(professional)
        .expect(200);
      const cookie = sessionCookie(response);
      await db.updateTable('users').set({ is_active: false }).execute();

      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(401);
      await http().post('/api/v1/auth/login').send(professional).expect(401);
      await db.updateTable('users').set({ is_active: true }).execute();
    });

    it('refuses an expired session', async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, professional.phone))
        .send(professional)
        .expect(200);
      await db
        .updateTable('sessions')
        .set({ expires_at: sql<Date>`created_at + interval '1 second'` })
        .execute();
      await new Promise((resolve) => setTimeout(resolve, 1100));
      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie(response))
        .expect(401);
    });
  });

  describe('sign-up checks', () => {
    it('refuses a number that already has an account', async () => {
      await http()
        .post('/api/v1/auth/register')
        .send({
          acceptTerms: true,
          ...professional,
          fullName: 'Autre Personne',
        })
        .expect(409)
        .expect((response) =>
          expect(response.body).toMatchObject({ field: 'phone' }),
        );
    });

    // Review of 2026-11-20, medium point: a refused sign-up costs no scrypt, so
    // repeating it cannot exhaust the server. A full hash takes well over 100 ms.
    it('refuses a taken number before hashing the password', async () => {
      const durations: number[] = [];
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const started = performance.now();
        await http()
          .post('/api/v1/auth/register')
          .send({
            acceptTerms: true,
            ...professional,
            fullName: 'Autre Personne',
          })
          .expect(409);
        durations.push(performance.now() - started);
      }
      expect(Math.min(...durations)).toBeLessThan(100);
    });

    it('creates no account without an explicit consent', async () => {
      for (const acceptTerms of [undefined, false, 'true', 'on']) {
        const response = await http()
          .post('/api/v1/auth/register')
          .set('X-Forwarded-For', '203.0.113.230')
          .send({
            fullName: 'Sans Accord',
            phone: '99 00 00 31',
            password: 'mon mot de passe',
            acceptTerms,
          })
          .expect(400);
        expect((response.body as { fields: object }).fields).toEqual({
          acceptTerms:
            "Acceptez les conditions d'utilisation et la politique de confidentialité pour créer un compte.",
        });
      }
      const created = await db
        .selectFrom('users')
        .select('id')
        .where('phone', '=', '+22899000031')
        .execute();
      expect(created).toEqual([]);
    });

    it('reports every invalid field at once', async () => {
      await http()
        .post('/api/v1/auth/register')
        .send({ fullName: 'K', phone: '123', email: 'x', password: 'court' })
        .expect(400)
        .expect((response) => {
          expect(
            Object.keys((response.body as { fields: object }).fields).sort(),
            // Consent is never implied by a missing field.
          ).toEqual(['acceptTerms', 'email', 'fullName', 'password', 'phone']);
        });
    });
  });

  // Code review of 2026-11-20, point 2. Requests come from the loopback, which
  // is a trusted proxy (TRUST_PROXY default), so X-Forwarded-For sets the
  // visitor's address, as the web app does.
  describe('sign-in limits', () => {
    const login = (from: string, phone: string, password: string) =>
      http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', from)
        .send({ phone, password });
    const expireBlock = (key: string) =>
      db
        .updateTable('auth_throttle')
        .set({ blocked_until: sql<Date>`now() - interval '1 second'` })
        .where('key', '=', key)
        .execute();
    const blockLeft = async (key: string) =>
      (
        await db
          .selectFrom('auth_throttle')
          .select(
            sql<number>`extract(epoch FROM blocked_until - now())::int`.as(
              'seconds',
            ),
          )
          .where('key', '=', key)
          .executeTakeFirstOrThrow()
      ).seconds;

    const victim = { phone: '91 11 11 11', password: 'le bon mot de passe' };
    const phoneKey = 'login:phone:+22891111111';

    beforeAll(async () => {
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.10')
        .send({ acceptTerms: true, ...victim, fullName: 'Ama Victime' })
        .expect(201);
    });

    it('blocks a number after 5 wrong passwords, even with the right one, from any address', async () => {
      for (let attempt = 1; attempt <= 5; attempt += 1) {
        await login('203.0.113.11', victim.phone, `faux-${attempt}`).expect(
          401,
        );
      }

      const started = performance.now();
      const blocked = await login(
        '203.0.113.11',
        victim.phone,
        victim.password,
      ).expect(429);
      // Refused before the password is hashed: a blocked client costs nothing.
      expect(performance.now() - started).toBeLessThan(100);
      expect(blocked.body).toEqual({
        message: 'Trop de tentatives. Réessayez dans 1 minute.',
        retryAfterSeconds: expect.any(Number) as number,
        // The form may offer a code by SMS instead of waiting.
        unlockBySms: true,
      });
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(50);

      await login('198.51.100.20', victim.phone, victim.password).expect(429);
    });

    it('doubles the block on each further failure', async () => {
      await expireBlock(phoneKey);
      await login('203.0.113.11', victim.phone, 'faux-6').expect(401);
      expect(await blockLeft(phoneKey)).toBeGreaterThan(110); // 2 minutes
    });

    it('lets the right password in once the block is over, and clears the count', async () => {
      await expireBlock(phoneKey);
      await login('203.0.113.11', victim.phone, victim.password)
        .set('Cookie', await deviceCookie(db, victim.phone))
        .expect(200);
      const left = await db
        .selectFrom('auth_throttle')
        .select('key')
        .where('key', '=', phoneKey)
        .execute();
      expect(left).toEqual([]);
    });

    it('blocks an address after 30 failures across numbers, and only that address', async () => {
      await db
        .insertInto('auth_throttle')
        .values({
          key: 'login:ip:198.51.100.7',
          failures: 29,
          window_started_at: sql<Date>`now()`,
        })
        .execute();
      await login('198.51.100.7', '92 00 00 01', 'x').expect(401); // 30th
      await login('198.51.100.7', '92 00 00 02', 'x').expect(429);
      await login('198.51.100.8', '92 00 00 03', 'x').expect(401);
    });

    it('limits sign-ups per address, failed ones included', async () => {
      await db
        .insertInto('auth_throttle')
        .values({
          key: 'register:ip:198.51.100.9',
          failures: 9,
          window_started_at: sql<Date>`now()`,
        })
        .execute();
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '198.51.100.9')
        .send({})
        .expect(400); // 10th attempt
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '198.51.100.9')
        .send({
          acceptTerms: true,
          fullName: 'Nouveau',
          phone: '93 00 00 01',
          password: 'x'.repeat(10),
        })
        .expect(429);
    });

    // Through a trusted proxy, the address that counts is the one the proxy
    // saw: the rightmost untrusted entry. One a visitor writes into the header
    // themself ("6.6.6.6") is ignored, so they cannot escape the limit.
    it('counts the address the proxy saw, not one the visitor made up', async () => {
      await login('6.6.6.6, 203.0.113.40', '96 00 00 01', 'x').expect(401);
      const keys = await db
        .selectFrom('auth_throttle')
        .select('key')
        .where('key', 'like', 'login:ip:%')
        .where('key', 'in', ['login:ip:6.6.6.6', 'login:ip:203.0.113.40'])
        .execute();
      expect(keys).toEqual([{ key: 'login:ip:203.0.113.40' }]);
    });

    it('starts counting again once the window is over', async () => {
      await db
        .insertInto('auth_throttle')
        .values({
          key: 'login:phone:+22894000000',
          failures: 4,
          window_started_at: sql<Date>`now() - interval '25 hours'`,
        })
        .execute();
      await login('203.0.113.30', '94 00 00 00', 'x').expect(401);
      const { failures } = await db
        .selectFrom('auth_throttle')
        .select('failures')
        .where('key', '=', 'login:phone:+22894000000')
        .executeTakeFirstOrThrow();
      expect(failures).toBe(1);
    });
  });

  // Codes by SMS (decided on 2026-11-20): they lift a sign-in block and reset
  // a forgotten password.
  describe('codes by SMS', () => {
    const owner = { phone: '97 00 00 01', password: 'mot de passe initial' };
    const e164 = '+22897000001';
    const from = (ip: string) => ({ 'X-Forwarded-For': ip });
    const requestCode = (
      phone: string,
      purpose: string,
      ip = '203.0.113.60',
    ) => {
      // The SMS leaves in the background: forget the older ones, so codeFor()
      // waits for this one instead of returning a previous code.
      sms.sent.length = 0;
      return http()
        .post('/api/v1/auth/otp')
        .set(from(ip))
        .send({ phone, purpose });
    };
    /** Lets the next request for a code through at once. */
    const forgetOtpLimits = () =>
      db.deleteFrom('auth_throttle').where('key', 'like', 'otp:%').execute();
    const otherThan = (code: string) =>
      code === '000000' ? '111111' : '000000';

    beforeAll(async () => {
      await http()
        .post('/api/v1/auth/register')
        .set(from('203.0.113.61'))
        .send({ acceptTerms: true, ...owner, fullName: 'Kodjo Proprio' })
        .expect(201);
    });
    beforeEach(forgetOtpLimits);

    it('answers the same with or without an account, and only texts the account', async () => {
      const withAccount = await requestCode(
        owner.phone,
        'PASSWORD_RESET',
      ).expect(202);
      const code = await sms.codeFor(e164);
      expect(code).toMatch(/^\d{6}$/);
      expect(sms.sent.at(-1)?.text).toContain(
        'votre code pour changer votre mot de passe est',
      );

      const without = await requestCode(
        '97 00 00 09',
        'PASSWORD_RESET',
        '203.0.113.62',
      ).expect(202);
      expect(without.body).toEqual(withAccount.body);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(sms.sent.some((message) => message.to === '+22897000009')).toBe(
        false,
      );
    });

    it('only texts Togolese numbers', async () => {
      await requestCode('+33 6 12 34 56 78', 'PASSWORD_RESET').expect(400);
    });

    it('makes a number wait before a new code', async () => {
      await requestCode(owner.phone, 'LOGIN_UNLOCK').expect(202);
      await requestCode(owner.phone, 'LOGIN_UNLOCK', '198.51.100.61').expect(
        429,
      );
    });

    it('lets the owner of a blocked number in with the code, not without', async () => {
      await db
        .insertInto('auth_throttle')
        .values({
          key: `login:phone:${e164}`,
          failures: 5,
          window_started_at: sql<Date>`now()`,
          blocked_until: sql<Date>`now() + interval '1 hour'`,
        })
        .onConflict((oc) =>
          oc.column('key').doUpdateSet({
            blocked_until: sql<Date>`now() + interval '1 hour'`,
          }),
        )
        .execute();
      const login = (extra: object = {}) =>
        http()
          .post('/api/v1/auth/login')
          .set(from('203.0.113.63'))
          .send({ ...owner, ...extra });

      const blocked = await login().expect(429);
      expect(blocked.body).toMatchObject({ unlockBySms: true });

      await requestCode(owner.phone, 'LOGIN_UNLOCK').expect(202);
      const code = await sms.codeFor(e164);
      await login({ code: otherThan(code) }).expect(400, {
        message: 'Code incorrect ou expiré.',
        field: 'code',
      });
      await login({ code }).expect(200);

      // The block is gone, and the code cannot be used twice.
      const rows = await db
        .selectFrom('auth_throttle')
        .select('key')
        .where('key', '=', `login:phone:${e164}`)
        .execute();
      expect(rows).toEqual([]);
      const reused = await db
        .selectFrom('otp_codes')
        .select('consumed_at')
        .where('purpose', '=', 'LOGIN_UNLOCK')
        .orderBy('created_at', 'desc')
        .executeTakeFirstOrThrow();
      expect(reused.consumed_at).not.toBeNull();
    });

    it('resets a forgotten password and signs out every other session', async () => {
      const before = await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, owner.phone))
        .set(from('203.0.113.64'))
        .send(owner)
        .expect(200);
      const oldCookie = sessionCookie(before);

      await requestCode(owner.phone, 'PASSWORD_RESET').expect(202);
      const code = await sms.codeFor(e164);
      const reset = await http()
        .post('/api/v1/auth/password-reset')
        .set(from('203.0.113.64'))
        .send({ phone: owner.phone, code, password: 'nouveau mot de passe' })
        .expect(200);

      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', sessionCookie(reset))
        .expect(200);
      await http().get('/api/v1/auth/me').set('Cookie', oldCookie).expect(401);
      await http()
        .post('/api/v1/auth/login')
        .set(from('203.0.113.64'))
        .send(owner)
        .expect(401);
      await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, owner.phone))
        .set(from('203.0.113.64'))
        .send({ phone: owner.phone, password: 'nouveau mot de passe' })
        .expect(200);
      owner.password = 'nouveau mot de passe';
    });

    it('stops a code after 5 wrong tries, even before it expires', async () => {
      await requestCode(owner.phone, 'PASSWORD_RESET').expect(202);
      const code = await sms.codeFor(e164);
      const reset = (tried: string) =>
        http()
          .post('/api/v1/auth/password-reset')
          .set(from('203.0.113.65'))
          .send({
            phone: owner.phone,
            code: tried,
            password: 'encore un autre',
          });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await reset(otherThan(code)).expect(400);
      }
      await reset(code).expect(400);
    });

    it('refuses an expired code', async () => {
      await requestCode(owner.phone, 'PASSWORD_RESET').expect(202);
      const code = await sms.codeFor(e164);
      await sql`
        UPDATE otp_codes SET created_at = now() - interval '20 minutes',
          expires_at = now() - interval '10 minutes'
        WHERE consumed_at IS NULL
      `.execute(db);
      await http()
        .post('/api/v1/auth/password-reset')
        .set(from('203.0.113.66'))
        .send({ phone: owner.phone, code, password: 'encore un autre' })
        .expect(400);
    });

    it('stores only a keyed hash of the code', async () => {
      await requestCode(owner.phone, 'PASSWORD_RESET').expect(202);
      const code = await sms.codeFor(e164);
      const row = await db
        .selectFrom('otp_codes')
        .select('code_hash')
        .where('consumed_at', 'is', null)
        .executeTakeFirstOrThrow();
      expect(row.code_hash.length).toBe(32);
      expect(row.code_hash.toString('latin1')).not.toContain(code);
    });
  });

  // Code review of 2026-11-20, medium point: session housekeeping.
  // ADR-121: on a new device, the number and password are not enough.
  describe('sign-in code of a professional on a new device', () => {
    const pro = { phone: '97 61 00 01', password: 'deux facteurs pro' };
    const e164 = '+22897610001';
    const ip = { 'X-Forwarded-For': '203.0.113.90' };
    const cookiesOf = (response: request.Response) =>
      (
        (response.headers['set-cookie'] as unknown as string[] | undefined) ??
        []
      ).map((value) => value.split(';')[0]);
    const named = (response: request.Response, name: string) =>
      cookiesOf(response).find((value) => value.startsWith(`${name}=`));
    /** Number and password on a device without cookie: the step cookie. */
    const start = async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .set(ip)
        .send(pro)
        .expect(200);
      return {
        body: response.body as unknown,
        step: named(response, 'cg_pro_step')!,
      };
    };
    const ask = (step: string, channel: string) =>
      http()
        .post('/api/v1/auth/login/code')
        .set(ip)
        .set('Cookie', step)
        .send({ channel });
    const verify = (step: string, code: string) =>
      http()
        .post('/api/v1/auth/login/verify')
        .set(ip)
        .set('Cookie', step)
        .send({ code });
    const clearCodeWait = () =>
      db
        .deleteFrom('auth_throttle')
        .where((eb) =>
          eb.or([eb('key', 'like', 'pro-code:%'), eb('key', 'like', 'otp:%')]),
        )
        .execute();
    const otherThan = (code: string) =>
      code === '000000' ? '111111' : '000000';

    beforeAll(async () => {
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.91')
        .send({ acceptTerms: true, ...pro, fullName: 'Ablavi Deux Facteurs' })
        .expect(201);
    });
    beforeEach(async () => {
      whatsapp.failing = false;
      whatsapp.sent.length = 0;
      sms.sent.length = 0;
      await clearCodeWait();
    });

    it('asks for a code, offering WhatsApp and SMS, and opens no session', async () => {
      const response = await http()
        .post('/api/v1/auth/login')
        .set(ip)
        .send(pro)
        .expect(200);
      expect(response.body).toEqual({
        codeRequired: true,
        channels: { WHATSAPP: '+228 97 •• •• 01', SMS: '+228 97 •• •• 01' },
      });
      expect(named(response, COOKIE)).toBeUndefined();
      expect(named(response, 'cg_pro_step')).toBeDefined();
    });

    it('sends the code by WhatsApp; the right code opens the session and the device is known', async () => {
      const { step } = await start();
      await ask(step, 'WHATSAPP').expect(200, {
        message:
          'Un code vient d’être envoyé sur WhatsApp au +228 97 •• •• 01.',
      });
      const sent = whatsapp.sent.at(-1)!;
      expect(sent.to).toBe(e164);

      await verify(step, otherThan(sent.code)).expect(400, {
        message: 'Code incorrect ou expiré.',
        field: 'code',
      });
      const opened = await verify(step, sent.code).expect(200);
      expect(opened.body).toMatchObject({ user: { role: 'PROFESSIONAL' } });
      const session = named(opened, COOKIE)!;
      await http().get('/api/v1/auth/me').set('Cookie', session).expect(200);

      // The same device signs in again without a code.
      const device = named(opened, 'cg_device')!;
      const again = await http()
        .post('/api/v1/auth/login')
        .set(ip)
        .set('Cookie', device)
        .send(pro)
        .expect(200);
      expect(again.body).toMatchObject({ user: { role: 'PROFESSIONAL' } });
      expect(named(again, COOKIE)).toBeDefined();
      // The step is closed: the code cannot open a second session.
      await verify(step, sent.code).expect(401);
    });

    it('sends the code by SMS', async () => {
      const { step } = await start();
      await ask(step, 'SMS').expect(200, {
        message: 'Un code vient d’être envoyé par SMS au +228 97 •• •• 01.',
      });
      await verify(step, await sms.codeFor(e164)).expect(200);
    });

    it('says when WhatsApp failed, so the SMS can be tried at once', async () => {
      const { step } = await start();
      whatsapp.failing = true;
      await ask(step, 'WHATSAPP')
        .expect(502)
        .expect((response) =>
          expect(response.body).toMatchObject({ code: 'CODE_NOT_SENT' }),
        );
      await ask(step, 'SMS').expect(200);
      await verify(step, await sms.codeFor(e164)).expect(200);
    });

    it('makes the account wait before a second code', async () => {
      const { step } = await start();
      await ask(step, 'SMS').expect(200);
      await ask(step, 'SMS').expect(429);
    });

    it('refuses the code routes without a step, and a device of another account', async () => {
      await ask('cg_pro_step=inconnu', 'SMS')
        .expect(401)
        .expect((response) =>
          expect(response.body).toMatchObject({ code: 'PRO_STEP_EXPIRED' }),
        );
      await verify('cg_pro_step=inconnu', '123456').expect(401);
      const stranger = await deviceCookie(db, professional.phone);
      const response = await http()
        .post('/api/v1/auth/login')
        .set(ip)
        .set('Cookie', stranger)
        .send(pro)
        .expect(200);
      expect(response.body).toMatchObject({ codeRequired: true });
    });

    it('forgets the known devices after a new password', async () => {
      const device = await deviceCookie(db, pro.phone);
      const { id } = await db
        .selectFrom('users')
        .select('id')
        .where('phone', '=', e164)
        .executeTakeFirstOrThrow();
      expect(
        await db
          .selectFrom('trusted_devices')
          .select('id')
          .where('user_id', '=', id)
          .execute(),
      ).not.toEqual([]);
      await http()
        .post('/api/v1/auth/otp')
        .set(ip)
        .send({ phone: pro.phone, purpose: 'PASSWORD_RESET' })
        .expect(202);
      await http()
        .post('/api/v1/auth/password-reset')
        .set(ip)
        .send({
          phone: pro.phone,
          code: await sms.codeFor(e164),
          password: pro.password,
        })
        .expect(200);
      const response = await http()
        .post('/api/v1/auth/login')
        .set(ip)
        .set('Cookie', device)
        .send(pro)
        .expect(200);
      expect(response.body).toMatchObject({ codeRequired: true });
    });
  });

  describe('session housekeeping', () => {
    const member = { phone: '97 50 00 01', password: 'sessions bien rangées' };
    let memberId: string;
    const sessionCount = async () =>
      Number(
        (
          await db
            .selectFrom('sessions')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('user_id', '=', memberId)
            .executeTakeFirstOrThrow()
        ).total,
      );
    const signIn = async (cookie?: string) => {
      const device = await deviceCookie(db, member.phone);
      return http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.80')
        .set('Cookie', cookie ? `${cookie}; ${device}` : device)
        .send(member)
        .expect(200);
    };

    beforeAll(async () => {
      const response = await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.81')
        .send({ acceptTerms: true, ...member, fullName: 'Sena Sessions' })
        .expect(201);
      memberId = (response.body as { user: { id: string } }).user.id;
    });

    it('closes the session the browser held when it signs in again', async () => {
      const first = sessionCookie(await signIn());
      const second = sessionCookie(await signIn(first));
      await http().get('/api/v1/auth/me').set('Cookie', first).expect(401);
      await http().get('/api/v1/auth/me').set('Cookie', second).expect(200);
    });

    it('keeps at most 10 sessions per account, closing the oldest', async () => {
      await db.deleteFrom('sessions').where('user_id', '=', memberId).execute();
      const oldest = Buffer.alloc(32, 1);
      for (let index = 1; index <= 11; index += 1) {
        await db
          .insertInto('sessions')
          .values({
            token_hash: Buffer.alloc(32, index),
            user_id: memberId,
            created_at: sql<Date>`now() - ${`${12 - index} hours`}::interval`,
            expires_at: sql<Date>`now() + interval '1 day'`,
          })
          .execute();
      }

      const newest = sessionCookie(await signIn());
      expect(await sessionCount()).toBe(10);
      await http().get('/api/v1/auth/me').set('Cookie', newest).expect(200);
      const kept = await db
        .selectFrom('sessions')
        .select('token_hash')
        .where('token_hash', '=', oldest)
        .execute();
      expect(kept).toEqual([]);
    });

    it('purges expired sessions, stale counters and old codes every hour, without a sign-in', async () => {
      await db
        .insertInto('sessions')
        .values({
          token_hash: Buffer.alloc(32, 99),
          user_id: memberId,
          created_at: sql<Date>`now() - interval '40 days'`,
          expires_at: sql<Date>`now() - interval '10 days'`,
        })
        .execute();
      await sql`
        INSERT INTO auth_throttle (key, failures, window_started_at, updated_at)
        VALUES ('login:ip:192.0.2.99', 3, now() - interval '3 days', now() - interval '3 days')
      `.execute(db);
      await sql`
        INSERT INTO otp_codes (user_id, purpose, code_hash, created_at, expires_at, consumed_at)
        VALUES (${memberId}, 'PASSWORD_RESET', ${Buffer.alloc(32, 7)},
          now() - interval '3 days', now() - interval '3 days' + interval '10 minutes', now())
      `.execute(db);
      const liveBefore = await sessionCount();

      await app.get(MaintenanceService).run();

      const left = await sql<{
        sessions: number;
        counters: number;
        codes: number;
      }>`
        SELECT
          (SELECT count(*) FROM sessions WHERE expires_at <= now())::int AS sessions,
          (SELECT count(*) FROM auth_throttle WHERE key = 'login:ip:192.0.2.99')::int AS counters,
          (SELECT count(*) FROM otp_codes WHERE expires_at < now() - interval '1 day')::int AS codes
      `.execute(db);
      expect(left.rows[0]).toEqual({ sessions: 0, counters: 0, codes: 0 });
      // Live sessions are kept.
      expect(await sessionCount()).toBe(liveBefore - 1);
    });
  });

  describe('back-office sessions last 12 hours (ADR-040)', () => {
    const moderator = {
      email: 'douze@example.org',
      phone: '97 40 00 01',
      password: 'équipe douze heures',
    };
    const owner = { phone: '97 40 00 02', password: 'trente jours de pro' };
    const ids: Record<string, string> = {};
    const HOUR = 3_600_000;

    const signIn = async (account: { phone: string; password: string }) =>
      sessionCookie(
        await http()
          .post('/api/v1/auth/login')
          .set('Cookie', await deviceCookie(db, account.phone))
          .set('X-Forwarded-For', '203.0.113.140')
          .send(account)
          .expect(200),
      );
    const expiry = async (cookie: string) => {
      const token = decodeURIComponent(cookie.split('=')[1]);
      const row = await db
        .selectFrom('sessions')
        .select('expires_at')
        .where('token_hash', '=', hashToken(token))
        .executeTakeFirstOrThrow();
      return row.expires_at.getTime() - Date.now();
    };
    /** A session opened 13 hours ago, still unexpired by its own date. */
    const oldSession = async (userId: string, token: string) => {
      await db
        .insertInto('sessions')
        .values({
          token_hash: hashToken(token),
          user_id: userId,
          created_at: sql<Date>`now() - interval '13 hours'`,
          expires_at: sql<Date>`now() + interval '29 days'`,
          team_verified: true,
        })
        .execute();
      return `${COOKIE}=${token}`;
    };

    beforeAll(async () => {
      for (const [key, account, role] of [
        ['moderator', moderator, 'MODERATOR'],
        ['owner', owner, 'PROFESSIONAL'],
      ] as const) {
        const { id } = await db
          .insertInto('users')
          .values({
            full_name: `Sessions ${key}`,
            phone: `+228${account.phone.replace(/ /g, '')}`,
            password_hash: await hashPassword(account.password),
            role,
            email: 'email' in account ? account.email : null,
            terms_version: TERMS_VERSION,
            terms_accepted_at: sql<Date>`now()`,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        ids[key] = id;
      }
    });

    it('opens a 12-hour session for the team and a 30-day one for a professional', async () => {
      const team = await expiry(await teamSignIn(moderator, '203.0.113.141'));
      expect(team).toBeGreaterThan(11.9 * HOUR);
      expect(team).toBeLessThanOrEqual(12 * HOUR);

      const pro = await expiry(await signIn(owner));
      expect(pro).toBeGreaterThan(29.9 * 24 * HOUR);
    });

    it('refuses a team session older than 12 hours, as after a promotion', async () => {
      const cookie = await oldSession(ids.moderator, 'ancienne-session-equipe');
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(401);
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', cookie)
        .expect(401);
    });

    it("keeps a professional's session past 12 hours", async () => {
      const cookie = await oldSession(ids.owner, 'ancienne-session-pro');
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    });
  });

  // Code review of 2026-11-20, personal data: deleting one's own account.
  describe('account deletion', () => {
    const leaver = {
      phone: '97 60 00 01',
      password: 'je pars proprement',
      email: 'leaver@example.org',
    };
    let leaverId: string;
    let cookie: string;
    let listingId: string;

    beforeAll(async () => {
      const response = await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.90')
        .send({ acceptTerms: true, ...leaver, fullName: 'Edem Départ' })
        .expect(201);
      leaverId = (response.body as { user: { id: string } }).user.id;
      cookie = sessionCookie(response);

      const category = await db
        .insertInto('categories')
        .values({ name: 'Couture', slug: 'couture-deletion-test' })
        .returning('id')
        .executeTakeFirstOrThrow();
      listingId = (
        await db
          .insertInto('establishments')
          .values({
            owner_id: leaverId,
            created_by_id: leaverId,
            category_id: category.id,
            entity_type: 'BUSINESS',
            name: 'Atelier Edem',
            slug: 'atelier-edem-deletion-test',
            description: 'Couture et retouches.',
            phone: '+22897600001',
            publication_status: 'PUBLISHED',
            published_at: sql<Date>`now()`,
          })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    });

    const deleteMe = (password: string, as = cookie) =>
      http().delete('/api/v1/auth/me').set('Cookie', as).send({ password });

    it('needs the password, and keeps everything when it is wrong', async () => {
      await deleteMe('pas le bon').expect(401, {
        message: 'Mot de passe incorrect.',
        field: 'password',
      });
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    });

    it('needs a session', async () => {
      await http()
        .delete('/api/v1/auth/me')
        .send({ password: leaver.password })
        .expect(401);
    });

    it('erases the personal data and keeps an anonymous row', async () => {
      await deleteMe(leaver.password).expect(204);

      const row = await db
        .selectFrom('users')
        .select([
          'full_name',
          'phone',
          'email',
          'is_active',
          'deleted_at',
          'password_hash',
        ])
        .where('id', '=', leaverId)
        .executeTakeFirstOrThrow();
      expect(row).toMatchObject({
        full_name: 'Compte supprimé',
        phone: null,
        email: null,
        is_active: false,
      });
      expect(row.deleted_at).not.toBeNull();
      expect(row.password_hash).toBe('!deleted');

      const traces = await sql<{ sessions: number; counters: number }>`
        SELECT
          (SELECT count(*) FROM sessions WHERE user_id = ${leaverId})::int AS sessions,
          (SELECT count(*) FROM auth_throttle WHERE key LIKE '%+22897600001%')::int AS counters
      `.execute(db);
      expect(traces.rows[0]).toEqual({ sessions: 0, counters: 0 });
    });

    it('archives the listings, with a line in the moderation log', async () => {
      const listing = await db
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', listingId)
        .executeTakeFirstOrThrow();
      expect(listing.publication_status).toBe('ARCHIVED');

      const log = await db
        .selectFrom('moderation_log')
        .select(['actor_id', 'action', 'from_status', 'to_status', 'reason'])
        .where('establishment_id', '=', listingId)
        .execute();
      expect(log).toEqual([
        {
          actor_id: leaverId,
          action: 'ARCHIVE',
          from_status: 'PUBLISHED',
          to_status: 'ARCHIVED',
          reason: 'Compte supprimé par son titulaire',
        },
      ]);
    });

    it('opens nothing any more, and frees the number for a new account', async () => {
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(401);
      await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', '203.0.113.91')
        .send(leaver)
        .expect(401);
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', '203.0.113.92')
        .send({ acceptTerms: true, ...leaver, fullName: 'Nouvelle Personne' })
        .expect(201);
    });

    it('lets the database refuse a "deleted" account that keeps personal data', async () => {
      await expect(
        sql`UPDATE users SET deleted_at = now(), is_active = false
            WHERE phone = '+22897600001'`.execute(db),
      ).rejects.toThrow(/deleted_account_is_anonymous/);
    });

    it('refuses to delete the only active administrator', async () => {
      const admin = await db
        .insertInto('users')
        .values({
          full_name: 'Seul Admin',
          phone: '+22897600099',
          password_hash: await hashPassword('mot de passe admin'),
          role: 'ADMIN',
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await deleteMe(
        'mot de passe admin',
        await teamCookie(db, '97600099'),
      ).expect(409);
      const still = await db
        .selectFrom('users')
        .select('deleted_at')
        .where('id', '=', admin.id)
        .executeTakeFirstOrThrow();
      expect(still.deleted_at).toBeNull();

      // Later tests create the first administrator themselves.
      await db.deleteFrom('users').where('id', '=', admin.id).execute();
    });
  });

  describe('conditions accepted after sign-in (ADR-089)', () => {
    const invited = { phone: '+22890777001', password: 'mot de passe remis' };
    let cookie: string;

    it('holds an account created by the team until its professional accepts', async () => {
      // As the import of the field survey creates it: no consent recorded.
      await db
        .insertInto('users')
        .values({
          full_name: 'Boutique Invitée',
          phone: invited.phone,
          password_hash: await hashPassword(invited.password),
          role: 'PROFESSIONAL',
        })
        .execute();

      const login = await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, '90777001'))
        .send({ phone: '90777001', password: invited.password })
        .expect(200);
      expect(login.body).toMatchObject({ user: { termsPending: true } });
      cookie = sessionCookie(login);

      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ user: { termsPending: true } }),
        );
      const refused = await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(403);
      expect(refused.body).toMatchObject({ code: 'TERMS_REQUIRED' });
    });

    it('records the consent only on an explicit true', async () => {
      for (const acceptTerms of [undefined, false, 'true', 'on']) {
        await http()
          .post('/api/v1/auth/me/terms')
          .set('Cookie', cookie)
          .send({ acceptTerms })
          .expect(400);
      }
      await http()
        .post('/api/v1/auth/me/terms')
        .send({ acceptTerms: true })
        .expect(401);

      const accepted = await http()
        .post('/api/v1/auth/me/terms')
        .set('Cookie', cookie)
        .send({ acceptTerms: true })
        .expect(200);
      expect(accepted.body).toMatchObject({ user: { termsPending: false } });
      const stored = await db
        .selectFrom('users')
        .select(['terms_accepted_at', 'terms_version'])
        .where('phone', '=', invited.phone)
        .executeTakeFirstOrThrow();
      expect(stored).toEqual({
        terms_accepted_at: expect.any(Date) as Date,
        terms_version: TERMS_VERSION,
      });
      await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(200);
    });

    it('asks again when the conditions change', async () => {
      await db
        .updateTable('users')
        .set({ terms_version: '2020-01-01' })
        .where('phone', '=', invited.phone)
        .execute();
      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(({ body }) =>
          expect(body).toMatchObject({ user: { termsPending: true } }),
        );
      await http()
        .get('/api/v1/pro/listings')
        .set('Cookie', cookie)
        .expect(403);
    });

    it('never holds a team member, who accepted nothing at sign-up', async () => {
      await db
        .insertInto('users')
        .values({
          full_name: 'Modo Sans Conditions',
          phone: '+22890777002',
          password_hash: await hashPassword('mot de passe moderateur'),
          role: 'MODERATOR',
        })
        .execute();
      const me = await http()
        .get('/api/v1/auth/me')
        .set('Cookie', await teamCookie(db, '90777002'))
        .expect(200);
      expect(me.body).toMatchObject({ user: { termsPending: false } });
    });
  });

  describe('protected routes', () => {
    it('answer 401 without a session', async () => {
      await http().get('/api/v1/pro/listings').expect(401);
      await http().get('/api/v1/admin/overview').expect(401);
      await http()
        .get('/api/v1/admin/overview')
        .set('Cookie', `${COOKIE}=forged-token`)
        .expect(401);
    });

    it('open /admin to an administrator', async () => {
      await createFirstAdmin(db, {
        fullName: 'Afi Kouma',
        phone: '+22890000099',
        email: null,
        password: 'mot de passe administrateur',
      });
      // The password alone opens nothing for the team (ADR-101), and the
      // answer is the one of a wrong password: nothing tells the account is
      // the team's, nor where the team signs in.
      const refused = await http()
        .post('/api/v1/auth/login')
        .send({ phone: '90000099', password: 'mot de passe administrateur' })
        .expect(401);
      expect(refused.body).toEqual({
        message: 'Numéro ou mot de passe incorrect.',
      });
      expect(refused.headers['set-cookie']).toBeUndefined();
      const lastLogin = await db
        .selectFrom('users')
        .select('last_login_at')
        .where('phone', '=', '+22890000099')
        .executeTakeFirstOrThrow();
      expect(lastLogin.last_login_at).toBeNull();
      const cookie = await teamCookie(db, '90000099');
      // A new administrator chooses their secret phrase first (ADR-100).
      const waiting = await http()
        .get('/api/v1/admin/overview')
        .set('Cookie', cookie)
        .expect(403);
      expect(waiting.body).toMatchObject({ code: 'SECURITY_PHRASE_REQUIRED' });
      await http()
        .put('/api/v1/auth/me/security-phrase')
        .set('Cookie', cookie)
        .set('Origin', process.env.WEB_ORIGIN as string)
        .send({
          phrase: 'Bonjour, gardienne du back-office',
          password: 'mot de passe administrateur',
        })
        .expect(200);
      const { total } = await db
        .selectFrom('users')
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .where('role', '=', 'PROFESSIONAL')
        .executeTakeFirstOrThrow();
      await http()
        .get('/api/v1/admin/overview')
        .set('Cookie', cookie)
        .expect(200, { professionals: Number(total), pendingListings: 0 });
    });
  });

  // ADR-037, kept beside the SMS codes: a code read over the phone.
  describe('codes given by an administrator', () => {
    const person = { phone: '97 80 00 01', password: 'mot de passe oublié' };
    let admin: string;
    let moderator: string;
    let professional: string;

    async function staff(role: 'ADMIN' | 'MODERATOR', phone: string) {
      const password = `mot de passe ${role.toLowerCase()} 37`;
      await db
        .insertInto('users')
        .values({
          full_name: `Équipe ${role}`,
          phone: `+228${phone}`,
          password_hash: await hashPassword(password),
          role,
          ...phraseChosen(role),
        })
        .execute();
      void password;
      return teamCookie(db, phone);
    }
    const issue = (phone: string, as: string) =>
      http()
        .post('/api/v1/admin/password-reset-codes')
        .set('Cookie', as)
        .set('Origin', process.env.WEB_ORIGIN as string)
        .send({ phone });
    const reset = (code: string, password = 'mot de passe tout neuf') =>
      http()
        .post('/api/v1/auth/password-reset')
        .set('X-Forwarded-For', '203.0.113.181')
        .send({ phone: person.phone, code, password });

    beforeAll(async () => {
      professional = sessionCookie(
        await http()
          .post('/api/v1/auth/register')
          .set('X-Forwarded-For', '203.0.113.182')
          .send({ acceptTerms: true, fullName: 'Kossi Oublieux', ...person })
          .expect(201),
      );
      admin = await staff('ADMIN', '97800002');
      moderator = await staff('MODERATOR', '97800003');
    });
    beforeEach(() =>
      db.deleteFrom('auth_throttle').where('key', 'like', 'otp:%').execute(),
    );

    it('gives the administrator a code that resets the password', async () => {
      const issued = await issue(person.phone, admin).expect(201);
      const body = issued.body as {
        code: string;
        expiresAt: string;
        fullName: string;
      };
      expect(body.code).toMatch(/^\d{6}$/);
      expect(body.fullName).toBe('Kossi Oublieux');
      // About one hour, longer than an SMS code.
      const minutes = (Date.parse(body.expiresAt) - Date.now()) / 60_000;
      expect(minutes).toBeGreaterThan(55);
      expect(minutes).toBeLessThanOrEqual(60);

      await reset(body.code).expect(200);
      await http()
        .post('/api/v1/auth/login')
        .set('Cookie', await deviceCookie(db, person.phone))
        .set('X-Forwarded-For', '203.0.113.183')
        .send({ phone: person.phone, password: 'mot de passe tout neuf' })
        .expect(200);
      // Single use.
      await reset(body.code, 'encore un autre').expect(400);
    });

    it('keeps only the newest code alive', async () => {
      const first = (await issue(person.phone, admin).expect(201)).body as {
        code: string;
      };
      const second = (await issue(person.phone, admin).expect(201)).body as {
        code: string;
      };
      if (first.code !== second.code) await reset(first.code).expect(400);
      await reset(second.code).expect(200);
    });

    it('is the administrator’s alone', async () => {
      await issue(person.phone, moderator).expect(403);
      // The resets above closed the sessions of the professional.
      professional = sessionCookie(
        await http()
          .post('/api/v1/auth/login')
          .set('Cookie', await deviceCookie(db, person.phone))
          .set('X-Forwarded-For', '203.0.113.184')
          .send({ phone: person.phone, password: 'mot de passe tout neuf' })
          .expect(200),
      );
      await issue(person.phone, professional).expect(403);
      await issue(person.phone, '').expect(401);
      const live = await db
        .selectFrom('otp_codes')
        .innerJoin('users', 'users.id', 'otp_codes.user_id')
        .select('otp_codes.id')
        .where('users.phone', '=', '+22897800001')
        .where('otp_codes.consumed_at', 'is', null)
        .execute();
      expect(live).toEqual([]);
    });

    it('serves only an active professional account', async () => {
      await issue('97 80 00 99', admin).expect(404);
      // Staff accounts are recovered otherwise (admin:recover).
      await issue('97 80 00 03', admin).expect(404);
      const invalid = await issue('12', admin).expect(400);
      expect(invalid.body).toHaveProperty(['fields', 'phone']);
    });
  });
  // ADR-076: the administrator names moderators among signed-up accounts.
  describe('the moderation team', () => {
    const recruit = { phone: '97 76 00 01', password: 'mot de passe recrue' };
    let admin: string;
    let recruitCookie: string;
    let recruitId: string;

    const promote = (phone: string, as: string) =>
      http()
        .post('/api/v1/admin/team/moderators')
        .set('Cookie', as)
        .set('Origin', process.env.WEB_ORIGIN as string)
        .send({ phone });
    const demote = (id: string, as: string) =>
      http()
        .delete(`/api/v1/admin/team/moderators/${id}`)
        .set('Cookie', as)
        .set('Origin', process.env.WEB_ORIGIN as string);

    beforeAll(async () => {
      const password = 'mot de passe administrateur 76';
      await db
        .insertInto('users')
        .values({
          full_name: 'Équipe Admin 76',
          phone: '+22897760002',
          password_hash: await hashPassword(password),
          role: 'ADMIN',
          ...phraseChosen('ADMIN'),
        })
        .execute();
      void password;
      admin = await teamCookie(db, '97760002');
      recruitCookie = sessionCookie(
        await http()
          .post('/api/v1/auth/register')
          .set('X-Forwarded-For', '203.0.113.191')
          .send({ acceptTerms: true, fullName: 'Yawa Recrue', ...recruit })
          .expect(201),
      );
      recruitId = (
        await db
          .selectFrom('users')
          .select('id')
          .where('phone', '=', '+22897760001')
          .executeTakeFirstOrThrow()
      ).id;
    });

    it('makes a signed-up account a moderator, at once', async () => {
      // Before: the moderation queue is closed to them.
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', recruitCookie)
        .expect(403);
      const promoted = await promote(recruit.phone, admin).expect(201);
      expect(promoted.body).toMatchObject({
        member: { id: recruitId, fullName: 'Yawa Recrue', role: 'MODERATOR' },
      });
      // The session opened with the password alone no longer counts: a new
      // member signs in as the team, with a code (ADR-101).
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', recruitCookie)
        .expect(401);
      recruitCookie = await teamCookie(db, recruit.phone);
      // The secret phrase first (ADR-100), then the queue.
      const waiting = await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', recruitCookie)
        .expect(403);
      expect(waiting.body).toMatchObject({ code: 'SECURITY_PHRASE_REQUIRED' });
      await http()
        .put('/api/v1/auth/me/security-phrase')
        .set('Cookie', recruitCookie)
        .set('Origin', process.env.WEB_ORIGIN as string)
        .send({
          phrase: 'Bonjour, nouvelle recrue',
          password: recruit.password,
        })
        .expect(200);
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', recruitCookie)
        .expect(200);
      const team = await http()
        .get('/api/v1/admin/team')
        .set('Cookie', admin)
        .expect(200);
      const members = (team.body as { members: { id: string; role: string }[] })
        .members;
      expect(members).toContainEqual(
        expect.objectContaining({ id: recruitId, role: 'MODERATOR' }),
      );
      expect(members.every((m) => m.role !== 'PROFESSIONAL')).toBe(true);
    });

    it('refuses a number twice, an administrator or an unknown number', async () => {
      const twice = await promote(recruit.phone, admin).expect(409);
      expect(twice.body).toMatchObject({ code: 'ALREADY_IN_TEAM' });
      await promote('97 76 00 02', admin).expect(409);
      await promote('97 76 00 99', admin).expect(404);
      const invalid = await promote('12', admin).expect(400);
      expect(invalid.body).toHaveProperty(['fields', 'phone']);
    });

    it('is the administrator’s alone', async () => {
      // The recruit is a moderator now: still not enough.
      await http()
        .get('/api/v1/admin/team')
        .set('Cookie', recruitCookie)
        .expect(403);
      await promote('97 76 00 99', recruitCookie).expect(403);
      await demote(recruitId, recruitCookie).expect(403);
      await http().get('/api/v1/admin/team').expect(401);
    });

    it('takes the role back, at once, and keeps the account', async () => {
      await demote(recruitId, admin).expect(204);
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', recruitCookie)
        .expect(403);
      // Still signed in, as a professional.
      await http()
        .get('/api/v1/auth/me')
        .set('Cookie', recruitCookie)
        .expect(200);
      const { role } = await db
        .selectFrom('users')
        .select('role')
        .where('id', '=', recruitId)
        .executeTakeFirstOrThrow();
      expect(role).toBe('PROFESSIONAL');
      // Not a moderator any more; an administrator is never demoted here.
      await demote(recruitId, admin).expect(404);
      const adminId = (
        await db
          .selectFrom('users')
          .select('id')
          .where('phone', '=', '+22897760002')
          .executeTakeFirstOrThrow()
      ).id;
      await demote(adminId, admin).expect(404);
      await demote('pas-un-identifiant', admin).expect(404);
    });
  });

  describe('the secret phrase of the team (ADR-100)', () => {
    const phrase = 'Hello, administrateur fainéant';
    const origin = process.env.WEB_ORIGIN as string;
    let ip = 0;

    async function member(
      role: 'ADMIN' | 'MODERATOR' | 'PROFESSIONAL',
      phone: string,
    ) {
      const password = `mot de passe ${phone} phrase`;
      const { id } = await db
        .insertInto('users')
        .values({
          full_name: `Membre ${phone}`,
          phone: `+228${phone}`,
          password_hash: await hashPassword(password),
          role,
          terms_accepted_at: sql<Date>`now()`,
          terms_version: TERMS_VERSION,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const cookie =
        role === 'PROFESSIONAL'
          ? sessionCookie(
              await http()
                .post('/api/v1/auth/login')
                .set('Cookie', await deviceCookie(db, phone))
                .set('X-Forwarded-For', `203.0.113.${(ip += 1) + 200}`)
                .send({ phone, password })
                .expect(200),
            )
          : await teamCookie(db, phone);
      const login = await http()
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      return { id, password, cookie, login };
    }
    const choose = (cookie: string, body: object) =>
      http()
        .put('/api/v1/auth/me/security-phrase')
        .set('Cookie', cookie)
        .set('Origin', origin)
        .send(body);
    const stored = (id: string) =>
      db
        .selectFrom('users')
        .select(['security_phrase_sealed', 'security_phrase_set_at'])
        .where('id', '=', id)
        .executeTakeFirstOrThrow();

    it('keeps the back-office closed until it is chosen, then opens it', async () => {
      const admin = await member('ADMIN', '97300001');
      expect(admin.login.body).toMatchObject({ user: { phrasePending: true } });
      const closed = await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', admin.cookie)
        .expect(403);
      expect(closed.body).toMatchObject({ code: 'SECURITY_PHRASE_REQUIRED' });
      expect(
        (
          await http()
            .get('/api/v1/auth/me/security-phrase')
            .set('Cookie', admin.cookie)
            .expect(200)
        ).body,
      ).toEqual({ setAt: null });

      const chosen = await choose(admin.cookie, {
        phrase: `  ${phrase} `,
        password: admin.password,
      }).expect(200);
      expect(chosen.body).toMatchObject({ user: { phrasePending: false } });
      // Never given back, by any route.
      expect(JSON.stringify(chosen.body)).not.toContain('fainéant');
      const { body } = (await http()
        .get('/api/v1/auth/me/security-phrase')
        .set('Cookie', admin.cookie)
        .expect(200)) as { body: object };
      expect(Object.keys(body)).toEqual(['setAt']);
      expect(JSON.stringify(body)).not.toContain('fainéant');
      await http()
        .get('/api/v1/admin/moderation')
        .set('Cookie', admin.cookie)
        .expect(200);

      // Sealed: the database never holds it in plain text.
      const row = await stored(admin.id);
      expect(row.security_phrase_set_at).not.toBeNull();
      expect(row.security_phrase_sealed?.toString('utf8')).not.toContain(
        'fainéant',
      );
      expect(row.security_phrase_sealed?.toString('latin1')).not.toContain(
        'administrateur',
      );
    });

    it('needs the password, refuses a phrase that shows it, and slows guessing', async () => {
      const moderator = await member('MODERATOR', '97300002');
      const wrong = await choose(moderator.cookie, {
        phrase,
        password: 'pas le bon',
      }).expect(401);
      expect(wrong.body).toMatchObject({ field: 'password' });
      const shown = await choose(moderator.cookie, {
        phrase: `Bonjour ${moderator.password}`,
        password: moderator.password,
      }).expect(400);
      expect(shown.body).toMatchObject({
        fields: { phrase: expect.any(String) as string },
      });
      await choose(moderator.cookie, {
        phrase: 'Court',
        password: moderator.password,
      }).expect(400);
      expect(await stored(moderator.id)).toEqual({
        security_phrase_sealed: null,
        security_phrase_set_at: null,
      });

      for (let i = 0; i < 4; i += 1) {
        await choose(moderator.cookie, { phrase, password: 'faux' }).expect(
          401,
        );
      }
      await choose(moderator.cookie, {
        phrase,
        password: moderator.password,
      }).expect(429);
    });

    it('is the team’s alone, and goes with a deleted account', async () => {
      const pro = await member('PROFESSIONAL', '97300003');
      expect(pro.login.body).toMatchObject({ user: { phrasePending: false } });
      await choose(pro.cookie, { phrase, password: pro.password }).expect(403);
      expect((await stored(pro.id)).security_phrase_set_at).toBeNull();

      const moderator = await member('MODERATOR', '97300004');
      await choose(moderator.cookie, {
        phrase,
        password: moderator.password,
      }).expect(200);
      await http()
        .delete('/api/v1/auth/me')
        .set('Cookie', moderator.cookie)
        .set('Origin', origin)
        .send({ password: moderator.password })
        .expect(204);
      expect(await stored(moderator.id)).toEqual({
        security_phrase_sealed: null,
        security_phrase_set_at: null,
      });
    });
  });

  describe('the team signs in with four elements (ADR-101)', () => {
    const origin = process.env.WEB_ORIGIN as string;
    const phrase = 'Hello, administrateur fainéant';
    const admin = {
      email: 'chef@example.org',
      phone: '97 51 00 01',
      password: 'mot de passe du chef 101',
    };
    const e164 = '+22897510001';
    let adminId: string;
    let ip = 0;
    const nextIp = () => `198.51.100.${(ip += 1)}`;

    const login = (body: object, from = nextIp()) =>
      http()
        .post('/api/v1/auth/team/login')
        .set('X-Forwarded-For', from)
        .send(body);
    const askCode = (step: string, channel: string, from = nextIp()) =>
      http()
        .post('/api/v1/auth/team/code')
        .set('Cookie', step)
        .set('X-Forwarded-For', from)
        .send({ channel });
    const verify = (step: string, code: string, from = nextIp()) =>
      http()
        .post('/api/v1/auth/team/verify')
        .set('Cookie', step)
        .set('X-Forwarded-For', from)
        .send({ code });
    const freshStep = async () => stepCookie(await login(admin).expect(200));
    const lastMail = async () => {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const found = mails.at(-1);
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error('No e-mail sent');
    };

    beforeAll(async () => {
      adminId = (
        await db
          .insertInto('users')
          .values({
            full_name: 'Chef Quatre Éléments',
            phone: e164,
            email: admin.email,
            password_hash: await hashPassword(admin.password),
            role: 'ADMIN',
          })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
      // The phrase chosen as in « Mon compte », sealed by the API itself.
      await http()
        .put('/api/v1/auth/me/security-phrase')
        .set('Cookie', await teamCookie(db, admin.phone))
        .set('Origin', origin)
        .send({ phrase, password: admin.password })
        .expect(200);
      await db.deleteFrom('sessions').where('user_id', '=', adminId).execute();
    });
    beforeEach(async () => {
      sms.sent.length = 0;
      mails.length = 0;
      await db
        .deleteFrom('auth_throttle')
        .where((eb) =>
          eb.or([
            eb('key', 'like', 'team-code:%'),
            eb('key', 'like', 'team-fail:%'),
            eb('key', 'like', 'team-alert:%'),
          ]),
        )
        .execute();
    });
    /** The e-mail whose subject starts so, once sent in the background. */
    const mailWith = async (subject: string) => {
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const found = mails.find((m) => m.subject.startsWith(subject));
        if (found) return found;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(`No e-mail « ${subject} »`);
    };
    /** Lets the e-mails started in the background arrive. */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 300));
    const alerts = () => mails.filter((m) => m.subject.startsWith('Alerte'));

    it('refuses any wrong element with the same answer, and opens nothing', async () => {
      const pro = { phone: '97 51 00 02', password: 'je suis professionnel' };
      await http()
        .post('/api/v1/auth/register')
        .set('X-Forwarded-For', nextIp())
        .send({
          acceptTerms: true,
          fullName: 'Pro Pas Équipe',
          email: 'pro@example.org',
          ...pro,
        })
        .expect(201);
      for (const wrong of [
        { ...admin, email: 'autre@example.org' },
        { ...admin, phone: '97 51 00 09' },
        { ...admin, password: 'pas le bon' },
        { phone: admin.phone, password: admin.password },
        { ...pro, email: 'pro@example.org' },
      ]) {
        const refused = await login(wrong).expect(401);
        expect(refused.body).toEqual({
          message: 'Ces informations ne permettent pas de vous connecter.',
        });
        expect(refused.headers['set-cookie']).toBeUndefined();
      }
      // The e-mail is read as typed at sign-up: case does not matter.
      await login({ ...admin, email: 'Chef@Example.org' }).expect(200);
    });

    it('opens a session only with the code, which starts with the phrase', async () => {
      const answer = await login(admin).expect(200);
      expect(answer.body).toEqual({
        channels: { EMAIL: 'c•••@example.org', SMS: '+228 97 •• •• 01' },
      });
      expect(answer.headers['set-cookie']).toEqual([
        expect.stringMatching(
          /^cg_team_step=.+Path=\/api\/v1\/auth\/team; .*HttpOnly/,
        ),
      ]);
      const step = stepCookie(answer);
      // The step is no session.
      await http().get('/api/v1/auth/me').set('Cookie', step).expect(401);

      const sent = await askCode(step, 'SMS').expect(202);
      expect(sent.body).toEqual({
        message: 'Un code vient d’être envoyé par SMS au +228 97 •• •• 01.',
      });
      const code = await sms.codeFor(e164);
      const text = sms.sent.at(-1)!.text;
      expect(text.split('\n')[0]).toBe(phrase);
      expect(text).toContain('ne vous demandera JAMAIS ce code');

      await verify(step, code === '000000' ? '000001' : '000000').expect(400);
      const opened = await verify(step, code).expect(200);
      expect(opened.body).toEqual({ ok: true });
      const cookie = sessionCookie(opened);
      const me = await http()
        .get('/api/v1/auth/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(me.body).toMatchObject({
        user: { id: adminId, phrasePending: false },
      });
      await http()
        .get('/api/v1/admin/overview')
        .set('Cookie', cookie)
        .expect(200);
      // Never the phrase in an answer of the API.
      for (const body of [answer.body, sent.body, opened.body, me.body]) {
        expect(JSON.stringify(body)).not.toContain('fainéant');
      }
      // The step is gone: the same code, or the same cookie, opens nothing more.
      const gone = await verify(step, code).expect(401);
      expect(gone.body).toMatchObject({ code: 'TEAM_STEP_EXPIRED' });
      const row = await db
        .selectFrom('users')
        .select('last_login_at')
        .where('id', '=', adminId)
        .executeTakeFirstOrThrow();
      expect(row.last_login_at).not.toBeNull();
    });

    it('sends the code by e-mail too, the phrase first', async () => {
      const step = await freshStep();
      await askCode(step, 'EMAIL').expect(202, {
        message: 'Un code vient d’être envoyé à c•••@example.org.',
      });
      const sentMail = await lastMail();
      expect(sentMail.to).toBe(admin.email);
      expect(sentMail.text.split('\n')[0]).toBe(phrase);
      expect(sentMail.logText).not.toContain('fainéant');
      const code = /(\d{3}) (\d{3})/.exec(sentMail.text)!;
      await verify(step, `${code[1]}${code[2]}`).expect(200);
      await askCode(step, 'PIGEON').expect(401);
    });

    it('stops a code after 5 wrong tries, and refuses one not yet asked', async () => {
      const step = await freshStep();
      await verify(step, '123456').expect(400);
      await askCode(step, 'SMS').expect(202);
      const code = await sms.codeFor(e164);
      const wrong = code === '000000' ? '000001' : '000000';
      for (let i = 0; i < 5; i += 1) {
        await verify(step, wrong).expect(400, {
          message: 'Code incorrect ou expiré.',
          field: 'code',
        });
      }
      await verify(step, code).expect(400);
    });

    it('refuses an expired step or code', async () => {
      const step = await freshStep();
      await askCode(step, 'SMS').expect(202);
      const code = await sms.codeFor(e164);
      await sql`
        UPDATE otp_codes
        SET created_at = now() - interval '20 minutes',
          expires_at = now() - interval '10 minutes'
        WHERE user_id = ${adminId} AND purpose = 'TEAM_SIGN_IN'
      `.execute(db);
      await verify(step, code).expect(400);
      await sql`
        UPDATE team_sign_in_steps
        SET created_at = now() - interval '20 minutes',
          expires_at = now() - interval '10 minutes'
        WHERE user_id = ${adminId}
      `.execute(db);
      await askCode(step, 'SMS').expect(401);
    });

    it('waits between two codes: each SMS costs money', async () => {
      const step = await freshStep();
      await askCode(step, 'SMS').expect(202);
      const again = await askCode(step, 'SMS').expect(429);
      expect(Number(again.headers['retry-after'])).toBeGreaterThan(0);
    });

    it('blocks the address after 10 failures, never the account, and alerts its owner once (ADR-102)', async () => {
      const attacker = '198.51.100.250';
      const fail = (i: number) =>
        login({ ...admin, password: `essai ${i}` }, attacker).expect(401);
      for (let i = 0; i < 4; i += 1) await fail(i);
      await settle();
      expect(alerts()).toEqual([]);

      // The fifth failure in 24 hours: an alert, opened by the phrase.
      await fail(4);
      const alert = await mailWith('Alerte');
      expect(alert.to).toBe(admin.email);
      expect(alert.text.split('\n')[0]).toBe(phrase);
      expect(alert.text).toContain('5 essais refusés en 24 heures');
      expect(alert.text).toContain('Votre compte n’est pas bloqué.');
      expect(alert.logText).not.toContain('fainéant');

      // The tenth from the same address blocks it 15 minutes, right or wrong.
      for (let i = 5; i < 10; i += 1) await fail(i);
      const blocked = await login(admin, attacker).expect(429);
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(14 * 60);
      // From the owner's own address, still in: the account is never blocked.
      await login(admin).expect(200);
      // One alert an hour at most, however many failures.
      await settle();
      expect(alerts()).toHaveLength(1);
    });

    it('counts a team number tried on /connexion as an attack too (ADR-102)', async () => {
      for (let i = 0; i < 4; i += 1) {
        await login({ ...admin, email: `faux${i}@example.org` }).expect(401);
      }
      await http()
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', nextIp())
        .send({ phone: admin.phone, password: 'un essai sur /connexion' })
        .expect(401);
      const alert = await mailWith('Alerte');
      expect(alert.text.split('\n')[0]).toBe(phrase);
      // A wrong number aims at nobody: no counter for it.
      await login({ ...admin, phone: '97 59 99 99' }).expect(401);
      const counters = await db
        .selectFrom('auth_throttle')
        .select('key')
        .where('key', 'like', 'team-fail:%')
        .execute();
      expect(counters).toEqual([{ key: `team-fail:user:${adminId}` }]);
    });

    it('sends « Nouvelle connexion » after each team sign-in, the phrase first (ADR-102)', async () => {
      const step = await freshStep();
      await askCode(step, 'SMS').expect(202);
      await settle();
      expect(mails).toEqual([]);
      await verify(step, await sms.codeFor(e164)).expect(200);
      const notice = await mailWith('Nouvelle connexion');
      expect(notice.to).toBe(admin.email);
      expect(notice.text.split('\n')[0]).toBe(phrase);
      expect(notice.text).toMatch(
        /le \d{1,2} \S+ \d{4} à \d{2}:\d{2} \(heure de Lomé\)/,
      );
      expect(notice.text).not.toMatch(/https?:|equipe/);
      expect(notice.logText).not.toContain('fainéant');
    });

    it('takes a code printed on the server, as a last resort', async () => {
      const step = await freshStep();
      const otp = app.get(OtpService);
      const issued = await issueTeamCode(db, otp, e164);
      expect(issued.fullName).toBe('Chef Quatre Éléments');
      // Nothing was sent.
      expect(sms.sent).toEqual([]);
      expect(mails.filter((m) => m.subject.startsWith('Votre code'))).toEqual(
        [],
      );
      await verify(step, issued.code).expect(200);
      // Never for a professional or an unknown number.
      await expect(issueTeamCode(db, otp, '+22897510002')).rejects.toThrow(
        'No active team account',
      );
      await expect(issueTeamCode(db, otp, '+22897509999')).rejects.toThrow(
        'No active team account',
      );
    });

    it('sends a team member back to the team sign-in after a forgotten password', async () => {
      await http()
        .post('/api/v1/auth/otp')
        .set('X-Forwarded-For', nextIp())
        .send({ phone: admin.phone, purpose: 'PASSWORD_RESET' })
        .expect(202);
      const code = await sms.codeFor(e164);
      const reset = await http()
        .post('/api/v1/auth/password-reset')
        .set('X-Forwarded-For', nextIp())
        .send({ phone: admin.phone, code, password: admin.password })
        .expect(200);
      // Nothing says the account is the team's, nor where to sign in.
      expect(reset.body).toEqual({ done: true });
      expect(reset.headers['set-cookie']).toBeUndefined();
    });
  });
});
