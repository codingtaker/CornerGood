import { Inject, Injectable } from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { KYSELY } from '../database/database.module';
import type { Database } from '../database/database.types';

/** The periods offered (ADR-079): the last 30 or 90 days, or everything. */
export const PERIODS = ['30', '90', 'all'] as const;
export type Period = (typeof PERIODS)[number];

export interface Count {
  key: string;
  label: string;
  count: number;
}

export interface Statistics {
  period: { key: Period; from: Date | null; to: Date };
  /** Today's state, whatever the period. */
  inventory: {
    byStatus: Record<string, number>;
    /** Published listings by first-level category. */
    publishedByCategory: Count[];
    /** Published listings by commune of their main place; key '' for none. */
    publishedByCommune: Count[];
  };
  /** One line per week (Monday, UTC = Lomé time), oldest first. */
  growth: { week: string; signups: number; published: number }[];
  moderation: {
    /** Decisions on listings sent for validation, during the period. */
    decisions: { approved: number; rejected: number; changesRequested: number };
    /** Hours between the sending and the decision: median, over `measured`. */
    medianHours: number | null;
    measured: number;
    reportsByReason: Record<string, number>;
    reportsByStatus: Record<string, number>;
  };
  /** Listings sent for validation, created during the period (ADR-012, H3). */
  creation: { assisted: number; byProfessional: number };
}

/** A first decision on a listing sent for validation (not a revision). */
const DECISION = sql`
  m.revision_id IS NULL
  AND m.from_status = 'PENDING'
  AND m.action IN ('APPROVE', 'REJECT', 'REQUEST_CHANGES')`;

/**
 * Figures of the back-office (ADR-079), without any personal data: counts
 * only. They also feed the results chapter of the dissertation.
 */
@Injectable()
export class StatisticsService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  async compute(period: Period, now = new Date()): Promise<Statistics> {
    const from =
      period === 'all'
        ? null
        : new Date(now.getTime() - Number(period) * 24 * 3600 * 1000);
    // Every "since" below: always true for the whole history.
    const since = (column: ReturnType<typeof sql.ref>) =>
      from ? sql`${column} >= ${from}` : sql`true`;

    const [
      byStatus,
      byCategory,
      byCommune,
      growth,
      decisions,
      delay,
      reportsByReason,
      reportsByStatus,
      creation,
    ] = await Promise.all([
      sql<{ key: string; count: string }>`
        SELECT publication_status AS key, count(*) AS count
        FROM establishments GROUP BY publication_status`.execute(this.db),
      sql<{ key: string; label: string; count: string }>`
        SELECT coalesce(parent.slug, c.slug) AS key,
               coalesce(parent.name, c.name) AS label,
               count(*) AS count
        FROM establishments e
        JOIN categories c ON c.id = e.category_id
        LEFT JOIN categories parent ON parent.id = c.parent_id
        WHERE e.publication_status = 'PUBLISHED'
        GROUP BY 1, 2
        ORDER BY count(*) DESC, 2`.execute(this.db),
      sql<{ key: string | null; label: string | null; count: string }>`
        SELECT co.slug AS key, co.name AS label, count(*) AS count
        FROM establishments e
        LEFT JOIN locations l ON l.establishment_id = e.id AND l.is_primary
        LEFT JOIN communes co ON co.id = l.commune_id
        WHERE e.publication_status = 'PUBLISHED'
        GROUP BY 1, 2
        ORDER BY count(*) DESC, 2`.execute(this.db),
      sql<{ week: string; signups: string; published: string }>`
        WITH bounds AS (
          SELECT date_trunc('week', (coalesce(
            ${from}::timestamptz,
            least(
              (SELECT min(created_at) FROM users WHERE role = 'PROFESSIONAL'),
              (SELECT min(m.created_at) FROM moderation_log m WHERE ${DECISION}),
              ${now}::timestamptz
            )
          )) AT TIME ZONE 'UTC') AS first,
          date_trunc('week', ${now}::timestamptz AT TIME ZONE 'UTC') AS last
        )
        SELECT to_char(w, 'YYYY-MM-DD') AS week,
          (SELECT count(*) FROM users u
            WHERE u.role = 'PROFESSIONAL'
              AND (u.created_at AT TIME ZONE 'UTC') >= w
              AND (u.created_at AT TIME ZONE 'UTC') < w + interval '1 week'
              AND ${since(sql.ref('u.created_at'))}) AS signups,
          (SELECT count(*) FROM moderation_log m
            WHERE ${DECISION} AND m.action = 'APPROVE'
              AND (m.created_at AT TIME ZONE 'UTC') >= w
              AND (m.created_at AT TIME ZONE 'UTC') < w + interval '1 week'
              AND ${since(sql.ref('m.created_at'))}) AS published
        FROM bounds, generate_series(bounds.first, bounds.last, interval '1 week') AS w
        ORDER BY w`.execute(this.db),
      sql<{ action: string; count: string }>`
        SELECT m.action, count(*) AS count FROM moderation_log m
        WHERE ${DECISION} AND ${since(sql.ref('m.created_at'))}
        GROUP BY m.action`.execute(this.db),
      sql<{ median: number | null; measured: string }>`
        SELECT percentile_cont(0.5) WITHIN GROUP (
                 ORDER BY extract(epoch FROM m.created_at - s.at) / 3600
               ) AS median,
               count(s.at) AS measured
        FROM moderation_log m
        CROSS JOIN LATERAL (
          SELECT max(s.created_at) AS at FROM moderation_log s
          WHERE s.establishment_id = m.establishment_id
            AND s.action = 'SUBMIT' AND s.revision_id IS NULL
            AND s.created_at <= m.created_at
        ) s
        WHERE ${DECISION} AND ${since(sql.ref('m.created_at'))}
          AND s.at IS NOT NULL`.execute(this.db),
      sql<{ key: string; count: string }>`
        SELECT reason AS key, count(*) AS count FROM reports r
        WHERE ${since(sql.ref('r.created_at'))} GROUP BY reason`.execute(
        this.db,
      ),
      sql<{ key: string; count: string }>`
        SELECT status AS key, count(*) AS count FROM reports r
        WHERE ${since(sql.ref('r.created_at'))} GROUP BY status`.execute(
        this.db,
      ),
      sql<{ assisted: string; by_professional: string }>`
        SELECT
          count(*) FILTER (
            WHERE e.owner_id IS NULL OR e.owner_id <> e.created_by_id
          ) AS assisted,
          count(*) FILTER (WHERE e.owner_id = e.created_by_id) AS by_professional
        FROM establishments e
        WHERE e.publication_status <> 'DRAFT'
          AND ${since(sql.ref('e.created_at'))}`.execute(this.db),
    ]);

