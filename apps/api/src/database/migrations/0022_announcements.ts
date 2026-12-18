import { Kysely, sql } from 'kysely';

/*
 * Announcements (ADR-108): short messages the administrator sends to every
 * user, visitor or professional, such as an outage or an update. They show
 * under the bell of the home page and of the professional space; a visitor
 * has no account, so what is read is kept on the phone, not here.
 */

export const APP_ROLE_GRANTS: Readonly<Record<string, string>> = {
  announcements: 'SELECT, INSERT, DELETE',
};

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE announcements (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
      body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
      link_url text CHECK (link_url ~ '^https://' AND char_length(link_url) <= 500),
      published_by uuid REFERENCES users (id) ON DELETE SET NULL,
      published_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX announcements_published_at ON announcements (published_at DESC);
    GRANT SELECT, INSERT, DELETE ON announcements TO cornergood_app;
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE announcements;`.execute(db);
}
