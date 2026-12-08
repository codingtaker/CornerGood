import { SCORE_WEIGHTS, type ScoreWeights } from '../search/search.service';

/*
 * The sensitivity analysis of the score weights (ADR-034): the reference
 * queries of H4 are run again with other weights, and the first five
 * results are compared with those of the weights in use (ADR-015). With
 * relevance judgments, the Precision@5 of each set is given too.
 *
 * Everything here is computed without the database, so it is tested alone;
 * run-sensitivity.ts asks the search, sensitivity-cli.ts writes the files.
 * The report is in French: it goes into the dissertation.
 */

export const CRITERIA = [
  'category',
  'service',
  'proximity',
  'completeness',
] as const;
export type Criterion = (typeof CRITERIA)[number];

const CRITERION_NAMES: Record<Criterion, string> = {
  category: 'Catégorie',
  service: 'Service',
  proximity: 'Proximité',
  completeness: 'Complétude',
};

/** How far a weight moves, up or down, one criterion at a time. */
export const STEP = 0.1;
/** The results compared: the first five, as Precision@5 (ADR-016). */
export const TOP = 5;

export interface WeightSet {
  id: string;
  label: string;
  weights: ScoreWeights;
}

export interface ReferenceQuery {
  id: string;
  q: string;
  lat: number | null;
  lng: number | null;
  radius: number | null;
  need: string;
}

/** For each query id, the slugs of the listings judged relevant. */
export type Judgments = Record<string, string[]>;

const round = (value: number) => Math.round(value * 10000) / 10000;

/** Rounded to 4 decimals, the largest weight taking the rounding error. */
function normalised(weights: ScoreWeights): ScoreWeights {
  const result = { ...weights };
  for (const c of CRITERIA) result[c] = round(result[c]);
  const sum = CRITERIA.reduce((total, c) => total + result[c], 0);
  const largest = CRITERIA.reduce((a, b) => (result[b] > result[a] ? b : a));
  result[largest] = round(result[largest] + 1 - sum);
  return result;
}

/** One weight set to `value`, the others sharing the rest in proportion. */
function moved(
  base: ScoreWeights,
  criterion: Criterion,
  value: number,
): ScoreWeights | null {
  const rest = 1 - base[criterion];
  if (value < 0 || value > 1 || rest <= 0) return null;
  const result = { ...base, [criterion]: value };
  for (const c of CRITERIA) {
    if (c !== criterion) result[c] = (base[c] * (1 - value)) / rest;
  }
  return normalised(result);
}

const same = (a: ScoreWeights, b: ScoreWeights) =>
  CRITERIA.every((c) => Math.abs(a[c] - b[c]) < 1e-9);

/** "0,40": a weight as the dissertation writes it. */
export function frenchNumber(value: number, digits = 2): string {
  return value.toFixed(digits).replace('.', ',');
}

/**
 * The weights in use first, then each criterion up and down by STEP (the
 * others keep their proportions, so the total stays 1), then two
 * landmarks: equal weights, and the score without proximity.
 */
export function weightSets(
  base: ScoreWeights = SCORE_WEIGHTS,
  step = STEP,
): WeightSet[] {
  const sets: WeightSet[] = [
    { id: 'actuels', label: 'Poids actuels', weights: normalised(base) },
  ];
  const add = (id: string, label: string, weights: ScoreWeights | null) => {
    if (weights && !sets.some((set) => same(set.weights, weights))) {
      sets.push({ id, label, weights });
    }
  };
  for (const c of CRITERIA) {
    for (const sign of [1, -1]) {
      const value = round(base[c] + sign * step);
      add(
        `${c}${sign > 0 ? '+' : '-'}${step}`,
        `${CRITERION_NAMES[c]} ${sign > 0 ? '+' : '−'}${frenchNumber(step)}`,
        moved(base, c, value),
      );
    }
  }
  add('egaux', 'Poids égaux', {
    category: 0.25,
    service: 0.25,
    proximity: 0.25,
    completeness: 0.25,
  });
  add('sans-proximite', 'Sans proximité', moved(base, 'proximity', 0));
  return sets;
}

/**
 * The share of the first `k` results found in both lists, whatever their
 * order: 1 when they are the same listings, 0 when none is shared. Two
 * empty lists are the same; the shorter list is not favoured, the larger
 * count divides.
 */
export function overlapAt(a: string[], b: string[], k = TOP): number {
  const first = a.slice(0, k);
  const second = new Set(b.slice(0, k));
  const size = Math.max(first.length, second.size);
  if (size === 0) return 1;
  return first.filter((slug) => second.has(slug)).length / size;
}

