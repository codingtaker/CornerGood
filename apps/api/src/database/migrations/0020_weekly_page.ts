import { Kysely, sql } from 'kysely';

/*
 * The page « Cette semaine » (ADR-106): one edition a week for the whole of
 * Grand Lomé, written by the administrator and shown only once published.
 * Its discoveries are published listings chosen by hand, never paid for; its
 * news are short texts that always name and link their source.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  weekly_editions: 'SELECT, INSERT, UPDATE, DELETE',
  weekly_discoveries: 'SELECT, INSERT, UPDATE, DELETE',
  weekly_news: 'SELECT, INSERT, UPDATE, DELETE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE weekly_editions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      week_start date NOT NULL UNIQUE CHECK (extract(isodow FROM week_start) = 1),
      status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
      intro text CHECK (char_length(intro) BETWEEN 1 AND 280),
      published_by uuid REFERENCES users (id) ON DELETE SET NULL,
      published_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK ((status = 'PUBLISHED') = (published_at IS NOT NULL))
    );
    GRANT SELECT, INSERT, UPDATE, DELETE ON weekly_editions TO cornergood_app;

    CREATE TABLE weekly_discoveries (
      edition_id uuid NOT NULL REFERENCES weekly_editions (id) ON DELETE CASCADE,
      establishment_id uuid NOT NULL REFERENCES establishments (id) ON DELETE CASCADE,
      position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
      note text CHECK (char_length(note) BETWEEN 1 AND 140),
      PRIMARY KEY (edition_id, establishment_id),
      UNIQUE (edition_id, position)
    );
    GRANT SELECT, INSERT, UPDATE, DELETE ON weekly_discoveries TO cornergood_app;

    CREATE TABLE weekly_news (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      edition_id uuid NOT NULL REFERENCES weekly_editions (id) ON DELETE CASCADE,
      position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
      title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
      body text CHECK (char_length(body) BETWEEN 1 AND 400),
      source_label text NOT NULL CHECK (char_length(source_label) BETWEEN 1 AND 80),
      source_url text NOT NULL CHECK (source_url ~ '^https?://' AND char_length(source_url) <= 500),
      UNIQUE (edition_id, position)
    );
    GRANT SELECT, INSERT, UPDATE, DELETE ON weekly_news TO cornergood_app;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TABLE weekly_news;
    DROP TABLE weekly_discoveries;
    DROP TABLE weekly_editions;
  `.execute(db);
}
