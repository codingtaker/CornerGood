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
      BREVO_API_KEY: '',
      BREVO_SENDER: 'CornerGood',
      ESMS_API_KEY: '',
      ESMS_SENDER_ID: 'CornerGood',
      MEDIA_DIR: '../../var/media',
    });
  });

  describe('Brevo (ADR-057)', () => {
    const brevo = {
      ...validEnvironment,
      SMS_PROVIDER: 'brevo',
      BREVO_API_KEY: 'xkeysib-0123456789',
    };

    it('reads the key and sends as CornerGood by default', () => {
      const env = validateEnvironment(brevo);
      expect(env.SMS_PROVIDER).toBe('brevo');
      expect(env.BREVO_API_KEY).toBe('xkeysib-0123456789');
      expect(env.BREVO_SENDER).toBe('CornerGood');
      expect(
        validateEnvironment({ ...brevo, BREVO_SENDER: ' CornerTG ' })
          .BREVO_SENDER,
      ).toBe('CornerTG');
    });

    it('is accepted in production, where it really sends', () => {
      expect(
        validateEnvironment({ ...brevo, NODE_ENV: 'production' }).SMS_PROVIDER,
      ).toBe('brevo');
    });

    it('requires the key', () => {
      expect(() =>
        validateEnvironment({ ...brevo, BREVO_API_KEY: ' ' }),
      ).toThrow('BREVO_API_KEY is required when SMS_PROVIDER=brevo');
    });

    it('refuses a key that is not an API v3 key, without repeating it', () => {
      const run = () =>
        validateEnvironment({
          ...brevo,
          BREVO_API_KEY: 'eyJhcGlfa2V5secret42',
        });
      expect(run).toThrow('BREVO_API_KEY must be an API v3 key');
      expect(run).not.toThrow('secret42');
    });

    it('checks the sender as Brevo does: 1 to 11 letters or digits', () => {
      for (const bad of ['CornerGoodTG', 'Corner-Good', 'Corner Good']) {
        expect(() =>
          validateEnvironment({ ...brevo, BREVO_SENDER: bad }),
        ).toThrow('BREVO_SENDER must be 1 to 11 letters or digits');
      }
      for (const good of ['C', 'CornerGood', 'CornerGood1']) {
        expect(
          validateEnvironment({ ...brevo, BREVO_SENDER: good }).BREVO_SENDER,
        ).toBe(good);
      }
    });

    it('asks nothing of Brevo for another provider', () => {
      expect(() =>
        validateEnvironment({
          ...validEnvironment,
          BREVO_SENDER: 'Corner-Good',
        }),
      ).not.toThrow();
    });
  });

  describe('eSMS Africa (ADR-057)', () => {
    const esms = {
      ...validEnvironment,
      SMS_PROVIDER: 'esmsafrica',
      ESMS_API_KEY: 'esms_live_0123456789',
    };

    it('reads the key and sends as CornerGood by default', () => {
      const env = validateEnvironment(esms);
      expect(env.SMS_PROVIDER).toBe('esmsafrica');
      expect(env.ESMS_API_KEY).toBe('esms_live_0123456789');
      expect(env.ESMS_SENDER_ID).toBe('CornerGood');
      expect(
        validateEnvironment({ ...esms, ESMS_SENDER_ID: ' Corner-TG ' })
          .ESMS_SENDER_ID,
      ).toBe('Corner-TG');
    });

    it('requires the key', () => {
      expect(() => validateEnvironment({ ...esms, ESMS_API_KEY: ' ' })).toThrow(
        'ESMS_API_KEY is required when SMS_PROVIDER=esmsafrica',
      );
    });

    it('refuses something that is not an eSMS Africa key, without repeating it', () => {
      const run = () =>
        validateEnvironment({ ...esms, ESMS_API_KEY: 'sk_live_secret42' });
      expect(run).toThrow(
        'ESMS_API_KEY must start with esms_live_ or esms_test_',
      );
      expect(run).not.toThrow('secret42');
    });

    it('accepts a test key outside production only', () => {
      const test = { ...esms, ESMS_API_KEY: 'esms_test_0123456789' };
      expect(validateEnvironment(test).ESMS_API_KEY).toBe(
        'esms_test_0123456789',
      );
      expect(() =>
        validateEnvironment({ ...test, NODE_ENV: 'production' }),
      ).toThrow(
        'ESMS_API_KEY is a test key, which sends nothing to real phones',
      );
      expect(
        validateEnvironment({ ...esms, NODE_ENV: 'production' }).NODE_ENV,
      ).toBe('production');
    });

    it('checks the sender ID as the provider does: 3 to 11 letters, digits or hyphens', () => {
      for (const bad of ['TG', 'CornerGoodTG', 'Corner Good', 'Corner_Good']) {
        expect(() =>
          validateEnvironment({ ...esms, ESMS_SENDER_ID: bad }),
        ).toThrow('ESMS_SENDER_ID must be 3 to 11 letters, digits or hyphens');
      }
      for (const good of ['CG1', 'CornerGood', 'Corner-Good']) {
        expect(
          validateEnvironment({ ...esms, ESMS_SENDER_ID: good }).ESMS_SENDER_ID,
        ).toBe(good);
      }
    });

    it('asks nothing of eSMS Africa for another provider', () => {
      expect(() =>
        validateEnvironment({ ...validEnvironment, ESMS_SENDER_ID: 'x' }),
      ).not.toThrow();
    });
  });

  it('refuses an unknown SMS provider', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, SMS_PROVIDER: 'twilio' }),
    ).toThrow('SMS_PROVIDER must be one of: console, brevo, esmsafrica');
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