    const record = (rows: { key: string; count: string }[]) =>
      Object.fromEntries(rows.map((row) => [row.key, Number(row.count)]));
    const decided = record(
      decisions.rows.map((row) => ({ key: row.action, count: row.count })),
    );
    const median = delay.rows[0]?.median;
    return {
      period: { key: period, from, to: now },
      inventory: {
        byStatus: record(byStatus.rows),
        publishedByCategory: byCategory.rows.map((row) => ({
          key: row.key,
          label: row.label,
          count: Number(row.count),
        })),
        publishedByCommune: byCommune.rows.map((row) => ({
          key: row.key ?? '',
          label: row.label ?? '',
          count: Number(row.count),
        })),
      },
      growth: growth.rows.map((row) => ({
        week: row.week,
        signups: Number(row.signups),
        published: Number(row.published),
      })),
      moderation: {
        decisions: {
          approved: decided.APPROVE ?? 0,
          rejected: decided.REJECT ?? 0,
          changesRequested: decided.REQUEST_CHANGES ?? 0,
        },
        medianHours:
          median === null || median === undefined
            ? null
            : Math.round(Number(median) * 10) / 10,
        measured: Number(delay.rows[0]?.measured ?? 0),
        reportsByReason: record(reportsByReason.rows),
        reportsByStatus: record(reportsByStatus.rows),
      },
      creation: {
        assisted: Number(creation.rows[0]?.assisted ?? 0),
        byProfessional: Number(creation.rows[0]?.by_professional ?? 0),
      },
    };
  }
}

const BOM = String.fromCharCode(0xfeff);

/** One table for a spreadsheet: section; element; count (ADR-079). */
export function statisticsCsv(stats: Statistics): string {
  const rows: (string | number)[][] = [['section', 'element', 'nombre']];
  const period = stats.period.from
    ? `${stats.period.from.toISOString().slice(0, 10)} → ${stats.period.to.toISOString().slice(0, 10)}`
    : `tout → ${stats.period.to.toISOString().slice(0, 10)}`;
  rows.push(['periode', period, '']);
  for (const [status, count] of Object.entries(stats.inventory.byStatus)) {
    rows.push(['fiches par statut', status, count]);
  }
  for (const c of stats.inventory.publishedByCategory) {
    rows.push(['fiches publiees par categorie', c.label, c.count]);
  }
  for (const c of stats.inventory.publishedByCommune) {
    rows.push([
      'fiches publiees par commune',
      c.label || 'sans commune',
      c.count,
    ]);
  }
  for (const g of stats.growth) {
    rows.push(['inscriptions par semaine', g.week, g.signups]);
  }
  for (const g of stats.growth) {
    rows.push(['fiches publiees par semaine', g.week, g.published]);
  }
  const d = stats.moderation.decisions;
  rows.push(['decisions', 'publiees', d.approved]);
  rows.push(['decisions', 'refusees', d.rejected]);
  rows.push(['decisions', 'corrections demandees', d.changesRequested]);
  rows.push([
    'delai median (heures)',
    `sur ${stats.moderation.measured} decisions`,
    stats.moderation.medianHours === null
      ? ''
      : String(stats.moderation.medianHours).replace('.', ','),
  ]);
  for (const [reason, count] of Object.entries(
    stats.moderation.reportsByReason,
  )) {
    rows.push(['signalements par motif', reason, count]);
  }
  for (const [status, count] of Object.entries(
    stats.moderation.reportsByStatus,
  )) {
    rows.push(['signalements par etat', status, count]);
  }
  rows.push(['creation', 'assistee', stats.creation.assisted]);
  rows.push([
    'creation',
    'par le professionnel',
    stats.creation.byProfessional,
  ]);
  const cell = (value: string | number) => {
    const text = String(value);
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  // A BOM and semicolons: Excel in French opens it as columns, accents intact.
  return `${BOM}${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}
