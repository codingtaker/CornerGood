import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { KYSELY } from '../database/database.module';
import { Database, WeeklyStatus } from '../database/database.types';
import { SearchService, type SearchResult } from '../search/search.service';
import { mondayOf, sundayOf, type WeeklyEditionInput } from './weekly-input';

/** How far back « Nouveaux venus » looks. */
export const NEWCOMER_DAYS = 7;
const NEWCOMER_COUNT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface WeeklyNews {
  title: string;
  body: string | null;
  sourceLabel: string;
  sourceUrl: string;
}

/** The public page « Cette semaine » (ADR-106). */
export interface WeeklyPage {
  week: { start: string; end: string };
  /** null until the administrator publishes this week's edition. */
  edition: {
    intro: string | null;
    publishedAt: string;
    discoveries: (SearchResult & { note: string | null })[];
    news: WeeklyNews[];
  } | null;
  /** Published in the last 7 days, newest first; computed, never edited. */
  newcomers: SearchResult[];
}

/** An edition as the back-office edits it. */
export interface WeeklyEdition {
  weekStart: string;
  weekEnd: string;
  /** null: nothing written for this week yet. */
  status: WeeklyStatus | null;
  intro: string | null;
  publishedAt: string | null;
  discoveries: {
    id: string;
    slug: string;
    name: string;
    note: string | null;
  }[];
  news: WeeklyNews[];
}

