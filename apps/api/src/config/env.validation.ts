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
  /** AfricaSMS key, "key_id:key_secret" (ADR-082); "" with console. */
  AFRICASMS_API_KEY: string;
  /** Name the SMS come from, approved by AfricaSMS: 11 characters at most. */
  AFRICASMS_SENDER: string;
  /** Who sends the e-mails. "console" writes them in the logs. */
  MAIL_PROVIDER: MailProviderName;
  /** Resend API key (re_...); "" with console. */
  RESEND_API_KEY: string;
  /** The sender of the e-mails, e.g. "CornerGood <alertes@example.org>". */
  MAIL_FROM: string;
  /** Folder of the photos (ADR-029), never served as is. */
  MEDIA_DIR: string;
  /**
   * The anonymous measure of use (ADR-104): "on" records it, "off" (the
   * default) records nothing, until the IPDCP declaration mentions it.
   */
  USAGE_TRACKING: UsageTracking;
}

export const USAGE_TRACKING_VALUES = ['off', 'on'] as const;
export type UsageTracking = (typeof USAGE_TRACKING_VALUES)[number];

/** Add a provider here and in sms/sms.module.ts. */
export const SMS_PROVIDERS = ['console', 'africasms'] as const;
export type SmsProviderName = (typeof SMS_PROVIDERS)[number];

/** Add a provider here and in mail/mail.module.ts. */
export const MAIL_PROVIDERS = ['console', 'resend'] as const;
export type MailProviderName = (typeof MAIL_PROVIDERS)[number];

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

  // AfricaSMS (ADR-082). The key is never written in an error message.
  const africaSmsApiKey = readOptional(rawEnvironment, 'AFRICASMS_API_KEY');
  const africaSmsSender =
    readOptional(rawEnvironment, 'AFRICASMS_SENDER') || 'CornerGood';
  if (smsProvider === 'africasms') {
    if (africaSmsApiKey === '') {
      errors.push('AFRICASMS_API_KEY is required when SMS_PROVIDER=africasms');
    } else if (!/^[^\s:]+:[^\s:]+$/.test(africaSmsApiKey)) {
      // The provider's header: Bearer {key_id}:{key_secret}.
      errors.push(
        'AFRICASMS_API_KEY must be the key id and its secret joined by a colon (key_id:key_secret)',
      );
    }
    if (!/^[A-Za-z0-9 ]{1,11}$/.test(africaSmsSender)) {
      errors.push(
        'AFRICASMS_SENDER must be 1 to 11 letters, digits or spaces (e.g. CornerGood)',
      );
    }
  }

  // E-mails (ADR-082): the team's alerts. Nothing secret in them, so the
  // console is allowed everywhere; it only means nobody gets them.
  const mailProvider =
    readOptional(rawEnvironment, 'MAIL_PROVIDER') || 'console';
  if (!(MAIL_PROVIDERS as readonly string[]).includes(mailProvider)) {
    errors.push(`MAIL_PROVIDER must be one of: ${MAIL_PROVIDERS.join(', ')}`);
  }
  const resendApiKey = readOptional(rawEnvironment, 'RESEND_API_KEY');
  const mailFrom =
    readOptional(rawEnvironment, 'MAIL_FROM') ||
    'CornerGood <onboarding@resend.dev>';
  if (mailProvider === 'resend') {
    if (resendApiKey === '') {
      errors.push('RESEND_API_KEY is required when MAIL_PROVIDER=resend');
    } else if (!/^re_\S+$/.test(resendApiKey)) {
      errors.push('RESEND_API_KEY must start with re_');
    }
  }
  if (!/^([^<>]+<)?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/.test(mailFrom)) {
    errors.push(
      'MAIL_FROM must be an address, or a name and <address> (e.g. CornerGood <alertes@example.org>)',
    );
  }

  // From apps/api, where the API runs: the git-ignored folder of the repository.
  const mediaDir =
    typeof rawEnvironment.MEDIA_DIR === 'string' &&
    rawEnvironment.MEDIA_DIR.trim() !== ''
      ? rawEnvironment.MEDIA_DIR.trim()
      : '../../var/media';

  const usageTracking =
    readOptional(rawEnvironment, 'USAGE_TRACKING').toLowerCase() || 'off';
  if (!(USAGE_TRACKING_VALUES as readonly string[]).includes(usageTracking)) {
    errors.push('USAGE_TRACKING must be on or off');
  }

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
    AFRICASMS_API_KEY: africaSmsApiKey,
    AFRICASMS_SENDER: africaSmsSender,
    MAIL_PROVIDER: mailProvider as MailProviderName,
    RESEND_API_KEY: resendApiKey,
    MAIL_FROM: mailFrom,
    MEDIA_DIR: mediaDir,
    USAGE_TRACKING: usageTracking as UsageTracking,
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

function readOptional(
  rawEnvironment: Record<string, unknown>,
  key: string,
): string {
  const value = rawEnvironment[key];
  return typeof value === 'string' ? value.trim() : '';
}
