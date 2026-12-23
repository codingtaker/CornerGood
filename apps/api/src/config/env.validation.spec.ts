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
      KOONEXIA_API_KEY: '',
      KOONEXIA_SENDER: 'CornerGood',
      KOONEXIA_WHATSAPP_TEMPLATE: '',
      KOONEXIA_WHATSAPP_LANGUAGE: 'fr',
      KOONEXIA_WHATSAPP_FROM: '',
      MAIL_PROVIDER: 'console',
      RESEND_API_KEY: '',
      MAIL_FROM: 'CornerGood <onboarding@resend.dev>',
      MEDIA_DIR: '../../var/media',
      USAGE_TRACKING: 'off',
      KONDJIGBALE: null,
    });
  });

  describe('Koonexia (ADR-121)', () => {
    const koonexia = {
      ...validEnvironment,
      SMS_PROVIDER: 'koonexia',
      KOONEXIA_API_KEY: 'sk_live_abc123',
    };

    it('reads the key, sends as CornerGood and offers no WhatsApp by default', () => {
      const env = validateEnvironment(koonexia);
      expect(env.SMS_PROVIDER).toBe('koonexia');
      expect(env.KOONEXIA_API_KEY).toBe('sk_live_abc123');
      expect(env.KOONEXIA_SENDER).toBe('CornerGood');
      expect(env.KOONEXIA_WHATSAPP_TEMPLATE).toBe('');
      expect(env.KOONEXIA_WHATSAPP_LANGUAGE).toBe('fr');
    });

    it('reads the WhatsApp template, its language and the sending number', () => {
      const env = validateEnvironment({
        ...koonexia,
        KOONEXIA_WHATSAPP_TEMPLATE: ' code_connexion ',
        KOONEXIA_WHATSAPP_LANGUAGE: 'fr_FR',
        KOONEXIA_WHATSAPP_FROM: 'pn_1',
      });
      expect(env.KOONEXIA_WHATSAPP_TEMPLATE).toBe('code_connexion');
      expect(env.KOONEXIA_WHATSAPP_LANGUAGE).toBe('fr_FR');
      expect(env.KOONEXIA_WHATSAPP_FROM).toBe('pn_1');
      expect(() =>
        validateEnvironment({
          ...koonexia,
          KOONEXIA_WHATSAPP_LANGUAGE: 'fr-FR!',
        }),
      ).toThrow('KOONEXIA_WHATSAPP_LANGUAGE must be a template language');
    });

    it('is accepted in production with a live key, where it really sends', () => {
      expect(
        validateEnvironment({ ...koonexia, NODE_ENV: 'production' })
          .SMS_PROVIDER,
      ).toBe('koonexia');
    });

    it('refuses a sandbox key in production: nobody would get a code', () => {
      expect(() =>
        validateEnvironment({
          ...koonexia,
          KOONEXIA_API_KEY: 'sk_test_abc123',
          NODE_ENV: 'production',
        }),
      ).toThrow('KOONEXIA_API_KEY is a sandbox key');
      expect(
        validateEnvironment({ ...koonexia, KOONEXIA_API_KEY: 'sk_test_abc123' })
          .KOONEXIA_API_KEY,
      ).toBe('sk_test_abc123');
    });

    it('requires a Koonexia key, without repeating a wrong one', () => {
      expect(() =>
        validateEnvironment({ ...koonexia, KOONEXIA_API_KEY: ' ' }),
      ).toThrow('KOONEXIA_API_KEY is required when SMS_PROVIDER=koonexia');
      const run = () =>
        validateEnvironment({ ...koonexia, KOONEXIA_API_KEY: 'secret42only' });
      expect(run).toThrow('KOONEXIA_API_KEY must be a Koonexia key');
      expect(run).not.toThrow('secret42');
    });

    it('checks the sender: 32 characters at most', () => {
      expect(() =>
        validateEnvironment({ ...koonexia, KOONEXIA_SENDER: 'x'.repeat(33) }),
      ).toThrow('KOONEXIA_SENDER must be 32 characters at most');
    });

    it('says AfricaSMS was replaced, and what to set instead', () => {
      expect(() =>
        validateEnvironment({ ...validEnvironment, SMS_PROVIDER: 'africasms' }),
      ).toThrow(
        'AfricaSMS was replaced by Koonexia, set SMS_PROVIDER=koonexia',
      );
    });

    it('asks nothing of Koonexia for another provider', () => {
      expect(() =>
        validateEnvironment({
          ...validEnvironment,
          KOONEXIA_SENDER: 'x'.repeat(40),
        }),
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
          SMS_PROVIDER: 'koonexia',
          KOONEXIA_API_KEY: 'sk_live_abc123',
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
    ).toThrow('SMS_PROVIDER must be one of: console, koonexia');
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

describe('Kondjigbale, the on-duty pharmacies', () => {
  const validEnvironment = {
    DATABASE_URL: 'postgres://u:p@localhost:5432/db',
    WEB_ORIGIN: 'http://localhost:3000',
    OTP_SECRET: 'x'.repeat(32),
  };

  const kondjigbale = {
    ...validEnvironment,
    KONDJIGBALE_API_KEY: 'key-1',
    KONDJIGBALE_ACCESS_TOKEN: 'token-2',
    KONDJIGBALE_CHANNEL: 'channel-3',
    KONDJIGBALE_USER_KEY: 'user-4',
    KONDJIGBALE_CLIENT_PHONE: '+22890000000',
  };

  it('is off without any key', () => {
    expect(validateEnvironment(validEnvironment).KONDJIGBALE).toBeNull();
  });

  it('reads the keys together', () => {
    expect(validateEnvironment(kondjigbale).KONDJIGBALE).toEqual({
      url: 'https://api-dev.kondjigbale.com/',
      apiKey: 'key-1',
      accessToken: 'token-2',
      channel: 'channel-3',
      userKey: 'user-4',
      clientPhone: '+22890000000',
    });
  });

  it('names the missing ones, and never shows a key', () => {
    const run = () =>
      validateEnvironment({ ...kondjigbale, KONDJIGBALE_CHANNEL: '' });
    expect(run).toThrow('KONDJIGBALE_CHANNEL missing');
    expect(run).not.toThrow(/key-1|token-2|user-4/);
  });

  it('refuses plain http, where the keys would be read', () => {
    expect(() =>
      validateEnvironment({
        ...kondjigbale,
        KONDJIGBALE_URL: 'http://api.kondjigbale.com',
      }),
    ).toThrow('KONDJIGBALE_URL must be an https:// address');
  });
});
