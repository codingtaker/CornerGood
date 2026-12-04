import { Kysely, sql } from 'kysely';

/*
 * Consent at sign-up (ADR-031, loi n° 2019-014): when a professional accepted
 * the conditions of use and the privacy policy, and which version of them.
 * Accounts created before this migration, and staff accounts created from the
 * command line or by an administrator, have neither.
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE users
      ADD COLUMN terms_accepted_at timestamptz,
      ADD COLUMN terms_version text,
      ADD CONSTRAINT terms_accepted_together CHECK (
        (terms_accepted_at IS NULL) = (terms_version IS NULL)
      ),
      ADD CONSTRAINT terms_version_shape CHECK (
        terms_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE users
      DROP CONSTRAINT terms_version_shape,
      DROP CONSTRAINT terms_accepted_together,
      DROP COLUMN terms_version,
      DROP COLUMN terms_accepted_at;
  `.execute(db);
}
