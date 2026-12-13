import { Kysely, sql } from 'kysely';

/*
 * Where a visit comes from (ADR-105): « a link shared on WhatsApp » becomes
 * « a shared link ». The share button opens the phone's menu (WhatsApp, SMS,
 * Facebook…) and the site cannot tell which app was chosen, so SHARE says
 * what is known. Visits already counted as WHATSAPP were shared links too.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE usage_events DROP CONSTRAINT usage_events_source_check;
    UPDATE usage_events SET source = 'SHARE' WHERE source = 'WHATSAPP';
    ALTER TABLE usage_events ADD CONSTRAINT usage_events_source_check
      CHECK (source IN ('QR', 'SHARE', 'SEARCH_ENGINE'));
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE usage_events DROP CONSTRAINT usage_events_source_check;
    UPDATE usage_events SET source = 'WHATSAPP' WHERE source = 'SHARE';
    ALTER TABLE usage_events ADD CONSTRAINT usage_events_source_check
      CHECK (source IN ('QR', 'WHATSAPP', 'SEARCH_ENGINE'));
  `.execute(db);
}
