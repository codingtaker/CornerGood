import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kysely, sql } from 'kysely';
import type { AppEnvironment } from '../config/env.validation';
import { KYSELY } from '../database/database.module';
import type {
  ContactChannel,
  Database,
  VisitSource,
} from '../database/database.types';
import type { SearchQuery } from '../search/search-input';
import {
  CONTACT_CHANNELS,
  keptQuery,
  QUERY_TEXT_DAYS,
  VISIT_SOURCES,
  type UsageEventInput,
} from './usage-input';

/** The lengths of the figures offered, in weeks (ADR-104). */
export const USAGE_WEEKS = [4, 12, 52] as const;
export type UsageWeeks = (typeof USAGE_WEEKS)[number];

/** Words shown at most in each list of the figures. */
const TOP = 20;

export interface UsageCount {
  key: string;
  label: string;
  count: number;
}

export interface UsageStatistics {
  /** False while USAGE_TRACKING is off: nothing is recorded. */
  enabled: boolean;
  weeks: UsageWeeks;
  /** The Monday the figures start from, "YYYY-MM-DD". */
  from: string;
  totals: {
    searches: number;
    zeroResults: number;
    contacts: number;
    visits: number;
    returningVisits: number;
  };
  /** One line per week (Monday), oldest first. */
  weekly: {
    week: string;
    searches: number;
    zeroResults: number;
    contacts: number;
    visits: number;
    returningVisits: number;
  }[];
  /** Totals only, never a single search with its day. */
  topQueries: { query: string; count: number }[];
  zeroResultQueries: { query: string; count: number }[];
  contactsByChannel: Record<ContactChannel, number>;
  contactsByCategory: UsageCount[];
  contactsByCommune: UsageCount[];
  visitsBySource: Record<VisitSource | 'OTHER', number>;
}

/**
 * Whether a search counts: the first page of a search for something. Not the
 * map moving (bbox) nor the next pages, which would count the same search
 * again and again.
 */
/** Sent by the web server for the lists its pages ask for (ADR-105). */
export const USAGE_SKIP_HEADER = 'x-cornergood-usage';

export function countsAsSearch(query: SearchQuery): boolean {
  return (
    query.page === 1 &&
    query.bbox === null &&
    (query.words.length > 0 ||
      [query.category, query.service, query.commune, query.entityType].some(
        (value) => value !== null,
      ))
  );
}

/** Each hour, like the maintenance of auth (idempotent, several instances). */
const ARCHIVE_INTERVAL_MS = 60 * 60 * 1000;

/*
 * The anonymous measure of use (ADR-104): no account, no address (IP), no
 * position, only the day. Off until USAGE_TRACKING=on, so that it starts only
 * once the IPDCP declaration mentions it. Recording never slows a page: it
 * runs after the answer, and a failure is only logged.
 */
