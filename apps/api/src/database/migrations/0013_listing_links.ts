import { Kysely, sql } from 'kysely';

/*
 * Where else a listing lives on the internet (ADR-069), all optional: its
 * website and its Facebook, Instagram and TikTok pages. One JSON object, the
 * absent networks left out, e.g. {"website": "https://...", "tiktok": "..."}.
 * The API checks and rewrites each address (listings/links.ts); the base only
 * keeps the shape: an object of known keys holding web addresses (http is
 * allowed for a website: some small sites have no certificate).
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE establishments
      ADD COLUMN links jsonb,
      ADD CONSTRAINT establishment_links_shape CHECK (
        links IS NULL OR (
          jsonb_typeof(links) = 'object'
          AND links - ARRAY['website', 'facebook', 'instagram', 'tiktok'] = '{}'::jsonb
          AND NOT jsonb_path_exists(links, '$.* ? (@.type() != "string")')
          AND NOT jsonb_path_exists(links, '$.* ? (!(@ like_regex "^https?://"))')
        )
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE establishments
      DROP CONSTRAINT establishment_links_shape,
      DROP COLUMN links;
  `.execute(db);
}
