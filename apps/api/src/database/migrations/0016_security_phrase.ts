import { Kysely, sql } from 'kysely';

/*
 * The secret phrase of each team member (ADR-100): it opens every security
 * message, so that a message without it is known to be false. Kept sealed
 * (AES-256-GCM, key derived from OTP_SECRET), never as plain text: it must be
 * written back into the messages, so it cannot be a one-way hash like the
 * password. A deleted account keeps none.
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE users
      ADD COLUMN security_phrase_sealed bytea,
      ADD COLUMN security_phrase_set_at timestamptz,
      ADD CONSTRAINT security_phrase_with_date CHECK (
        (security_phrase_sealed IS NULL) = (security_phrase_set_at IS NULL)
      ),
      ADD CONSTRAINT deleted_account_has_no_phrase CHECK (
        deleted_at IS NULL OR security_phrase_sealed IS NULL
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE users
      DROP CONSTRAINT deleted_account_has_no_phrase,
      DROP CONSTRAINT security_phrase_with_date,
      DROP COLUMN security_phrase_set_at,
      DROP COLUMN security_phrase_sealed;
  `.execute(db);
}
