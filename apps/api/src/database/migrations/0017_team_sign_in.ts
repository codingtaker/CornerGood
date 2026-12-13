import { Kysely, sql } from 'kysely';

/*
 * Sign-in of the team in four elements (ADR-101): e-mail, phone and password
 * open a waiting step (team_sign_in_steps), then a code received by e-mail or
 * SMS (otp_codes, purpose TEAM_SIGN_IN) opens the session. Only a session
 * opened this way (team_verified) lets a team member in; the sessions the
 * team had before are closed here, so everyone signs in once the new way.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  team_sign_in_steps: 'SELECT, INSERT, DELETE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE team_sign_in_steps (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
      -- SHA-256 of the cookie value: the token itself is never stored.
      token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      CONSTRAINT team_step_expires_after_creation CHECK (expires_at > created_at)
    );
    CREATE INDEX team_sign_in_steps_user_idx ON team_sign_in_steps (user_id);
    CREATE INDEX team_sign_in_steps_expires_at_idx
      ON team_sign_in_steps (expires_at);
    GRANT SELECT, INSERT, DELETE ON team_sign_in_steps TO cornergood_app;

    ALTER TABLE otp_codes DROP CONSTRAINT otp_codes_purpose_check;
    ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_purpose_check
      CHECK (purpose IN ('LOGIN_UNLOCK', 'PASSWORD_RESET', 'TEAM_SIGN_IN'));

    ALTER TABLE sessions
      ADD COLUMN team_verified boolean NOT NULL DEFAULT false;

    DELETE FROM sessions
      WHERE user_id IN (SELECT id FROM users WHERE role <> 'PROFESSIONAL');
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE sessions DROP COLUMN team_verified;
    DELETE FROM otp_codes WHERE purpose = 'TEAM_SIGN_IN';
    ALTER TABLE otp_codes DROP CONSTRAINT otp_codes_purpose_check;
    ALTER TABLE otp_codes ADD CONSTRAINT otp_codes_purpose_check
      CHECK (purpose IN ('LOGIN_UNLOCK', 'PASSWORD_RESET'));
    DROP TABLE team_sign_in_steps;
  `.execute(db);
}