/** Relevant results among the first `k`, divided by `k` (ADR-016). */
export function precisionAt(
  results: string[],
  relevant: ReadonlySet<string>,
  k = TOP,
): number {
  return results.slice(0, k).filter((slug) => relevant.has(slug)).length / k;
}

function fail(message: string): never {
  throw new Error(message);
}

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** The reference queries file, checked before anything is searched. */
export function readReferenceQueries(raw: unknown): ReferenceQuery[] {
  const list =
    raw && typeof raw === 'object' && 'queries' in raw ? raw.queries : null;
  if (!Array.isArray(list) || list.length === 0) {
    fail('Le fichier des requêtes doit contenir une liste « queries ».');
  }
  const seen = new Set<string>();
  return list.map((item: unknown, index): ReferenceQuery => {
    const entry = (item ?? {}) as Record<string, unknown>;
    const where = `Requête n° ${index + 1}`;
    const id = entry.id;
    if (typeof id !== 'string' || id.trim() === '') {
      fail(`${where} : « id » manque.`);
    }
    if (seen.has(id)) fail(`${where} : l'id ${id} est déjà pris.`);
    seen.add(id);
    const q = entry.q;
    if (typeof q !== 'string' || q.trim().length < 2) {
      fail(`${id} : « q » doit avoir au moins 2 caractères.`);
    }
    const lat = entry.lat ?? null;
    const lng = entry.lng ?? null;
    if ((lat === null) !== (lng === null)) {
      fail(`${id} : « lat » et « lng » vont ensemble (ou null tous les deux).`);
    }
    if (lat !== null && !(isNumber(lat) && isNumber(lng))) {
      fail(`${id} : « lat » et « lng » sont des nombres en degrés.`);
    }
    const radius = entry.radius ?? null;
    if (radius !== null && !isNumber(radius)) {
      fail(`${id} : « radius » est un nombre de mètres, ou null.`);
    }
    return {
      id,
      q,
      lat: lat,
      lng: lng as number | null,
      radius: radius,
      need: typeof entry.need === 'string' ? entry.need : '',
    };
  });
}

/** The judgments file: query id → slugs judged relevant. */
export function readJudgments(raw: unknown): Judgments {
  const relevant =
    raw && typeof raw === 'object' && 'relevant' in raw ? raw.relevant : null;
  if (!relevant || typeof relevant !== 'object' || Array.isArray(relevant)) {
    fail('Le fichier des jugements doit contenir un objet « relevant ».');
  }
  const judgments: Judgments = {};
  for (const [id, slugs] of Object.entries(relevant)) {
    if (
      !Array.isArray(slugs) ||
      !slugs.every((slug) => typeof slug === 'string')
    ) {
      fail(`Jugements de ${id} : une liste de slugs est attendue.`);
    }
    judgments[id] = slugs;
  }
  return judgments;
}

/** One query run with one weight set. */
export interface QueryRun {
  setId: string;
  queryId: string;
  /** Slugs of the first results, best first. */
  top: string[];
  /** Compared with the weights in use for the same query. */
  overlap: number;
  sameFirst: boolean;
  sameOrder: boolean;
  /** Null without judgments for this query. */
  precision: number | null;
  /** Results among the first five that nobody judged. */
  unjudged: number | null;
  /**
   * At least 2 results with the weights in use. With 0 or 1, no weight can
   * change anything: such a query would look "stable" and say nothing.
   */
  comparable: boolean;
}

/** Results needed, with the weights in use, for the order to be able to change. */
export const MIN_RESULTS = 2;

/** Compares every run with the run of the weights in use. */
export function compareRuns(
  sets: WeightSet[],
  queries: ReferenceQuery[],
  tops: Map<string, string[]>,
  judgments: Judgments | null,
): QueryRun[] {
  const runs: QueryRun[] = [];
  for (const set of sets) {
    for (const query of queries) {
      const top = (tops.get(runKey(set.id, query.id)) ?? []).slice(0, TOP);
      const base = (tops.get(runKey(sets[0].id, query.id)) ?? []).slice(0, TOP);
      const judged = judgments?.[query.id];
      const relevant = judged ? new Set(judged) : null;
      runs.push({
        setId: set.id,
        queryId: query.id,
        top,
        overlap: overlapAt(top, base),
        sameFirst: top[0] === base[0],
        sameOrder: top.join(' ') === base.join(' '),
        precision: relevant ? precisionAt(top, relevant) : null,
        unjudged: relevant
          ? top.filter((slug) => !relevant.has(slug)).length
          : null,
        comparable: base.length >= MIN_RESULTS,
      });
    }
  }
  return runs;
}

/** Key of the map of results given to compareRuns. */
export function runKey(setId: string, queryId: string): string {
  return `${setId}\u0000${queryId}`;
}

