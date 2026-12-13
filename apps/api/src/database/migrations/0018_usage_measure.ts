import { Kysely, sql } from 'kysely';

/*
 * The anonymous measure of use (ADR-104): what is searched, what finds
 * nothing, which contacts are tapped, and whether visitors come back from one
 * week to the next. Nothing that tells who: no account, no address (IP), no
 * position, only the day. The words searched are masked (no digit) and cut to
 * 100 characters; after 90 days only their weekly totals remain
 * (usage_query_weeks), the text of the events is erased.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  usage_events: 'SELECT, INSERT, UPDATE',
  usage_query_weeks: 'SELECT, INSERT, UPDATE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE usage_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      type text NOT NULL CHECK (type IN ('SEARCH', 'CONTACT_CLICK', 'VISIT')),
      -- The day only, in Lomé (UTC): never the time.
      occurred_on date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
      category_slug text,
      commune_slug text,
      establishment_id uuid REFERENCES establishments (id) ON DELETE SET NULL,
      query_text text CHECK (
        char_length(query_text) BETWEEN 1 AND 100 AND query_text !~ '[0-9]'
      ),
      result_count integer CHECK (result_count >= 0),
      contact_channel text CHECK (
        contact_channel IN ('PHONE', 'WHATSAPP', 'DIRECTIONS', 'WEBSITE')
      ),
      returning_weekly boolean,
      source text CHECK (source IN ('QR', 'WHATSAPP', 'SEARCH_ENGINE')),
      CONSTRAINT usage_event_shape CHECK (
        CASE type
          WHEN 'SEARCH' THEN result_count IS NOT NULL
            AND contact_channel IS NULL AND returning_weekly IS NULL
            AND source IS NULL AND establishment_id IS NULL
          WHEN 'CONTACT_CLICK' THEN contact_channel IS NOT NULL
            AND query_text IS NULL AND result_count IS NULL
            AND returning_weekly IS NULL AND source IS NULL
          ELSE returning_weekly IS NOT NULL
            AND query_text IS NULL AND result_count IS NULL
            AND contact_channel IS NULL AND establishment_id IS NULL
            AND category_slug IS NULL AND commune_slug IS NULL
        END
      )
    );
    CREATE INDEX usage_events_type_day_idx ON usage_events (type, occurred_on);
    GRANT SELECT, INSERT, UPDATE ON usage_events TO cornergood_app;

    -- The words searched, week by week, once their events lost the text.
    CREATE TABLE usage_query_weeks (
      week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
      query_text text NOT NULL CHECK (char_length(query_text) BETWEEN 1 AND 100),
      searches integer NOT NULL CHECK (searches > 0),
      zero_results integer NOT NULL CHECK (zero_results BETWEEN 0 AND searches),
      PRIMARY KEY (week_start, query_text)
    );
    GRANT SELECT, INSERT, UPDATE ON usage_query_weeks TO cornergood_app;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TABLE usage_query_weeks;
    DROP TABLE usage_events;
  `.execute(db);
}
