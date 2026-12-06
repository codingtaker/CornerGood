import { Kysely, sql } from 'kysely';

/*
 * How the team checked a listing (ADR-080): a visit on the spot or a phone
 * call, kept on the VERIFY and UNVERIFY lines of moderation_log and on no
 * other line. A column rather than words in the note, so the dissertation
 * can count them. The table stays append-only: adding a column changes no
 * line already written.
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE moderation_log
      ADD COLUMN verification_method text,
      ADD CONSTRAINT moderation_log_verification_method CHECK (
        (action IN ('VERIFY', 'UNVERIFY')) = (verification_method IS NOT NULL)
        AND (verification_method IS NULL OR verification_method IN ('VISIT', 'PHONE'))
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE moderation_log
      DROP CONSTRAINT moderation_log_verification_method,
      DROP COLUMN verification_method;
  `.execute(db);
}
