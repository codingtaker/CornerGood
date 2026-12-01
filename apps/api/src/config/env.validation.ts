export interface AppEnvironment {
  DATABASE_URL: string;
  API_PORT: number;
  WEB_ORIGIN: string;
  /** "production" makes the session cookie Secure (HTTPS only). */
  NODE_ENV: string;
  /**
   * Proxies allowed to tell the client's address (X-Forwarded-For), as Express
   * "trust proxy" accepts it: "loopback" (the default, the web app on the same
   * machine), addresses or subnets, or a number of hops. Never "true": anyone
   * could then forge their address and escape the sign-in limits.
   */
  TRUST_PROXY: string | number;
  /** Key of the HMAC that stores one-time codes (32 characters or more). */
  OTP_SECRET: string;
  /** Who sends the SMS. "console" (development only) writes them in the logs. */
  SMS_PROVIDER: SmsProviderName;
  /** Brevo API key (xkeysib-...); "" for another provider. */
  BREVO_API_KEY: string;
  /** Name the SMS come from with Brevo: 1 to 11 letters or digits. */
  BREVO_SENDER: string;
  /** eSMS Africa key (esms_live_... or esms_test_...); "" for another provider. */
  ESMS_API_KEY: string;
  /** Name the SMS come from, registered with eSMS Africa for Togo. */
  ESMS_SENDER_ID: string;
  /** Folder of the photos (ADR-029), never served as is. */
  MEDIA_DIR: string;
}

/** Add a provider here and in sms/sms.module.ts. */
export const SMS_PROVIDERS = ['console', 'brevo', 'esmsafrica'] as const;
export type SmsProviderName = (typeof SMS_PROVIDERS)[number];

/**
 * Fails fast at startup when a required variable is missing or malformed,
 * instead of failing later on the first request that needs it.
 */
