import { Inject, Injectable } from '@nestjs/common';
import { Kysely, RawBuilder, sql } from 'kysely';
import { KYSELY } from '../database/database.module';
import type {
  Database,
  EntityType,
  LocationType,
  VerificationStatus,
} from '../database/database.types';
import { DAYS } from '../listings/opening-hours';
import type { SearchQuery } from './search-input';

/*
 * The public search (contract §4.1, ADR-014, ADR-015).
 *
 * Score = 0.40 × category + 0.30 × service + 0.20 × proximity
 *       + 0.10 × completeness, each part between 0 and 1 (ADR-064):
 * - category: 1 when the listing is in the requested category (or one of its
 *   subcategories), or when a word of the query is in the name of its
 *   category or of that category's parent;
 * - service: 1 when it offers the requested service, or a service whose name
 *   holds a word of the query;
 * - proximity, only with a position: 1 − distance / radius for a listing with
 *   a public point (the sector centre for a home), 0.5 for a mobile activity
 *   that serves the commune of the position;
 * - completeness: a quarter each for an approved photo, opening hours, at
 *   least one service, and a second way to reach it (WhatsApp or email).
 *
 * Everything is read from what the public may see: published listings, their
 * primary location through public_locations (ADR-046), active services and
 * approved photos.
 */

export const SCORE_WEIGHTS = {
  category: 0.4,
  service: 0.3,
  proximity: 0.2,
  completeness: 0.1,
} as const;

/** The weight of each part of the score; they add up to 1. */
export interface ScoreWeights {
  category: number;
  service: number;
  proximity: number;
  completeness: number;
}

/** A mobile activity has no point: it is near when it serves the commune. */
export const MOBILE_PROXIMITY = 0.5;

export interface SearchResult {
  slug: string;
  name: string;
  entityType: EntityType;
  /** parentSlug: the first-level category of a subcategory (ADR-065). */
  category: { slug: string; name: string; parentSlug: string | null };
  /**
   * Open at the moment of the search, by its opening hours (Lomé time);
   * null when the hours of that day are not given.
   */
  openNow: boolean | null;
  /** Services of the listing that answer the query, by name. */
  matchedServices: string[];
  commune: { slug: string; name: string };
  locationType: LocationType;
  /** Exact for a fixed place, the sector centre for a home, null if mobile. */
  position: { lat: number; lng: number } | null;
  /** Null without a position in the query, or for a mobile activity. */
  distanceMeters: number | null;
  coverPhotoUrl: string | null;
  verificationStatus: VerificationStatus;
  /** The icon beside its name: NULL (its category's), 'photo', 'art:<key>'. */
  avatar: string | null;
}

export interface SearchPage {
  data: SearchResult[];
  meta: { page: number; limit: number; total: number };
}

/** A published listing as the map must know it, whatever the search. */
export interface ListedPlace {
  name: string;
  /** Exact for a fixed place, the sector of a home; null when not told. */
  position: { lat: number; lng: number } | null;
  /** The exact place is not public (ADR-046): a home, a mobile activity. */
  hidden: boolean;
}

interface Row {
  id: string;
  slug: string;
  name: string;
  entity_type: EntityType;
  category_slug: string;
  category_name: string;
  parent_slug: string | null;
  open_now: boolean | null;
  commune_slug: string;
  commune_name: string;
  location_type: LocationType;
  lat: number | null;
  lng: number | null;
  distance: number | null;
  cover_id: string | null;
  verification_status: VerificationStatus;
  avatar: string | null;
  matched_services: string[];
  total: string;
}

const like = (word: string) => `%${word}%`;

/**
 * The day key and "HH:MM" of a moment in Lomé (UTC all year, no daylight
 * saving), as the opening hours store them (ADR-062).
 */
export function lomeMoment(now: Date): { day: string; time: string } {
  const day = DAYS[(now.getUTCDay() + 6) % 7];
  const time = now.toISOString().slice(11, 16);
  return { day, time };
}
const or = (parts: RawBuilder<unknown>[]) =>
  parts.length === 0 ? sql`false` : sql`(${sql.join(parts, sql` OR `)})`;

