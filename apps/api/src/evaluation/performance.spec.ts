import {
  percentile,
  pointNear,
  randomGenerator,
  seededUuid,
  summariseDurations,
  timedQueries,
  timingCsv,
  timingMarkdown,
  type VolumeTiming,
} from './performance';
import type { ReferenceQuery } from './sensitivity';

const reference = (id: string, q: string): ReferenceQuery => ({
  id,
  q,
  lat: null,
  lng: null,
  radius: null,
  need: '',
});

describe('randomGenerator', () => {
  it('gives the same draw for the same seed, between 0 and 1', () => {
    const a = randomGenerator(42);
    const b = randomGenerator(42);
    const draws = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(draws);
    expect(draws.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(randomGenerator(43)()).not.toBe(draws[0]);
  });
});

describe('seededUuid', () => {
  it('draws valid version 4 UUIDs, the same for the same seed (ADR-088)', () => {
    const a = randomGenerator(5);
    const b = randomGenerator(5);
    const ids = Array.from({ length: 50 }, () => seededUuid(a));
    expect(Array.from({ length: 50 }, () => seededUuid(b))).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
  });
});

describe('pointNear', () => {
  it('stays within the distance asked of the centre', () => {
    const random = randomGenerator(1);
    const centre = { lat: 6.13, lng: 1.22 };
    for (let i = 0; i < 200; i += 1) {
      const p = pointNear(random, centre, 1500);
      const dLat = (p.lat - centre.lat) * 111320;
      const dLng =
        (p.lng - centre.lng) * 111320 * Math.cos((6.13 * Math.PI) / 180);
      expect(Math.hypot(dLat, dLng)).toBeLessThanOrEqual(1501);
    }
  });
});

describe('timedQueries', () => {
  it('takes each reference query in turn, once without and once with a position', () => {
    const queries = timedQueries(
      randomGenerator(7),
      [reference('R01', 'plombier'), reference('R02', 'pharmacie')],
      [{ lat: 6.13, lng: 1.22 }],
      8,
    );
    expect(queries.map((q) => q.from)).toEqual([
      'R01',
      'R02',
      'R01',
      'R02',
      'R01',
      'R02',
      'R01',
      'R02',
    ]);
    expect(queries.map((q) => q.lat !== undefined)).toEqual([
      false,
      false,
      true,
      true,
      false,
      false,
      true,
      true,
    ]);
    expect(queries[2]).toMatchObject({ q: 'plombier' });
  });

  it('asks no position when no commune has a place', () => {
    const queries = timedQueries(
      randomGenerator(7),
      [reference('R01', 'plombier')],
      [],
      4,
    );
    expect(queries.every((q) => q.lat === undefined)).toBe(true);
  });
});

describe('percentile and summariseDurations', () => {
  it('takes the nearest rank', () => {
    const values = Array.from({ length: 100 }, (_, i) => 100 - i);
    expect(percentile(values, 0.5)).toBe(50);
    expect(percentile(values, 0.95)).toBe(95);
    expect(percentile([3], 0.95)).toBe(3);
    expect(percentile([], 0.5)).toBeNaN();
  });

  it('counts the searches under each landmark of Nielsen (0.1 s, 1 s)', () => {
    const s = summariseDurations([20, 80, 150, 900, 1200]);
    expect(s).toMatchObject({
      count: 5,
      medianMs: 150,
      p95Ms: 1200,
      maxMs: 1200,
      underInstant: 0.4,
      underFlow: 0.8,
    });
  });
});

describe('the report', () => {
  const volume: VolumeTiming = {
    listings: 1000,
    durations: [10, 20, 30, 40],
    queries: [
      { q: 'plombier', from: 'R01' },
      { q: 'pharmacie', from: 'R02' },
      { q: 'plombier', from: 'R01', lat: '6.13', lng: '1.22' },
      { q: 'pharmacie', from: 'R02', lat: '6.14', lng: '1.21' },
    ],
    totals: [50, 60, 4, 6],
  };

  it('writes one CSV line per search, for a French spreadsheet', () => {
    const lines = timingCsv([volume]).trim().split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[3]).toBe('1000;R01;plombier;oui;4;30,00');
  });

  it('gives the conditions, the values and the landmark, in French', () => {
    const report = timingMarkdown(
      {
        date: '2026-12-08',
        machine: 'Processeur, 8 cœurs',
        postgres: 'PostgreSQL 16.4',
        node: 'v22.20.0',
        seed: 1,
      },
      [volume],
    );
    expect(report).toContain('# Temps de réponse de la recherche');
    expect(report).toContain('Machine : Processeur, 8 cœurs');
    expect(report).toContain(
      '| 1 000 | 4 | 20,0 ms | 40,0 ms | 40,0 ms | 100 % | 100 % |',
    );
    // Without a position: 10 and 20 ms, 50 and 60 results.
    expect(report).toContain('| 1 000 | non | 10,0 ms | 20,0 ms | 50 |');
    expect(report).toContain('| 1 000 | oui | 30,0 ms | 40,0 ms | 4 |');
    expect(report).toContain('Nielsen, J. (1993) Usability Engineering');
    expect(report).toContain('pas de critère de réussite');
  });
});
