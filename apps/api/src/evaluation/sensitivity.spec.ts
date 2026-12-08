import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SCORE_WEIGHTS, type ScoreWeights } from '../search/search.service';
import { runSensitivity, searchQueryOf } from './run-sensitivity';
import {
  compareRuns,
  CRITERIA,
  overlapAt,
  precisionAt,
  readJudgments,
  readReferenceQueries,
  runKey,
  summarise,
  toCsv,
  toMarkdown,
  weightSets,
  type ReferenceQuery,
} from './sensitivity';

const sum = (w: ScoreWeights) => CRITERIA.reduce((total, c) => total + w[c], 0);

describe('weightSets', () => {
  const sets = weightSets();

  it('starts with the weights in use, then moves one criterion at a time', () => {
    expect(sets[0]).toEqual({
      id: 'actuels',
      label: 'Poids actuels',
      weights: SCORE_WEIGHTS,
    });
    expect(sets.map((set) => set.id)).toEqual([
      'actuels',
      'category+0.1',
      'category-0.1',
      'service+0.1',
      'service-0.1',
      'proximity+0.1',
      'proximity-0.1',
      'completeness+0.1',
      'completeness-0.1',
      'egaux',
      'sans-proximite',
    ]);
  });

  it('keeps the total at 1 and the other criteria in proportion', () => {
    for (const set of sets) expect(sum(set.weights)).toBeCloseTo(1, 10);
    const up = sets.find((set) => set.id === 'category+0.1')?.weights;
    // 0.30 / 0.20 / 0.10 share 0.50 instead of 0.60, as 3 / 2 / 1.
    expect(up).toEqual({
      category: 0.5,
      service: 0.25,
      proximity: 0.1667,
      completeness: 0.0833,
    });
    const none = sets.find((set) => set.id === 'sans-proximite')?.weights;
    expect(none?.proximity).toBe(0);
    expect(none?.category).toBe(0.5);
  });

  it('leaves out a weight that would go below 0, and twin sets', () => {
    const sets = weightSets({
      category: 0.5,
      service: 0.3,
      proximity: 0.2,
      completeness: 0,
    });
    expect(sets.some((set) => set.id === 'completeness-0.1')).toBe(false);
    // "Without proximity" is not repeated when proximity 0.2 − 0.2 … only
    // once per distinct set of weights.
    const keys = sets.map((set) => JSON.stringify(set.weights));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('overlapAt and precisionAt', () => {
  it('counts the shared listings among the first five, whatever their order', () => {
    expect(
      overlapAt(['a', 'b', 'c', 'd', 'e'], ['e', 'd', 'c', 'b', 'a']),
    ).toBe(1);
    expect(
      overlapAt(['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'x', 'y', 'z']),
    ).toBe(0.4);
    // Only the first five count.
    expect(
      overlapAt(['a', 'b', 'c', 'd', 'e', 'f'], ['f', 'b', 'c', 'd', 'e']),
    ).toBe(0.8);
    // The longer list divides; two empty lists are the same.
    expect(overlapAt(['a'], ['a', 'b'])).toBe(0.5);
    expect(overlapAt([], [])).toBe(1);
  });

  it('divides by five even with fewer results (ADR-016)', () => {
    expect(precisionAt(['a', 'b'], new Set(['a', 'b']))).toBe(0.4);
    expect(precisionAt(['a', 'b', 'c', 'd', 'e', 'f'], new Set(['f']))).toBe(0);
  });
});

describe('the files', () => {
  it('reads the reference queries of the repository', () => {
    const raw = JSON.parse(
      readFileSync(
        join(__dirname, '../../evaluation/reference-queries.json'),
        'utf8',
      ),
    ) as unknown;
    const queries = readReferenceQueries(raw);
    expect(queries).toHaveLength(20);
    expect(queries[0]).toMatchObject({
      id: 'R01',
      q: 'réparer écran téléphone',
    });
    // Each is a query the public search accepts.
    for (const query of queries)
      expect(() => searchQueryOf(query)).not.toThrow();
  });

  it('reads the model of the judgments file', () => {
    const raw = JSON.parse(
      readFileSync(
        join(__dirname, '../../evaluation/judgments.example.json'),
        'utf8',
      ),
    ) as unknown;
    expect(readJudgments(raw).R02).toEqual([]);
  });

  it('says what is wrong in a file, before anything is searched', () => {
    expect(() => readReferenceQueries({})).toThrow(/queries/);
    expect(() =>
      readReferenceQueries({ queries: [{ id: 'R1', q: 'a' }] }),
    ).toThrow(/R1 : « q »/);
    expect(() =>
      readReferenceQueries({
        queries: [
          { id: 'R1', q: 'plombier' },
          { id: 'R1', q: 'pharmacie' },
        ],
      }),
    ).toThrow(/déjà pris/);
    expect(() =>
      readReferenceQueries({
        queries: [{ id: 'R1', q: 'plombier', lat: 6.1 }],
      }),
    ).toThrow(/vont ensemble/);
    expect(() => readJudgments({ relevant: { R1: 'a' } })).toThrow(/R1/);
  });
});

describe('the analysis', () => {
  const queries: ReferenceQuery[] = [
    { id: 'R1', q: 'plombier', lat: 6.13, lng: 1.22, radius: null, need: '' },
    { id: 'R2', q: 'pharmacie', lat: null, lng: null, radius: null, need: '' },
  ];
  const sets = weightSets().slice(0, 3);

  it('runs every query with every set, five results asked', async () => {
    const asked: { q: string; limit: number; near: boolean; w: number }[] = [];
    const runs = await runSensitivity(
      (query, weights) => {
        asked.push({
          q: query.words.join(' '),
          limit: query.limit,
          near: query.near !== null,
          w: weights.category,
        });
        // A heavier category puts "b" first.
        const data = weights.category > 0.45 ? ['b', 'a'] : ['a', 'b'];
        return Promise.resolve({
          data: data.map((slug) => ({ slug })),
          meta: { page: 1, limit: 5, total: 2 },
        } as never);
      },
      sets,
      queries,
      { R1: ['b'] },
    );
    expect(asked).toHaveLength(6);
    expect(asked.every((a) => a.limit === 5)).toBe(true);
    expect(asked.filter((a) => a.near)).toHaveLength(3);

    const up = runs.find(
      (r) => r.setId === 'category+0.1' && r.queryId === 'R1',
    );
    expect(up).toMatchObject({
      top: ['b', 'a'],
      overlap: 1,
      sameFirst: false,
      sameOrder: false,
      precision: 0.2,
      unjudged: 1,
    });
    // R2 has no judgments.
    expect(runs.find((r) => r.queryId === 'R2')?.precision).toBeNull();
  });

  const tops = new Map<string, string[]>([
    [runKey('actuels', 'R1'), ['a', 'b', 'c']],
    [runKey('category+0.1', 'R1'), ['a', 'x', 'c']],
    [runKey('category-0.1', 'R1'), ['a', 'b', 'c']],
    [runKey('actuels', 'R2'), []],
    [runKey('category+0.1', 'R2'), []],
    [runKey('category-0.1', 'R2'), []],
  ]);

  it('sums up each set over the queries where weights can change something', () => {
    const runs = compareRuns(sets, queries, tops, null);
    const [base, up] = summarise(sets, runs);
    // R2 found nothing: it would look stable and is left out.
    expect(base.comparableQueries).toBe(1);
    expect(base.meanOverlap).toBe(1);
    expect(up.meanOverlap).toBeCloseTo(2 / 3, 10);
    expect(up.sameFirstShare).toBe(1);
    expect(up.sameOrderShare).toBe(0);
    expect(up.meanPrecision).toBeNull();
  });

  it('says when no query can measure anything', () => {
    const single = new Map<string, string[]>(
      sets.flatMap((set) => [
        [runKey(set.id, 'R1'), ['a']],
        [runKey(set.id, 'R2'), []],
      ]),
    );
    const runs = compareRuns(sets, queries, single, null);
    expect(summarise(sets, runs)[1].meanOverlap).toBeNull();
    const report = toMarkdown(
      { date: '2026-12-08', publishedListings: 2 },
      sets,
      queries,
      runs,
    );
    expect(report).toContain('Requêtes comparables : 0 sur 2');
    expect(report).toContain('**Aucune requête comparable**');
    expect(report).toContain('| Poids actuels | — | — | — |');
    expect(report).toContain(
      'Moins de 2 résultats avec les poids actuels : R1 (1), R2 (0).',
    );
    expect(report).not.toContain('Moyenne des');
  });

  it('writes a CSV for a French spreadsheet and a report in French', () => {
    const runs = compareRuns(sets, queries, tops, { R1: ['a', 'c'] });
    const csv = toCsv(sets, queries, runs);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(1 + 6);
    expect(lines[0].split(';')).toContain('recouvrement_5');
    expect(lines[3]).toBe(
      'category+0.1;0,5000;0,2500;0,1667;0,0833;R1;plombier;oui;a x c;0,67;oui;non;0,40;1;oui',
    );

    const report = toMarkdown(
      { date: '2026-12-08', publishedListings: 12 },
      sets,
      queries,
      runs,
    );
    expect(report).toContain('# Analyse de sensibilité des poids du score');
    expect(report).toContain('Fiches publiées dans la base : 12');
    expect(report).toContain('| Poids actuels | 0,40 | 0,30 | 0,20 | 0,10 |');
    expect(report).toContain(
      '| Catégorie +0,10 | 0,50 | 0,25 | 0,167 | 0,083 |',
    );
    expect(report).toContain('P@5 moyenne');
    expect(report).toContain('Requêtes comparables : 1 sur 2');
    // Only R1 is in the table of sensitive queries; R2 is said apart.
    expect(report).toContain(
      '| R1 | plombier | oui | 3 | 83 % | Catégorie +0,10 (67 %) |',
    );
    expect(report).not.toContain('| R2 |');
    expect(report).toContain(
      'Moins de 2 résultats avec les poids actuels : R2 (0).',
    );
  });
});
