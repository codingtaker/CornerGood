import type { ReferenceQuery } from './sensitivity';

/*
 * The technical tests of the dissertation (section 4.3.4, ADR-085): the
 * response time of the search, measured on the test database filled with
 * fictitious listings. The values are reported with their conditions, next
 * to a published landmark, never as passed or failed.
 *
 * Here, what needs no database: a repeatable random draw, the queries, the
 * percentiles and the report (in French, for the dissertation).
 */

/** Volumes of fictitious listings measured, in this order (ADR-085). */
export const VOLUMES = [1000, 10000] as const;
/** Timed searches per volume, after the warm-up. */
export const TIMED_SEARCHES = 300;
/** Searches run first and not counted: caches of the database fill up. */
export const WARM_UP_SEARCHES = 20;

/**
 * Landmarks of Nielsen (1993, Usability Engineering, ch. 5): under 0.1 s a
 * response feels instant; under 1 s the user's flow of thought is kept.
 */
export const RESPONSE_LANDMARKS_MS = { instant: 100, flow: 1000 } as const;

/** Mulberry32: the same seed gives the same listings and queries. */
export function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A version 4 UUID drawn from the seed: the same seed gives the same ids,
 * hence the same order among listings of equal score, run after run
 * (ADR-088). With random ids, the first result changed from one fill to
 * the next, and with it what a page shows first.
 */
