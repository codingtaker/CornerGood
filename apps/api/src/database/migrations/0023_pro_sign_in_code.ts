import { Kysely, sql } from 'kysely';

/*
 * A code at the sign-in of a professional on a new device (ADR-121). The
 * right number and password open a waiting step (pro_sign_in_steps), then a
 * code received by SMS or WhatsApp (otp_codes, purpose PRO_SIGN_IN) opens
 * the session and marks the device as known for 30 days (trusted_devices):
 * no code is asked there again until then. Only the SHA-256 of each cookie
 * is stored, as for the sessions.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  pro_sign_in_steps: 'SELECT, INSERT, DELETE',
  trusted_devices: 'SELECT, INSERT, DELETE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE pro_sign_in_steps (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      -- SHA-256 of the cookie value: the token itself is never stored.
      token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      CONSTRAINT pro_step_expires_after_creation CHECK (expires_at > created_at)
    );
    CREATE INDEX pro_sign_in_steps_user_idx ON pro_sign_in_steps (user_id);
    CREATE INDEX pro_sign_in_steps_expires_at_idx
      ON pro_sign_in_steps (expires_at);
    GRANT SELECT, INSERT, DELETE ON pro_sign_in_steps TO cornergood_app;

    CREATE TABLE trusted_devices (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      -- SHA-256 of the cookie value: the token itself is never stored.
      token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      CONSTRAINT trusted_device_expires_after_creation
        CHECK (expires_at > created_at)
    );
    CREATE INDEX trusted_devices_user_idx ON trusted_devices (user_id);
    CREATE INDEX trusted_devices_expires_at_idx ON trusted_devices (expires_at);
    GRANT SELECT, INSERT, DELETE ON trusted_devices TO cornergood_app;

    ALTER TABLE otp_codes DROP CONSTRAINT otp_codes_purpose_check;
    ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_purpose_check
      CHECK (purpose IN (
        'LOGIN_UNLOCK', 'PASSWORD_RESET', 'TEAM_SIGN_IN', 'PRO_SIGN_IN'
      ));
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DELETE FROM otp_codes WHERE purpose = 'PRO_SIGN_IN';
    ALTER TABLE otp_codes DROP CONSTRAINT otp_codes_purpose_check;
    ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_purpose_check
      CHECK (purpose IN ('LOGIN_UNLOCK', 'PASSWORD_RESET', 'TEAM_SIGN_IN'));
    DROP TABLE trusted_devices;
    DROP TABLE pro_sign_in_steps;
  `.execute(db);
}