@Injectable()
export class WeeklyService {
  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    private readonly search: SearchService,
  ) {}

  /** The clock; tests set it to read a chosen week. */
  now: () => Date = () => new Date();

  private async edition(weekStart: string) {
    return this.db
      .selectFrom('weekly_editions')
      .select([
        'id',
        'status',
        'intro',
        sql<
          string | null
        >`to_char(published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`.as(
          'published_at',
        ),
      ])
      .where('week_start', '=', weekStart)
      .executeTakeFirst();
  }

  private async children(editionId: string) {
    const [discoveries, news] = await Promise.all([
      this.db
        .selectFrom('weekly_discoveries as d')
        .innerJoin('establishments as e', 'e.id', 'd.establishment_id')
        .select(['e.id', 'e.slug', 'e.name', 'd.note'])
        .where('d.edition_id', '=', editionId)
        .orderBy('d.position')
        .execute(),
      this.db
        .selectFrom('weekly_news')
        .select(['title', 'body', 'source_label', 'source_url'])
        .where('edition_id', '=', editionId)
        .orderBy('position')
        .execute(),
    ]);
    return {
      discoveries,
      news: news.map((item) => ({
        title: item.title,
        body: item.body,
        sourceLabel: item.source_label,
        sourceUrl: item.source_url,
      })),
    };
  }

  /** This week, for everyone: only a published edition is shown. */
  async page(): Promise<WeeklyPage> {
    const now = this.now();
    const start = mondayOf(now);
    const [edition, newcomers] = await Promise.all([
      this.edition(start),
      this.search.cards(
        { publishedSince: new Date(now.getTime() - NEWCOMER_DAYS * DAY_MS) },
        NEWCOMER_COUNT,
      ),
    ]);
    let published: WeeklyPage['edition'] = null;
    if (edition?.status === 'PUBLISHED' && edition.published_at) {
      const { discoveries, news } = await this.children(edition.id);
      // A listing no longer published simply drops out.
      const cards = await this.search.cards(
        { ids: discoveries.map((item) => item.id) },
        discoveries.length || 1,
      );
      const notes = new Map(discoveries.map((item) => [item.slug, item.note]));
      published = {
        intro: edition.intro,
        publishedAt: edition.published_at,
        discoveries: cards.map((card) => ({
          ...card,
          note: notes.get(card.slug) ?? null,
        })),
        news,
      };
    }
    return {
      week: { start, end: sundayOf(start) },
      edition: published,
      newcomers,
    };
  }

  /** The week the back-office opens by default: the current one. */
  currentWeek(): string {
    return mondayOf(this.now());
  }

  async get(weekStart: string): Promise<WeeklyEdition> {
    const edition = await this.edition(weekStart);
    const empty: WeeklyEdition = {
      weekStart,
      weekEnd: sundayOf(weekStart),
      status: null,
      intro: null,
      publishedAt: null,
      discoveries: [],
      news: [],
    };
    if (!edition) return empty;
    const { discoveries, news } = await this.children(edition.id);
    return {
      ...empty,
      status: edition.status,
      intro: edition.intro,
      publishedAt: edition.published_at,
      discoveries,
      news,
    };
  }

  /** Writes the week; a published edition stays published, changed. */
  async save(
    weekStart: string,
    input: WeeklyEditionInput,
  ): Promise<WeeklyEdition> {
    await this.db.transaction().execute(async (trx) => {
      const listings =
        input.discoveries.length === 0
          ? []
          : await trx
              .selectFrom('establishments')
              .select('id')
              .where(
                'id',
                'in',
                input.discoveries.map((item) => item.id),
              )
              .where('publication_status', '=', 'PUBLISHED')
              .execute();
      if (listings.length !== input.discoveries.length) {
        throw new BadRequestException({
          message: 'Vérifiez les champs indiqués.',
          fields: {
            discoveries: 'Choisissez des fiches publiées, chacune une fois.',
          },
        });
      }

      const { id } = await trx
        .insertInto('weekly_editions')
        .values({ week_start: weekStart, intro: input.intro })
        .onConflict((oc) =>
          oc.column('week_start').doUpdateSet({
            intro: input.intro,
            updated_at: sql`now()`,
          }),
        )
        .returning('id')
        .executeTakeFirstOrThrow();

      await trx
        .deleteFrom('weekly_discoveries')
        .where('edition_id', '=', id)
        .execute();
      await trx
        .deleteFrom('weekly_news')
        .where('edition_id', '=', id)
        .execute();
      if (input.discoveries.length > 0) {
        await trx
          .insertInto('weekly_discoveries')
          .values(
            input.discoveries.map((item, index) => ({
              edition_id: id,
              establishment_id: item.id,
              position: index + 1,
              note: item.note,
            })),
          )
          .execute();
      }
      if (input.news.length > 0) {
        await trx
          .insertInto('weekly_news')
          .values(
            input.news.map((item, index) => ({
              edition_id: id,
              position: index + 1,
              title: item.title,
              body: item.body,
              source_label: item.sourceLabel,
              source_url: item.sourceUrl,
            })),
          )
          .execute();
      }
    });
    return this.get(weekStart);
  }

  async publish(weekStart: string, userId: string): Promise<WeeklyEdition> {
    const edition = await this.get(weekStart);
    if (edition.status === null) {
      throw new NotFoundException({
        message: 'Rien n’est écrit pour cette semaine.',
      });
    }
    if (
      !edition.intro &&
      edition.discoveries.length === 0 &&
      edition.news.length === 0
    ) {
      throw new BadRequestException({
        message:
          'Ajoutez au moins une fiche, une actualité ou une introduction.',
      });
    }
    await this.db
      .updateTable('weekly_editions')
      .set({
        status: 'PUBLISHED',
        published_by: userId,
        published_at: sql`coalesce(published_at, now())`,
        updated_at: sql`now()`,
      })
      .where('week_start', '=', weekStart)
      .execute();
    return this.get(weekStart);
  }

  async unpublish(weekStart: string): Promise<WeeklyEdition> {
    const result = await this.db
      .updateTable('weekly_editions')
      .set({ status: 'DRAFT', published_at: null, updated_at: sql`now()` })
      .where('week_start', '=', weekStart)
      .executeTakeFirst();
    if (Number(result.numUpdatedRows) === 0) {
      throw new NotFoundException({
        message: 'Rien n’est écrit pour cette semaine.',
      });
    }
    return this.get(weekStart);
  }
}
