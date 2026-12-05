import { Kysely, sql } from 'kysely';

/*
 * The administrator deactivates or reactivates a professional account
 * (ADR-078). Each change keeps a line here: who, for whom, when and why. Like
 * moderation_log, the table can only grow (SELECT and INSERT for the API, a
 * trigger refuses UPDATE, DELETE and TRUNCATE): it is evidence of an
 * administrative act.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  account_status_log: 'SELECT, INSERT',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE account_status_log (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
      actor_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
      action text NOT NULL CHECK (action IN ('DEACTIVATE', 'REACTIVATE')),
      reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT deactivation_has_reason CHECK (
        action <> 'DEACTIVATE'
        OR (reason IS NOT NULL AND char_length(btrim(reason)) > 0)
      )
    );
    CREATE INDEX account_status_log_user_idx
      ON account_status_log (user_id, created_at);

    CREATE TRIGGER account_status_log_append_only
      BEFORE UPDATE OR DELETE ON account_status_log
      FOR EACH ROW EXECUTE FUNCTION reject_change();
    CREATE TRIGGER account_status_log_no_truncate
      BEFORE TRUNCATE ON account_status_log
      FOR EACH STATEMENT EXECUTE FUNCTION reject_change();

    GRANT SELECT, INSERT ON account_status_log TO cornergood_app;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS account_status_log;`.execute(db);
}