@Injectable()
export class UsageService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(UsageService.name);
  readonly enabled: boolean;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    config: ConfigService<AppEnvironment, true>,
  ) {
    this.enabled = config.get('USAGE_TRACKING', { infer: true }) === 'on';
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(
      () =>
        void this.archiveOldQueries().catch((error: unknown) =>
          this.logger.error(
            `Usage archive failed: ${(error as Error).message}`,
          ),
        ),
      ARCHIVE_INTERVAL_MS,
    );
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** After the answer of a public search; never awaited. */
  searchInBackground(query: SearchQuery, total: number): void {
    if (!this.enabled || !countsAsSearch(query)) return;
    this.db
      .insertInto('usage_events')
      .values({
        type: 'SEARCH',
        query_text: keptQuery(query.words),
        category_slug: query.category,
        commune_slug: query.commune,
        result_count: total,
      })
      .execute()
      .catch((error: unknown) =>
        this.logger.error(`Search not counted: ${(error as Error).message}`),
      );
  }

  /** A visit or a contact sent by the browser, already checked. */
  async record(input: UsageEventInput): Promise<void> {
    if (!this.enabled) return;
    if (input.type === 'VISIT') {
      await this.db
        .insertInto('usage_events')
        .values({
          type: 'VISIT',
          returning_weekly: input.returningWeekly,
          source: input.source,
        })
        .execute();
      return;
    }
    // Category and commune come from the listing, not from the browser; an
    // unknown or unpublished listing records nothing.
    await sql`
      INSERT INTO usage_events
        (type, contact_channel, establishment_id, category_slug, commune_slug)
      SELECT 'CONTACT_CLICK', ${input.channel}, e.id,
             coalesce(parent.slug, c.slug), co.slug
      FROM establishments e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN categories parent ON parent.id = c.parent_id
      LEFT JOIN locations l ON l.establishment_id = e.id AND l.is_primary
      LEFT JOIN communes co ON co.id = l.commune_id
      WHERE e.slug = ${input.listing} AND e.publication_status = 'PUBLISHED'
    `.execute(this.db);
  }

  /**
   * After 90 days the words searched keep only their weekly totals: added to
   * usage_query_weeks, erased from the events, in one statement.
   */
  async archiveOldQueries(): Promise<void> {
    await sql`
      WITH old AS (
        SELECT id, date_trunc('week', occurred_on)::date AS week_start,
               query_text, result_count
        FROM usage_events
        WHERE type = 'SEARCH' AND query_text IS NOT NULL
          AND occurred_on < (now() AT TIME ZONE 'UTC')::date
                            - ${QUERY_TEXT_DAYS}::int
        FOR UPDATE
      ), totals AS (
        INSERT INTO usage_query_weeks
          (week_start, query_text, searches, zero_results)
        SELECT week_start, query_text, count(*),
               count(*) FILTER (WHERE result_count = 0)
        FROM old GROUP BY week_start, query_text
        ON CONFLICT (week_start, query_text) DO UPDATE SET
          searches = usage_query_weeks.searches + excluded.searches,
          zero_results = usage_query_weeks.zero_results + excluded.zero_results
      )
      UPDATE usage_events SET query_text = NULL
      WHERE id IN (SELECT id FROM old)
    `.execute(this.db);
  }

  /** The figures of the back-office: totals only (ADR-104). */
  async statistics(
    weeks: UsageWeeks,
    now = new Date(),
  ): Promise<UsageStatistics> {
    const fromRow = await sql<{ from: string }>`
      SELECT to_char(
        date_trunc('week', ${now}::timestamptz AT TIME ZONE 'UTC')
          - ${weeks - 1}::int * interval '1 week',
        'YYYY-MM-DD') AS "from"`.execute(this.db);
    const from = fromRow.rows[0].from;
    const inRange = sql`occurred_on >= ${from}::date`;

    // The words of the events, plus the weekly totals of older ones.
    const words = (onlyZero: boolean) =>
      sql<{
        query: string;
        count: string;
      }>`
      SELECT query, sum(n) AS count FROM (
        SELECT query_text AS query,
               count(*) FILTER (WHERE ${onlyZero ? sql`result_count = 0` : sql`true`}) AS n
        FROM usage_events
        WHERE type = 'SEARCH' AND query_text IS NOT NULL AND ${inRange}
        GROUP BY query_text
        UNION ALL
        SELECT query_text, ${onlyZero ? sql`zero_results` : sql`searches`}
        FROM usage_query_weeks WHERE week_start >= ${from}::date
      ) AS all_words
      GROUP BY query HAVING sum(n) > 0
      ORDER BY sum(n) DESC, query
      LIMIT ${TOP}`.execute(this.db);

    const [weekly, top, zero, channels, byCategory, byCommune, sources] =
      await Promise.all([
        sql<{
          week: string;
          searches: string;
          zero: string;
          contacts: string;
          visits: string;
          returning: string;
        }>`
          SELECT to_char(w, 'YYYY-MM-DD') AS week,
            count(e.id) FILTER (WHERE e.type = 'SEARCH') AS searches,
            count(e.id) FILTER (WHERE e.type = 'SEARCH' AND e.result_count = 0) AS zero,
            count(e.id) FILTER (WHERE e.type = 'CONTACT_CLICK') AS contacts,
            count(e.id) FILTER (WHERE e.type = 'VISIT') AS visits,
            count(e.id) FILTER (WHERE e.type = 'VISIT' AND e.returning_weekly) AS returning
          FROM generate_series(
            ${from}::date,
            ${from}::date + ${weeks - 1}::int * 7,
            interval '1 week') AS w
          LEFT JOIN usage_events e
            ON e.occurred_on >= w::date AND e.occurred_on < w::date + 7
          GROUP BY w ORDER BY w`.execute(this.db),
        words(false),
        words(true),
        sql<{ key: ContactChannel; count: string }>`
          SELECT contact_channel AS key, count(*) AS count FROM usage_events
          WHERE type = 'CONTACT_CLICK' AND ${inRange}
          GROUP BY 1`.execute(this.db),
        sql<{ key: string; label: string | null; count: string }>`
          SELECT e.category_slug AS key, c.name AS label, count(*) AS count
          FROM usage_events e LEFT JOIN categories c ON c.slug = e.category_slug
          WHERE e.type = 'CONTACT_CLICK' AND ${inRange}
          GROUP BY 1, 2 ORDER BY count(*) DESC, 1`.execute(this.db),
        sql<{ key: string | null; label: string | null; count: string }>`
          SELECT e.commune_slug AS key, co.name AS label, count(*) AS count
          FROM usage_events e LEFT JOIN communes co ON co.slug = e.commune_slug
          WHERE e.type = 'CONTACT_CLICK' AND ${inRange}
          GROUP BY 1, 2 ORDER BY count(*) DESC, 1`.execute(this.db),
        sql<{ key: VisitSource | null; count: string }>`
          SELECT source AS key, count(*) AS count FROM usage_events
          WHERE type = 'VISIT' AND ${inRange}
          GROUP BY 1`.execute(this.db),
      ]);

    const lines = weekly.rows.map((row) => ({
      week: row.week,
      searches: Number(row.searches),
      zeroResults: Number(row.zero),
      contacts: Number(row.contacts),
      visits: Number(row.visits),
      returningVisits: Number(row.returning),
    }));
    const sum = (key: keyof (typeof lines)[number]) =>
      lines.reduce((total, line) => total + Number(line[key]), 0);
    const counts = (
      rows: { key: string | null; label: string | null; count: string }[],
    ): UsageCount[] =>
      rows.map((row) => ({
        key: row.key ?? '',
        label: row.label ?? row.key ?? '',
        count: Number(row.count),
      }));

    return {
      enabled: this.enabled,
      weeks,
      from,
      totals: {
        searches: sum('searches'),
        zeroResults: sum('zeroResults'),
        contacts: sum('contacts'),
        visits: sum('visits'),
        returningVisits: sum('returningVisits'),
      },
      weekly: lines,
      topQueries: top.rows.map((row) => ({
        query: row.query,
        count: Number(row.count),
      })),
      zeroResultQueries: zero.rows.map((row) => ({
        query: row.query,
        count: Number(row.count),
      })),
      contactsByChannel: Object.fromEntries(
        CONTACT_CHANNELS.map((channel) => [
          channel,
          Number(channels.rows.find((row) => row.key === channel)?.count ?? 0),
        ]),
      ) as Record<ContactChannel, number>,
      contactsByCategory: counts(byCategory.rows),
      contactsByCommune: counts(byCommune.rows),
      visitsBySource: Object.fromEntries([
        ...VISIT_SOURCES.map((source) => [
          source,
          Number(sources.rows.find((row) => row.key === source)?.count ?? 0),
        ]),
        [
          'OTHER',
          Number(sources.rows.find((row) => row.key === null)?.count ?? 0),
        ],
      ]) as Record<VisitSource | 'OTHER', number>,
    };
  }
}