export interface SetSummary {
  set: WeightSet;
  /** Over the comparable queries only; null if there is none. */
  meanOverlap: number | null;
  sameFirstShare: number | null;
  sameOrderShare: number | null;
  comparableQueries: number;
  /** Over the judged queries only; null if none is judged. */
  meanPrecision: number | null;
  judgedQueries: number;
  unjudged: number;
}

const mean = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((total, value) => total + value, 0) / values.length;

export function summarise(sets: WeightSet[], runs: QueryRun[]): SetSummary[] {
  return sets.map((set) => {
    const own = runs.filter((run) => run.setId === set.id);
    const comparable = own.filter((run) => run.comparable);
    const judged = own.filter((run) => run.precision !== null);
    return {
      set,
      meanOverlap: mean(comparable.map((run) => run.overlap)),
      sameFirstShare: mean(comparable.map((run) => (run.sameFirst ? 1 : 0))),
      sameOrderShare: mean(comparable.map((run) => (run.sameOrder ? 1 : 0))),
      comparableQueries: comparable.length,
      meanPrecision: mean(judged.map((run) => run.precision as number)),
      judgedQueries: judged.length,
      unjudged: judged.reduce((total, run) => total + (run.unjudged ?? 0), 0),
    };
  });
}

const percent = (share: number | null) =>
  share === null ? '—' : `${Math.round(share * 100)} %`;
const weightsCells = (w: ScoreWeights) =>
  CRITERIA.map((c) =>
    frenchNumber(w[c], w[c] * 100 === Math.round(w[c] * 100) ? 2 : 3),
  );

/** One line per weight set and query, for a spreadsheet (French Excel). */
export function toCsv(
  sets: WeightSet[],
  queries: ReferenceQuery[],
  runs: QueryRun[],
): string {
  const cell = (value: string) =>
    /[;"\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  const header = [
    'jeu',
    ...CRITERIA.map((c) => `poids_${c}`),
    'requete',
    'texte',
    'avec_position',
    'resultats',
    'recouvrement_5',
    'premier_identique',
    'ordre_identique',
    'precision_5',
    'non_juges',
    'comparable',
  ];
  const lines = [header.join(';')];
  for (const run of runs) {
    const set = sets.find((s) => s.id === run.setId) as WeightSet;
    const query = queries.find((q) => q.id === run.queryId) as ReferenceQuery;
    lines.push(
      [
        set.id,
        ...CRITERIA.map((c) => frenchNumber(set.weights[c], 4)),
        query.id,
        query.q,
        query.lat === null ? 'non' : 'oui',
        run.top.join(' '),
        frenchNumber(run.overlap, 2),
        run.sameFirst ? 'oui' : 'non',
        run.sameOrder ? 'oui' : 'non',
        run.precision === null ? '' : frenchNumber(run.precision, 2),
        run.unjudged === null ? '' : String(run.unjudged),
        run.comparable ? 'oui' : 'non',
      ]
        .map(cell)
        .join(';'),
    );
  }
  return lines.join('\n') + '\n';
}

export interface ReportContext {
  date: string;
  publishedListings: number;
}

