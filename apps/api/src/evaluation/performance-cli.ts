import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, totalmem, type as osType, release } from 'node:os';
import { join, resolve } from 'node:path';
import { sql } from 'kysely';
import { createDatabasePool } from '../database/database.module';
import { createKysely } from '../database/kysely';
import { readDatabaseUrl, readOwnerDatabaseUrl } from '../database/load-env';
import { runMigrations } from '../database/migrator';
import { seedReferenceData } from '../database/seeder';
import { readSearchQuery } from '../search/search-input';
import { SearchService } from '../search/search.service';
import {
  randomGenerator,
  TIMED_SEARCHES,
  timedQueries,
  timingCsv,
  timingMarkdown,
  VOLUMES,
  WARM_UP_SEARCHES,
  type VolumeTiming,
} from './performance';
import { readReferenceQueries } from './sensitivity';
import { insertSyntheticListings } from './synthetic-listings';

/*
 * Usage, from apps/api: npm run eval:performance
 *
 * Times the search at 1,000 then 10,000 fictitious listings (ADR-085). It
 * EMPTIES the test database cornergood_test (same server as the owner URL of
 * the root .env), never another one: the name is checked before and after
 * connecting. Not at the same time as the database or browser tests, which
 * use cornergood_test too. The report (Markdown) and the table (CSV) go to
 * evaluation/results.
 */
const SEED = 20261208;
const SUFFIX = '_test';

function testDatabaseUrl(): string {
  const url = new URL(readOwnerDatabaseUrl());
  url.pathname = '/cornergood_test';
  const app = new URL(readDatabaseUrl());
  if (url.pathname === app.pathname && url.host === app.host) {
    throw new Error('Refus : la base de test est celle de DATABASE_URL.');
  }
  return url.toString();
}

async function main(): Promise<void> {
  const references = readReferenceQueries(
    JSON.parse(
      readFileSync(resolve('evaluation/reference-queries.json'), 'utf8'),
    ) as unknown,
  );
  const db = createKysely(createDatabasePool(testDatabaseUrl()));
  try {
    const { rows } = await sql<{
      name: string;
      version: string;
    }>`SELECT current_database() AS name, current_setting('server_version') AS version`.execute(
      db,
    );
    if (!rows[0].name.endsWith(SUFFIX)) {
      throw new Error(
        `Refus : connecté à « ${rows[0].name} », pas à une base de test.`,
      );
    }
    console.log('Base de test vidée, migrée et remplie…');
    await sql`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.execute(db);
    const { error } = await runMigrations(db, 'latest');
    if (error) throw new Error('Migrations impossibles', { cause: error });
    await seedReferenceData(db);

    const random = randomGenerator(SEED);
    const search = new SearchService(db);
    const centres = (
      await db
        .selectFrom('communes')
        .select([
          sql<number>`ST_Y(coalesce(centroid::geometry, ST_PointOnSurface(boundary::geometry)))`.as(
            'lat',
          ),
          sql<number>`ST_X(coalesce(centroid::geometry, ST_PointOnSurface(boundary::geometry)))`.as(
            'lng',
          ),
        ])
        .where((eb) =>
          eb.or([
            eb('centroid', 'is not', null),
            eb('boundary', 'is not', null),
          ]),
        )
        .execute()
    ).map((c) => ({ lat: Number(c.lat), lng: Number(c.lng) }));

    const volumes: VolumeTiming[] = [];
    let inserted = 0;
    for (const volume of VOLUMES) {
      await insertSyntheticListings(
        db,
        volume - inserted,
        random,
        references.map((r) => r.q),
        inserted,
      );
      inserted = volume;
      const queries = timedQueries(random, references, centres, TIMED_SEARCHES);
      for (const query of queries.slice(0, WARM_UP_SEARCHES)) {
        await search.search(readSearchQuery({ ...query }));
      }
      const durations: number[] = [];
      const totals: number[] = [];
      for (const query of queries) {
        const parsed = readSearchQuery({ ...query });
        const start = process.hrtime.bigint();
        const page = await search.search(parsed);
        durations.push(Number(process.hrtime.bigint() - start) / 1e6);
        totals.push(page.meta.total);
      }
      volumes.push({ listings: volume, durations, queries, totals });
      console.log(
        `${volume} fiches : ${TIMED_SEARCHES} recherches chronométrées.`,
      );
    }

    const date = new Date().toISOString().slice(0, 10);
    const cpu = cpus()[0];
    const conditions = {
      date,
      machine: `${cpu?.model.trim() ?? 'processeur inconnu'}, ${cpus().length} cœurs logiques, ${Math.round(totalmem() / 2 ** 30)} Go de mémoire, ${osType()} ${release()}`,
      postgres: `PostgreSQL ${rows[0].version} (PostGIS)`,
      node: process.version,
      seed: SEED,
    };
    const outDir = resolve('evaluation/results');
    mkdirSync(outDir, { recursive: true });
    const report = join(outDir, `performance-recherche-${date}.md`);
    const table = join(outDir, `performance-recherche-${date}.csv`);
    writeFileSync(report, timingMarkdown(conditions, volumes));
    writeFileSync(table, String.fromCharCode(0xfeff) + timingCsv(volumes));
    console.log(`Rapport : ${report}`);
    console.log(`Tableau : ${table}`);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Mesure impossible :',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
