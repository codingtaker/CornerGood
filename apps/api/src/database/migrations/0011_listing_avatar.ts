import { Kysely, sql } from 'kysely';

/*
 * The icon beside a listing's name, chosen by its professional:
 * - NULL: automatic, the drawing of its category (what a new listing gets);
 * - 'art:<key>': one of the CornerGood drawings (listings/avatar.ts);
 * - 'photo': its cover photo;
 * - 'image': an image imported for the icon alone.
 * A photo or an image is shown publicly only once a moderator approved it.
 * Only the shape is checked here; the API checks the drawing exists.
 *
 * The imported image is a media row of kind ICON: cleaned, stored and
 * moderated like the photos, but out of the gallery and of the six-photo
 * limit, never the cover, and one per listing.
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE establishments
      ADD COLUMN avatar text,
      ADD CONSTRAINT establishment_avatar_shape CHECK (
        avatar IS NULL OR avatar IN ('photo', 'image')
        OR avatar ~ '^art:[a-z]{1,30}$'
      );

    ALTER TABLE media
      ADD COLUMN kind text NOT NULL DEFAULT 'PHOTO',
      ADD CONSTRAINT media_kind_known CHECK (kind IN ('PHOTO', 'ICON')),
      ADD CONSTRAINT icon_is_never_cover CHECK (kind = 'PHOTO' OR NOT is_cover);

    CREATE UNIQUE INDEX one_icon_per_listing
      ON media (establishment_id) WHERE kind = 'ICON';
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    -- The files of the imported icons stay on disk: down is for development.
    DELETE FROM media WHERE kind = 'ICON';
    DROP INDEX IF EXISTS one_icon_per_listing;
    ALTER TABLE media
      DROP CONSTRAINT icon_is_never_cover,
      DROP CONSTRAINT media_kind_known,
      DROP COLUMN kind;
    ALTER TABLE establishments
      DROP CONSTRAINT establishment_avatar_shape,
      DROP COLUMN avatar;
  `.execute(db);
}