/** The report, in French, ready to quote in the dissertation. */
export function toMarkdown(
  context: ReportContext,
  sets: WeightSet[],
  queries: ReferenceQuery[],
  runs: QueryRun[],
): string {
  const summaries = summarise(sets, runs);
  const variants = summaries.slice(1);
  const judged = summaries[0].judgedQueries;
  const comparable = summaries[0].comparableQueries;
  const withPosition = queries.filter((q) => q.lat !== null).length;
  const out: string[] = [];
  out.push('# Analyse de sensibilité des poids du score (ADR-034)', '');
  out.push(
    `- Date : ${context.date}`,
    `- Fiches publiées dans la base : ${context.publishedListings}`,
    `- Requêtes de référence : ${queries.length} (${withPosition} avec une position, ${queries.length - withPosition} sans)`,
    `- Jugements de pertinence : ${judged === 0 ? 'aucun (seule la stabilité est mesurée)' : `${judged} requête(s) jugée(s)`}`,
    `- Résultats comparés : les ${TOP} premiers de chaque requête`,
    `- Requêtes comparables : ${comparable} sur ${queries.length} (au moins ${MIN_RESULTS} résultats avec les poids actuels ; avec 0 ou 1, aucun poids ne peut rien changer, elles ne comptent pas dans les moyennes)`,
    '',
  );

  out.push('## Jeux de poids', '');
  out.push(
    `Chaque critère monte puis baisse de ${frenchNumber(STEP)} ; les trois autres gardent leurs proportions, pour que le total reste 1. Deux repères s'ajoutent : poids égaux, et score sans proximité.`,
    '',
  );
  out.push(
    `| Jeu | ${CRITERIA.map((c) => CRITERION_NAMES[c]).join(' | ')} |`,
    `|---|${CRITERIA.map(() => '---:').join('|')}|`,
  );
  for (const set of sets) {
    out.push(`| ${set.label} | ${weightsCells(set.weights).join(' | ')} |`);
  }
  out.push('');

  out.push('## Résultats par jeu de poids', '');
  if (comparable === 0) {
    out.push(
      "**Aucune requête comparable** : la base ne contient pas assez de fiches publiées qui répondent aux requêtes pour mesurer la sensibilité. Relancer l'analyse sur la base des fiches réelles.",
      '',
    );
  }
  const precisionHeader = judged > 0 ? ' P@5 moyenne | Non jugés |' : '';
  out.push(
    `| Jeu | Recouvrement moyen des ${TOP} premiers | 1er résultat identique | ${TOP} premiers dans le même ordre |${precisionHeader}`,
    `|---|---:|---:|---:|${judged > 0 ? '---:|---:|' : ''}`,
  );
  for (const s of summaries) {
    const precision =
      judged > 0
        ? ` ${s.meanPrecision === null ? '—' : frenchNumber(s.meanPrecision)} | ${s.unjudged} |`
        : '';
    out.push(
      `| ${s.set.label} | ${percent(s.meanOverlap)} | ${percent(s.sameFirstShare)} | ${percent(s.sameOrderShare)} |${precision}`,
    );
  }
  out.push('');

  out.push('## Requêtes les plus sensibles', '');
  out.push(
    'Recouvrement moyen sur tous les jeux modifiés, requêtes comparables seulement : plus il est bas, plus le choix des poids change les résultats de la requête.',
    '',
  );
  out.push(
    '| Requête | Texte | Position | Résultats (poids actuels) | Recouvrement moyen | Jeu le plus différent |',
    '|---|---|---|---:|---:|---|',
  );
  const sensitivity = queries.flatMap((query) => {
    const own = runs.filter(
      (run) => run.queryId === query.id && run.setId !== sets[0].id,
    );
    const worst = own.reduce<QueryRun | null>(
      (a, b) => (a === null || b.overlap < a.overlap ? b : a),
      null,
    );
    const base = runs.find(
      (run) => run.queryId === query.id && run.setId === sets[0].id,
    );
    if (!base?.comparable) return [];
    return [
      {
        query,
        count: base.top.length,
        meanOverlap: mean(own.map((run) => run.overlap)) ?? 1,
        worst,
      },
    ];
  });
  sensitivity.sort((a, b) => a.meanOverlap - b.meanOverlap);
  if (sensitivity.length === 0) out.push('| — | | | | | |');
  for (const row of sensitivity) {
    const worstSet =
      row.worst && row.worst.overlap < 1
        ? `${sets.find((s) => s.id === row.worst?.setId)?.label} (${percent(row.worst.overlap)})`
        : 'aucun';
    out.push(
      `| ${row.query.id} | ${row.query.q} | ${row.query.lat === null ? 'non' : 'oui'} | ${row.count} | ${percent(row.meanOverlap)} | ${worstSet} |`,
    );
  }
  out.push('');

  const few = runs.filter((run) => run.setId === sets[0].id && !run.comparable);
  out.push('## Lecture', '');
  out.push(
    `- **Recouvrement** : part des ${TOP} premiers résultats que l'on retrouve avec les poids actuels, quel que soit leur ordre (100 % : les mêmes fiches).`,
    '- **1er résultat identique** et **même ordre** : part des requêtes où la première fiche, ou toute la liste des cinq premières, ne change pas.',
  );
  if (comparable > 0) {
    out.push(
      `- Moyenne des ${variants.length} jeux modifiés : recouvrement ${percent(mean(variants.map((s) => s.meanOverlap as number)))}, 1er résultat identique ${percent(mean(variants.map((s) => s.sameFirstShare as number)))}.`,
    );
  }
  if (judged > 0) {
    out.push(
      `- **P@5** : fiches jugées pertinentes parmi les ${TOP} premières, divisé par ${TOP} (ADR-016). Une fiche que personne n'a jugée compte comme non pertinente : la colonne « Non jugés » dit combien il y en a ; s'il y en a, il faut les juger avant de conclure.`,
    );
  }
  if (few.length > 0) {
    out.push(
      `- Moins de ${MIN_RESULTS} résultats avec les poids actuels : ${few.map((run) => `${run.queryId} (${run.top.length})`).join(', ')}. Les poids ne changent pas quelles fiches sont trouvées, seulement leur ordre ; ces requêtes ne disent rien sur la sensibilité.`,
    );
  }
  out.push('');
  return out.join('\n');
}