export function validateEnvironment(
  rawEnvironment: Record<string, unknown>,
): AppEnvironment {
  const errors: string[] = [];

  const databaseUrl = readString(rawEnvironment, 'DATABASE_URL', errors);
  if (databaseUrl && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL must start with postgres:// or postgresql://');
  }

  const webOrigin = readString(rawEnvironment, 'WEB_ORIGIN', errors);

  const apiPort = Number(rawEnvironment.API_PORT ?? 3001);
  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
    errors.push('API_PORT must be an integer between 1 and 65535');
  }

  const rawTrustProxy =
    typeof rawEnvironment.TRUST_PROXY === 'string' &&
    rawEnvironment.TRUST_PROXY.trim() !== ''
      ? rawEnvironment.TRUST_PROXY.trim()
      : 'loopback';
  if (/^(true|\*)$/i.test(rawTrustProxy)) {
    errors.push(
      'TRUST_PROXY must name the proxies (e.g. loopback, 10.0.0.0/8) or a hop count, not "true"',
    );
  }
  const trustProxy = /^\d+$/.test(rawTrustProxy)
    ? Number(rawTrustProxy)
    : rawTrustProxy;

  const nodeEnv =
    typeof rawEnvironment.NODE_ENV === 'string'
      ? rawEnvironment.NODE_ENV
      : 'development';

  const otpSecret = readString(rawEnvironment, 'OTP_SECRET', errors);
  if (otpSecret && otpSecret.length < 32) {
    errors.push('OTP_SECRET must be at least 32 characters long');
  }

  const smsProvider =
    typeof rawEnvironment.SMS_PROVIDER === 'string' &&
    rawEnvironment.SMS_PROVIDER.trim() !== ''
      ? rawEnvironment.SMS_PROVIDER.trim()
      : 'console';
  if (!(SMS_PROVIDERS as readonly string[]).includes(smsProvider)) {
    errors.push(`SMS_PROVIDER must be one of: ${SMS_PROVIDERS.join(', ')}`);
  }
  // The console provider writes the codes in the logs: never in production.
  if (smsProvider === 'console' && nodeEnv === 'production') {
    errors.push(
      'SMS_PROVIDER=console writes one-time codes in the logs: choose a real provider in production',
    );
  }

  // Brevo (ADR-057), used first. The key is never written in an error.
  const brevoApiKey =
    typeof rawEnvironment.BREVO_API_KEY === 'string'
      ? rawEnvironment.BREVO_API_KEY.trim()
      : '';
  const brevoSender =
    typeof rawEnvironment.BREVO_SENDER === 'string' &&
    rawEnvironment.BREVO_SENDER.trim() !== ''
      ? rawEnvironment.BREVO_SENDER.trim()
      : 'CornerGood';
  if (smsProvider === 'brevo') {
    if (brevoApiKey === '') {
      errors.push('BREVO_API_KEY is required when SMS_PROVIDER=brevo');
    } else if (!brevoApiKey.startsWith('xkeysib-')) {
      // Brevo's other keys (SMTP, MCP) do not open the SMS API.
      errors.push(
        'BREVO_API_KEY must be an API v3 key, starting with xkeysib- (not an SMTP or MCP key)',
      );
    }
    // Brevo's rule for a named sender: letters and digits, 11 at most.
    if (!/^[A-Za-z0-9]{1,11}$/.test(brevoSender)) {
      errors.push(
        'BREVO_SENDER must be 1 to 11 letters or digits (e.g. CornerGood)',
      );
    }
  }

  // eSMS Africa (ADR-057). The key is never written in an error message.
  const esmsApiKey =
    typeof rawEnvironment.ESMS_API_KEY === 'string'
      ? rawEnvironment.ESMS_API_KEY.trim()
      : '';
  const esmsSenderId =
    typeof rawEnvironment.ESMS_SENDER_ID === 'string' &&
    rawEnvironment.ESMS_SENDER_ID.trim() !== ''
      ? rawEnvironment.ESMS_SENDER_ID.trim()
      : 'CornerGood';
  if (smsProvider === 'esmsafrica') {
    if (esmsApiKey === '') {
      errors.push('ESMS_API_KEY is required when SMS_PROVIDER=esmsafrica');
    } else if (!/^esms_(live|test)_\S+$/.test(esmsApiKey)) {
      errors.push('ESMS_API_KEY must start with esms_live_ or esms_test_');
    } else if (
      esmsApiKey.startsWith('esms_test_') &&
      nodeEnv === 'production'
    ) {
      // A test key answers "sent" but reaches no phone: nobody gets a code.
      errors.push(
        'ESMS_API_KEY is a test key, which sends nothing to real phones: use a live key in production',
      );
    }
    // The provider's rule: 3 to 11 letters, digits or hyphens.
    if (!/^[A-Za-z0-9-]{3,11}$/.test(esmsSenderId)) {
      errors.push(
        'ESMS_SENDER_ID must be 3 to 11 letters, digits or hyphens (e.g. CornerGood)',
      );
    }
  }

  // From apps/api, where the API runs: the git-ignored folder of the repository.
  const mediaDir =
    typeof rawEnvironment.MEDIA_DIR === 'string' &&
    rawEnvironment.MEDIA_DIR.trim() !== ''
      ? rawEnvironment.MEDIA_DIR.trim()
      : '../../var/media';

  if (errors.length > 0) {
    throw new Error(`Invalid environment:\n- ${errors.join('\n- ')}`);
  }

  return {
    DATABASE_URL: databaseUrl,
    API_PORT: apiPort,
    WEB_ORIGIN: webOrigin,
    NODE_ENV: nodeEnv,
    TRUST_PROXY: trustProxy,
    OTP_SECRET: otpSecret,
    SMS_PROVIDER: smsProvider as SmsProviderName,
    BREVO_API_KEY: brevoApiKey,
    BREVO_SENDER: brevoSender,
    ESMS_API_KEY: esmsApiKey,
    ESMS_SENDER_ID: esmsSenderId,
    MEDIA_DIR: mediaDir,
  };
}

function readString(
  rawEnvironment: Record<string, unknown>,
  key: string,
  errors: string[],
): string {
  const value = rawEnvironment[key];
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push(`${key} is required`);
    return '';
  }
  return value.trim();
}
