import { validateEnvironment } from './env.validation';

describe('validateEnvironment', () => {
  const validEnvironment = {
    DATABASE_URL: 'postgres://user:secret@localhost:5432/cornergood',
    API_PORT: '3001',
    WEB_ORIGIN: 'http://localhost:3000',
    OTP_SECRET: 'a-secret-of-at-least-32-characters!',
  };

  it('returns typed values for a valid environment', () => {
    expect(validateEnvironment(validEnvironment)).toEqual({
      DATABASE_URL: 'postgres://user:secret@localhost:5432/cornergood',
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
      NODE_ENV: 'development',
      TRUST_PROXY: 'loopback',
      OTP_SECRET: 'a-secret-of-at-least-32-characters!',
      SMS_PROVIDER: 'console',
      AFRICASMS_API_KEY: '',
      AFRICASMS_SENDER: 'CornerGood',
      MAIL_PROVIDER: 'console',
      RESEND_API_KEY: '',
      MAIL_FROM: 'CornerGood <onboarding@resend.dev>',
      MEDIA_DIR: '../../var/media',
      USAGE_TRACKING: 'off',
    });
  });

  describe('AfricaSMS (ADR-082)', () => {
    const africa = {
      ...validEnvironment,
      SMS_PROVIDER: 'africasms',
      AFRICASMS_API_KEY: 'sk_live_abc123:secret_xyz789',
    };

    it('reads the key and sends as CornerGood by default', () => {
      const env = validateEnvironment(africa);
      expect(env.SMS_PROVIDER).toBe('africasms');
      expect(env.AFRICASMS_API_KEY).toBe('sk_live_abc123:secret_xyz789');
      expect(env.AFRICASMS_SENDER).toBe('CornerGood');
      expect(
        validateEnvironment({ ...africa, AFRICASMS_SENDER: ' Corner TG ' })
          .AFRICASMS_SENDER,
      ).toBe('Corner TG');
    });

    it('is accepted in production, where it really sends', () => {
      expect(
        validateEnvironment({ ...africa, NODE_ENV: 'production' }).SMS_PROVIDER,
      ).toBe('africasms');
    });

    it('requires the key', () => {
      expect(() =>
        validateEnvironment({ ...africa, AFRICASMS_API_KEY: ' ' }),
      ).toThrow('AFRICASMS_API_KEY is required when SMS_PROVIDER=africasms');
    });

    it('wants the key id and its secret, without repeating them', () => {
      const run = () =>
        validateEnvironment({ ...africa, AFRICASMS_API_KEY: 'secret42only' });
      expect(run).toThrow(
        'AFRICASMS_API_KEY must be the key id and its secret',
      );
      expect(run).not.toThrow('secret42');
    });

    it('checks the sender: 1 to 11 letters, digits or spaces', () => {
      for (const bad of ['CornerGoodTG', 'Corner-Good', 'Corner_Good']) {
        expect(() =>
          validateEnvironment({ ...africa, AFRICASMS_SENDER: bad }),
        ).toThrow('AFRICASMS_SENDER must be 1 to 11 letters, digits or spaces');
      }
    });

    it('asks nothing of AfricaSMS for another provider', () => {
      expect(() =>
        validateEnvironment({ ...validEnvironment, AFRICASMS_SENDER: '-' }),
      ).not.toThrow();
    });
  });

  describe('e-mails (ADR-082)', () => {
    const resend = {
      ...validEnvironment,
      MAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_0123456789',
      MAIL_FROM: 'CornerGood <alertes@example.org>',
    };

    it('reads the Resend key and the sender', () => {
      const env = validateEnvironment(resend);
      expect(env.MAIL_PROVIDER).toBe('resend');
      expect(env.RESEND_API_KEY).toBe('re_0123456789');
      expect(env.MAIL_FROM).toBe('CornerGood <alertes@example.org>');
    });

    it('allows the console in production: an alert holds no secret', () => {
      expect(
        validateEnvironment({
          ...validEnvironment,
          SMS_PROVIDER: 'africasms',
          AFRICASMS_API_KEY: 'id:secret',
          NODE_ENV: 'production',
        }).MAIL_PROVIDER,
      ).toBe('console');
    });

    it('requires a Resend key, without repeating a wrong one', () => {
      expect(() =>
        validateEnvironment({ ...resend, RESEND_API_KEY: '' }),
      ).toThrow('RESEND_API_KEY is required when MAIL_PROVIDER=resend');
      const run = () =>
        validateEnvironment({ ...resend, RESEND_API_KEY: 'xx_secret42' });
      expect(run).toThrow('RESEND_API_KEY must start with re_');
      expect(run).not.toThrow('secret42');
    });

    it('refuses an unknown provider and a sender that is no address', () => {
      expect(() =>
        validateEnvironment({ ...validEnvironment, MAIL_PROVIDER: 'smtp' }),
      ).toThrow('MAIL_PROVIDER must be one of: console, resend');
      expect(() =>
        validateEnvironment({ ...resend, MAIL_FROM: 'CornerGood' }),
      ).toThrow('MAIL_FROM must be an address');
      expect(
        validateEnvironment({ ...resend, MAIL_FROM: 'alertes@example.org' })
          .MAIL_FROM,
      ).toBe('alertes@example.org');
    });
  });

  it('refuses an unknown SMS provider', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, SMS_PROVIDER: 'twilio' }),
    ).toThrow('SMS_PROVIDER must be one of: console, africasms');
  });

  it('requires an OTP_SECRET of 32 characters or more', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, OTP_SECRET: 'short' }),
    ).toThrow('OTP_SECRET must be at least 32 characters long');
  });

  it('refuses the console SMS provider in production, which logs the codes', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, NODE_ENV: 'production' }),
    ).toThrow('SMS_PROVIDER=console writes one-time codes in the logs');
  });

  it('reads TRUST_PROXY as a hop count or a list of proxies', () => {
    expect(
      validateEnvironment({ ...validEnvironment, TRUST_PROXY: '1' })
        .TRUST_PROXY,
    ).toBe(1);
    expect(
      validateEnvironment({
        ...validEnvironment,
        TRUST_PROXY: 'loopback, 10.0.0.0/8',
      }).TRUST_PROXY,
    ).toBe('loopback, 10.0.0.0/8');
  });

  it('refuses TRUST_PROXY=true, which lets anyone forge their address', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, TRUST_PROXY: 'true' }),
    ).toThrow('TRUST_PROXY must name the proxies');
  });

  it('keeps NODE_ENV, which makes the session cookie Secure in production', () => {
    expect(
      validateEnvironment({ ...validEnvironment, NODE_ENV: 'test' }).NODE_ENV,
    ).toBe('test');
  });

  it('lists every problem at once', () => {
    expect(() =>
      validateEnvironment({ DATABASE_URL: 'mysql://x', API_PORT: 'abc' }),
    ).toThrow(
      /DATABASE_URL must start with postgres[\s\S]*WEB_ORIGIN is required[\s\S]*API_PORT must be an integer/,
    );
  });
});

describe('USAGE_TRACKING (ADR-104)', () => {
  const base = {
    DATABASE_URL: 'postgres://u:p@localhost:5432/db',
    WEB_ORIGIN: 'http://localhost:3000',
    OTP_SECRET: 'x'.repeat(32),
  };

  it('is off unless set to on', () => {
    expect(validateEnvironment(base).USAGE_TRACKING).toBe('off');
    expect(
      validateEnvironment({ ...base, USAGE_TRACKING: 'ON' }).USAGE_TRACKING,
    ).toBe('on');
  });

  it('refuses anything but on or off', () => {
    expect(() =>
      validateEnvironment({ ...base, USAGE_TRACKING: 'yes' }),
    ).toThrow('USAGE_TRACKING must be on or off');
  });
});
