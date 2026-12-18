import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Kysely } from 'kysely';
import { KYSELY } from '../database/database.module';
import { Database } from '../database/database.types';
import type { AnnouncementInput } from './announcement-input';

/** How many announcements the bell lists, newest first. */
export const SHOWN_ANNOUNCEMENTS = 20;

export interface Announcement {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  publishedAt: string;
}

/** The messages to every user, under the bell (ADR-108). */
@Injectable()
export class AnnouncementsService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  async list(): Promise<Announcement[]> {
    const rows = await this.db
      .selectFrom('announcements')
      .select(['id', 'title', 'body', 'link_url', 'published_at'])
      .orderBy('published_at', 'desc')
      .orderBy('id')
      .limit(SHOWN_ANNOUNCEMENTS)
      .execute();
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      linkUrl: row.link_url,
      publishedAt: row.published_at.toISOString(),
    }));
  }

  async publish(input: AnnouncementInput, by: string): Promise<Announcement> {
    const row = await this.db
      .insertInto('announcements')
      .values({
        title: input.title,
        body: input.body,
        link_url: input.linkUrl,
        published_by: by,
      })
      .returning(['id', 'title', 'body', 'link_url', 'published_at'])
      .executeTakeFirstOrThrow();
    return {
      id: row.id,
      title: row.title,
      body: row.body,
      linkUrl: row.link_url,
      publishedAt: row.published_at.toISOString(),
    };
  }

  /** Taken back: gone from every bell at the next reading. */
  async remove(id: string): Promise<void> {
    const result = await this.db
      .deleteFrom('announcements')
      .where('id', '=', id)
      .executeTakeFirst();
    if (result.numDeletedRows === 0n) throw new NotFoundException();
  }
}
