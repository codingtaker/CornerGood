import { Kysely, sql } from 'kysely';

/*
 * A photo and a section for each news item of « Cette semaine » (ADR-107).
 * The administrator sends the photo first and gets its id; the news item
 * then points to it. A photo outlives the rows of a week, which are written
 * again on every save, and is shown to everyone only while a published
 * news item points to it.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  weekly_photos: 'SELECT, INSERT, DELETE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE weekly_photos (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      storage_key text NOT NULL UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    GRANT SELECT, INSERT, DELETE ON weekly_photos TO cornergood_app;

    ALTER TABLE weekly_news
      ADD COLUMN photo_id uuid REFERENCES weekly_photos (id) ON DELETE SET NULL,
      ADD COLUMN section text CHECK (char_length(section) BETWEEN 1 AND 30);
    CREATE INDEX weekly_news_photo_id_idx ON weekly_news (photo_id);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE weekly_news DROP COLUMN section, DROP COLUMN photo_id;
    DROP TABLE weekly_photos;
  `.execute(db);
}