@Injectable()
export class SearchService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  /** The clock; tests set it to check "open now" at a chosen moment. */
  now: () => Date = () => new Date();

  /**
   * Open now: the day is given and one of its ranges holds this minute.
   * "HH:MM" strings compare in time order, "24:00" included.
   */
  private openNowColumn() {
    const moment = lomeMoment(this.now());
    return sql<boolean | null>`CASE
      WHEN e.opening_hours ? ${moment.day}::text THEN EXISTS (
        SELECT 1 FROM jsonb_array_elements(e.opening_hours -> ${moment.day}::text) r
        WHERE r ->> 0 <= ${moment.time}::text AND ${moment.time}::text < r ->> 1)
      ELSE NULL END`;
  }

  /**
   * The public search. The weights are those of ADR-015; another set is
   * given only by the sensitivity analysis (ADR-034, apps/api/evaluation).
   */
  async search(
    query: SearchQuery,
    weights: ScoreWeights = SCORE_WEIGHTS,
  ): Promise<SearchPage> {
    const { words, near } = query;
    const openNow = this.openNowColumn();
    const here = near
      ? sql`ST_SetSRID(ST_MakePoint(${near.point.lng}, ${near.point.lat}), 4326)::geography`
      : null;

    // The active services that answer: looked up once per search (an array
    // that does not depend on the listing), not again for each listing,
    // which folded every service name for every listing (ADR-088).
    const servicesWhere = (condition: RawBuilder<unknown>) =>
      sql`ARRAY(SELECT s.id FROM services s WHERE s.is_active AND ${condition})`;
    const offers = (services: RawBuilder<unknown>) => sql`EXISTS (
      SELECT 1 FROM establishment_services es
      WHERE es.establishment_id = e.id AND es.service_id = ANY(${services}))`;
    // A word is found in the name, the category or an active service.
    const serviceHas = (word: string) =>
      offers(servicesWhere(sql`search_fold(s.name) LIKE ${like(word)}`));
    const wordFilters = words.map(
      (word) => sql`(search_fold(e.name) LIKE ${like(word)}
        OR search_fold(c.name) LIKE ${like(word)}
        OR search_fold(pc.name) LIKE ${like(word)}
        OR ${serviceHas(word)})`,
    );

    const filters: RawBuilder<unknown>[] = [
      // public_locations already keeps only published listings; said again
      // here so that the rule does not rest on the view alone.
      sql`e.publication_status = 'PUBLISHED'`,
      ...wordFilters,
    ];
    // A first-level category takes in its subcategories (ADR-065).
    const inCategory = (slug: string) =>
      sql`(c.slug = ${slug} OR pc.slug = ${slug})`;
    if (query.category) filters.push(inCategory(query.category));
    if (query.entityType)
      filters.push(sql`e.entity_type = ${query.entityType}`);
    if (query.service) {
      filters.push(sql`EXISTS (
        SELECT 1 FROM establishment_services es
        JOIN services s ON s.id = es.service_id AND s.is_active
        WHERE es.establishment_id = e.id AND s.slug = ${query.service})`);
    }
    // A mobile activity is where it works (RM-023); the others where they are.
    const inCommune = (commune: RawBuilder<unknown>) => sql`(
      pl.commune_id = ${commune}
      OR (pl.location_type = 'MOBILE' AND EXISTS (
        SELECT 1 FROM location_served_communes sc
        WHERE sc.location_id = pl.id AND sc.commune_id = ${commune})))`;
    if (query.commune) {
      filters.push(
        inCommune(sql`(SELECT id FROM communes WHERE slug = ${query.commune})`),
      );
    }
    // The commune of the position, for mobile activities and homes.
    const hereCommune = here
      ? sql`(SELECT id FROM communes WHERE ST_Covers(boundary, ${here}) LIMIT 1)`
      : null;
    if (here && near && hereCommune) {
      filters.push(sql`(
        (pl.geom IS NOT NULL AND ST_DWithin(pl.geom, ${here}, ${near.radiusMetres}))
        OR (pl.location_type <> 'FIXED' AND ${inCommune(hereCommune)}))`);
    }
    if (query.openNow) filters.push(sql`(${openNow}) IS TRUE`);
    if (query.bbox) {
      const b = query.bbox;
      filters.push(sql`(pl.geom IS NOT NULL AND ST_Intersects(pl.geom,
        ST_MakeEnvelope(${b.minLng}, ${b.minLat}, ${b.maxLng}, ${b.maxLat}, 4326)::geography))`);
    }

    // The parts of the score (ADR-015, ADR-064).
    const categoryPart = or([
      ...(query.category ? [inCategory(query.category)] : []),
      ...words.map(
        (word) =>
          sql`(search_fold(c.name) LIKE ${like(word)} OR search_fold(pc.name) LIKE ${like(word)})`,
      ),
    ]);
    const serviceMatches = (alias: string) =>
      or([
        ...(query.service
          ? [sql`${sql.ref(`${alias}.slug`)} = ${query.service}`]
          : []),
        ...words.map(
          (word) =>
            sql`search_fold(${sql.ref(`${alias}.name`)}) LIKE ${like(word)}`,
        ),
      ]);
    const distance = here
      ? sql`ST_Distance(pl.geom, ${here})`
      : sql`NULL::float8`;
    const proximityPart =
      here && near
        ? sql`CASE
            WHEN pl.geom IS NOT NULL
              THEN GREATEST(0, 1 - ST_Distance(pl.geom, ${here}) / ${near.radiusMetres})
            WHEN pl.location_type = 'MOBILE' THEN ${sql.lit(MOBILE_PROXIMITY)}
            ELSE 0 END`
        : sql`0`;
    // A photo (ADR-064), not the image imported for the icon.
    const completenessPart = sql`(
      (CASE WHEN EXISTS (SELECT 1 FROM media m
        WHERE m.establishment_id = e.id AND m.status = 'APPROVED'
          AND m.kind = 'PHOTO') THEN 1 ELSE 0 END)
      + (CASE WHEN e.opening_hours IS NOT NULL THEN 1 ELSE 0 END)
      + (CASE WHEN EXISTS (SELECT 1 FROM establishment_services es
          JOIN services s ON s.id = es.service_id AND s.is_active
          WHERE es.establishment_id = e.id) THEN 1 ELSE 0 END)
      + (CASE WHEN e.whatsapp IS NOT NULL OR e.email IS NOT NULL THEN 1 ELSE 0 END)
    ) / 4.0`;
    const score = sql`(
      ${sql.lit(weights.category)} * (CASE WHEN ${categoryPart} THEN 1 ELSE 0 END)
      + ${sql.lit(weights.service)} * (CASE WHEN ${offers(
        servicesWhere(serviceMatches('s')),
      )} THEN 1 ELSE 0 END)
      + ${sql.lit(weights.proximity)} * ${proximityPart}
      + ${sql.lit(weights.completeness)} * ${completenessPart})`;

    // Nearest first when asked; a mobile activity, without a point, last.
    const order = query.sortByDistance
      ? sql`${distance} ASC NULLS LAST, ${score} DESC, e.id ASC`
      : sql`${score} DESC, e.id ASC`;
    const from = sql`
      FROM establishments e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
      JOIN public_locations pl ON pl.establishment_id = e.id AND pl.is_primary
      JOIN communes co ON co.id = pl.commune_id
      WHERE ${sql.join(filters, sql` AND `)}`;
    return this.page(query, {
      from,
      order,
      distance,
      openNow,
      matched: serviceMatches('s'),
    });
  }

  /**
   * The keyword-only method, the baseline of H4 (ADR-016, ADR-075): the
   * words of the query in the listing's name and description, at least one
   * of them; ranked by how many are found, then by name. Category,
   * services, position and completeness play no part, and no other filter
   * applies: only what the professional wrote is searched. The distance is
   * told, without changing the order, for whoever judges the results.
   */
  async keywordSearch(query: SearchQuery): Promise<SearchPage> {
    const { words, near } = query;
    const here = near
      ? sql`ST_SetSRID(ST_MakePoint(${near.point.lng}, ${near.point.lat}), 4326)::geography`
      : null;
    const found = (word: string) =>
      sql`(search_fold(e.name) LIKE ${like(word)}
        OR search_fold(coalesce(e.description, '')) LIKE ${like(word)})`;
    const hits = sql.join(
      words.map((word) => sql`(CASE WHEN ${found(word)} THEN 1 ELSE 0 END)`),
      sql` + `,
    );
    const from = sql`
      FROM establishments e
      JOIN categories c ON c.id = e.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
      JOIN public_locations pl ON pl.establishment_id = e.id AND pl.is_primary
      JOIN communes co ON co.id = pl.commune_id
      WHERE e.publication_status = 'PUBLISHED' AND ${or(words.map(found))}`;
    return this.page(query, {
      from,
      order: sql`(${hits}) DESC, e.name ASC, e.id ASC`,
      distance: here ? sql`ST_Distance(pl.geom, ${here})` : sql`NULL::float8`,
      openNow: this.openNowColumn(),
      // Services are not searched: none is said to answer the query.
      matched: sql`false`,
    });
  }

  /**
   * Every published listing, for the map to leave out the OpenStreetMap
   * places that are one of them (ADR-094). Not filtered by the search: the
   * twin of a home would show its exact place (ADR-046) as soon as a filter
   * took the listing off the map. Positions from public_locations only.
   */
  async places(): Promise<ListedPlace[]> {
    const { rows } = await sql<{
      name: string;
      visibility: string;
      lat: number | null;
      lng: number | null;
    }>`
      SELECT e.name, pl.visibility,
        ST_Y(pl.geom::geometry) AS lat, ST_X(pl.geom::geometry) AS lng
      FROM establishments e
      JOIN public_locations pl ON pl.establishment_id = e.id
      WHERE e.publication_status = 'PUBLISHED'
      ORDER BY e.name, e.id
    `.execute(this.db);
    return rows.map(({ name, visibility, lat, lng }) => ({
      name,
      position: lat !== null && lng !== null ? { lat, lng } : null,
      hidden: visibility !== 'PUBLIC',
    }));
  }

  /** One page of results, in the given order, with the total. */
  /**
   * Result cards of chosen published listings, kept in the given order, or
   * of those published since a date, newest first: for « Cette semaine »
   * (ADR-106). The same cards as a search, without score nor distance.
   */
  async cards(
    filter: { ids: string[] } | { publishedSince: Date },
    limit: number,
  ): Promise<SearchResult[]> {
    const where =
      'ids' in filter
        ? sql`e.id = ANY(${filter.ids}::uuid[])`
        : sql`e.published_at >= ${filter.publishedSince}`;
    const order =
      'ids' in filter
        ? sql`array_position(${filter.ids}::uuid[], e.id)`
        : sql`e.published_at DESC, e.name`;
    if ('ids' in filter && filter.ids.length === 0) return [];
    const { data } = await this.page({ page: 1, limit } as SearchQuery, {
      from: sql`
        FROM establishments e
        JOIN categories c ON c.id = e.category_id
        LEFT JOIN categories pc ON pc.id = c.parent_id
        JOIN public_locations pl ON pl.establishment_id = e.id AND pl.is_primary
        JOIN communes co ON co.id = pl.commune_id
        WHERE e.publication_status = 'PUBLISHED' AND ${where}`,
      order,
      distance: sql`NULL`,
      openNow: this.openNowColumn(),
      matched: sql`FALSE`,
    });
    return data;
  }

  private async page(
    query: SearchQuery,
    {
      from,
      order,
      distance,
      openNow,
      matched,
    }: {
      from: RawBuilder<unknown>;
      order: RawBuilder<unknown>;
      distance: RawBuilder<unknown>;
      openNow: RawBuilder<boolean | null>;
      /** Which services of the listing answer the query (alias s). */
      matched: RawBuilder<unknown>;
    },
  ): Promise<SearchPage> {
    const offset = (query.page - 1) * query.limit;
    const { rows } = await sql<Row>`
      SELECT
        e.id, e.slug, e.name, e.entity_type, e.verification_status, e.avatar,
        c.slug AS category_slug, c.name AS category_name,
        pc.slug AS parent_slug, ${openNow} AS open_now,
        co.slug AS commune_slug, co.name AS commune_name,
        pl.location_type,
        ST_Y(pl.geom::geometry) AS lat, ST_X(pl.geom::geometry) AS lng,
        round(${distance})::integer AS distance,
        (SELECT m.id FROM media m
          WHERE m.establishment_id = e.id AND m.status = 'APPROVED'
            AND m.kind = 'PHOTO'
          ORDER BY m.is_cover DESC, m.display_order, m.created_at
          LIMIT 1) AS cover_id,
        ARRAY(SELECT s.name FROM establishment_services es
          JOIN services s ON s.id = es.service_id AND s.is_active
          WHERE es.establishment_id = e.id AND ${matched}
          ORDER BY s.name) AS matched_services,
        count(*) OVER () AS total
      ${from}
      ORDER BY ${order}
      LIMIT ${query.limit} OFFSET ${offset}
    `.execute(this.db);

    // Past the last page, the total still has to be told.
    let total = rows.length > 0 ? Number(rows[0].total) : 0;
    if (rows.length === 0 && offset > 0) {
      const counted = await sql<{ total: string }>`
        SELECT count(*) AS total ${from}`.execute(this.db);
      total = Number(counted.rows[0].total);
    }

    return {
      data: rows.map((row) => ({
        slug: row.slug,
        name: row.name,
        entityType: row.entity_type,
        category: {
          slug: row.category_slug,
          name: row.category_name,
          parentSlug: row.parent_slug,
        },
        openNow: row.open_now,
        matchedServices: row.matched_services,
        commune: { slug: row.commune_slug, name: row.commune_name },
        locationType: row.location_type,
        position:
          row.lat !== null && row.lng !== null
            ? { lat: row.lat, lng: row.lng }
            : null,
        distanceMeters: row.distance,
        coverPhotoUrl: row.cover_id
          ? `/api/v1/listings/${row.slug}/photos/${row.cover_id}`
          : null,
        verificationStatus: row.verification_status,
        avatar: row.avatar,
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
      },
    };
  }
}
