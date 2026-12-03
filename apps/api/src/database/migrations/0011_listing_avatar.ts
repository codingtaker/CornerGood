import { Kysely, sql } from 'kysely';

/*
 * The icon beside a listing's name, chosen by its professional:
 * - NULL: automatic, the drawing of its category (what a new listing gets);
 * - 'art:<key>': one of the CornerGood drawings (listings/avatar.ts);
 * - 'photo': its cover photo, shown publicly once the photo is approved.
 * Only the shape is checked here; the API checks the drawing exists.
 */

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE establishments
      ADD COLUMN avatar text,
      ADD CONSTRAINT establishment_avatar_shape CHECK (
        avatar IS NULL OR avatar = 'photo' OR avatar ~ '^art:[a-z]{1,30}$'
      );
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE establishments
      DROP CONSTRAINT establishment_avatar_shape,
      DROP COLUMN avatar;
  `.execute(db);
}