export function seededUuid(random: () => number): string {
  const bytes = Array.from({ length: 16 }, () => Math.floor(random() * 256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

/** A point within `metres` of a centre, roughly evenly spread. */
export function pointNear(
  random: () => number,
  centre: { lat: number; lng: number },
  metres: number,
): { lat: number; lng: number } {
  const distance = metres * Math.sqrt(random());
  const angle = 2 * Math.PI * random();
  const lat = centre.lat + (distance * Math.cos(angle)) / 111320;
  const lng =
    centre.lng +
    (distance * Math.sin(angle)) /
      (111320 * Math.cos((centre.lat * Math.PI) / 180));
  return { lat: round6(lat), lng: round6(lng) };
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** One timed search: the parameters of GET /search, as strings. */
export interface TimedQuery {
  q: string;
  lat?: string;
  lng?: string;
  /** The reference query it comes from, for the table. */
  from: string;
}

/**
 * `count` searches drawn from the reference queries of H4, in turn: each
 * query once without a position, then once with a position near a commune
 * centre (the reference queries have none yet, ADR-084), as a visitor using
 * "Autour de moi" would send.
 */
export function timedQueries(
  random: () => number,
  references: ReferenceQuery[],
  centres: { lat: number; lng: number }[],
  count: number,
): TimedQuery[] {
  return Array.from({ length: count }, (_, index) => {
    const reference = references[index % references.length];
    const query: TimedQuery = { q: reference.q, from: reference.id };
    const round = Math.floor(index / references.length);
    if (round % 2 === 1 && centres.length > 0) {
      const point = pointNear(random, pick(random, centres), 1500);
      query.lat = String(point.lat);
      query.lng = String(point.lng);
    }
    return query;
  });
}

/** The value under which `share` of the sorted values fall (nearest rank). */
export function percentile(values: number[], share: number): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(share * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

export interface DurationSummary {
  count: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  /** Share of the searches answered under each landmark. */
  underInstant: number;
  underFlow: number;
}

export function summariseDurations(durations: number[]): DurationSummary {
  const under = (limit: number) =>
    durations.length === 0
      ? 0
      : durations.filter((ms) => ms < limit).length / durations.length;
  return {
    count: durations.length,
    medianMs: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    maxMs: durations.length === 0 ? Number.NaN : Math.max(...durations),
    underInstant: under(RESPONSE_LANDMARKS_MS.instant),
    underFlow: under(RESPONSE_LANDMARKS_MS.flow),
  };
}

/** The searches of one volume, timed one by one. */
export interface VolumeTiming {
  listings: number;
  /** Durations in ms, in the order of the queries. */
  durations: number[];
  queries: TimedQuery[];
  /** Results found by each search (its total), to show they did work. */
  totals: number[];
}

export interface TimingConditions {
  date: string;
  machine: string;
  postgres: string;
  node: string;
  seed: number;
}

const ms = (value: number) => `${value.toFixed(1).replace('.', ',')} ms`;
const percent = (share: number) => `${Math.round(share * 100)} %`;
/** "10 000": a plain space, the same in every editor. */
const thousands = (value: number) =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** One line per timed search, for a spreadsheet (French Excel). */
export function timingCsv(volumes: VolumeTiming[]): string {
  const lines = ['fiches;requete;texte;avec_position;resultats;duree_ms'];
  for (const volume of volumes) {
    volume.queries.forEach((query, index) => {
      lines.push(
        [
          volume.listings,
          query.from,
          query.q,
          query.lat === undefined ? 'non' : 'oui',
          volume.totals[index],
          volume.durations[index].toFixed(2).replace('.', ','),
        ].join(';'),
      );
    });
  }
  return lines.join('\n') + '\n';
}

/** The report, in French, ready to quote in the dissertation. */
export function timingMarkdown(
  conditions: TimingConditions,
  volumes: VolumeTiming[],
): string {
  const out: string[] = [];
  out.push('# Temps de réponse de la recherche (ADR-085)', '');
  out.push('## Conditions de mesure', '');
  out.push(
    `- Date : ${conditions.date}`,
    `- Machine : ${conditions.machine}`,
    `- Base : ${conditions.postgres}, base de test \`cornergood_test\` vidée puis remplie de fiches fictives (graine ${conditions.seed}) ; les fiches réelles ne sont jamais touchées`,
    `- Node.js : ${conditions.node}`,
    `- Mesure : le service de recherche appelé directement dans le processus de l'API (requête SQL, score et mise en forme des 20 premiers résultats), sans le réseau ni le serveur web ; ${WARM_UP_SEARCHES} recherches de mise en route, non comptées, puis ${TIMED_SEARCHES} recherches chronométrées une à une par volume`,
    "- Recherches : les 20 requêtes de référence de H4, à tour de rôle, chacune autant de fois sans position qu'avec une position tirée à moins de 1,5 km du centre d'une commune (rayon de 3 km, celui de la recherche publique)",
    "- Fiches fictives : chaque nom contient les mots d'une requête de référence, si bien qu'une recherche sans position trouve environ une fiche sur vingt ; catégorie, services, horaires, photo et lieu tirés au hasard (80 % de lieux fixes, 10 % à domicile, 10 % d'activités mobiles, à moins de 2,5 km du centre d'une commune)",
    '',
  );
  out.push('## Résultats', '');
  out.push(
    `| Fiches publiées | Recherches | Médiane | 95e centile | Maximum | Sous ${RESPONSE_LANDMARKS_MS.instant / 1000} s | Sous ${RESPONSE_LANDMARKS_MS.flow / 1000} s |`.replace(
      /\./g,
      ',',
    ),
    '|---:|---:|---:|---:|---:|---:|---:|',
  );
  for (const volume of volumes) {
    const s = summariseDurations(volume.durations);
    out.push(
      `| ${thousands(volume.listings)} | ${s.count} | ${ms(s.medianMs)} | ${ms(s.p95Ms)} | ${ms(s.maxMs)} | ${percent(s.underInstant)} | ${percent(s.underFlow)} |`,
    );
  }
  out.push('');
  out.push('### Avec et sans position', '');
  out.push(
    '| Fiches publiées | Position | Médiane | 95e centile | Résultats trouvés (médiane) |',
    '|---:|---|---:|---:|---:|',
  );
  for (const volume of volumes) {
    for (const withPosition of [false, true]) {
      const indexes = volume.queries
        .map((query, index) => ({ query, index }))
        .filter(({ query }) => (query.lat !== undefined) === withPosition)
        .map(({ index }) => index);
      const s = summariseDurations(indexes.map((i) => volume.durations[i]));
      const found = percentile(
        indexes.map((i) => volume.totals[i]),
        0.5,
      );
      out.push(
        `| ${thousands(volume.listings)} | ${withPosition ? 'oui' : 'non'} | ${ms(s.medianMs)} | ${ms(s.p95Ms)} | ${Number.isNaN(found) ? '—' : found} |`,
      );
    }
  }
  out.push('');
  out.push('## Repère', '');
  out.push(
    "Nielsen (1993, chapitre 5) distingue deux limites : sous 0,1 seconde, une réponse paraît immédiate ; sous 1 seconde, l'utilisateur garde le fil de sa pensée. Ces limites servent de repère pour lire les valeurs, pas de critère de réussite (section 4.3.4). Le temps mesuré ici est celui du serveur : sur un téléphone, il faut y ajouter le trajet sur le réseau mobile et l'affichage, mesurés à part (poids et chargement des pages).",
    '',
    '*Source : Nielsen, J. (1993) Usability Engineering, Boston : Academic Press, chapitre 5 « Usability Heuristics », section « Response Times ».*',
    '',
  );
  return out.join('\n');
}
