import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createDatabasePool } from '../database/database.module';
import { createKysely } from '../database/kysely';
import { readDatabaseUrl } from '../database/load-env';
import { SearchService } from '../search/search.service';
import { runSensitivity } from './run-sensitivity';
import {
  readJudgments,
  readReferenceQueries,
  toCsv,
  toMarkdown,
  weightSets,
} from './sensitivity';

/*
 * Usage, from apps/api: npm run eval:sensitivity
 *   [-- --queries <file>] [--judgments <file>] [--out <folder>]
 *
 * Reads the database of DATABASE_URL, only reads it, and writes the report
 * (Markdown) and the table (CSV, for a spreadsheet) in evaluation/results.
 * The judgments are used when the file exists (ADR-034).
 */
function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 && process.argv[index + 1]
    ? process.argv[index + 1]
    : fallback;
}

const readJson = (file: string): unknown =>
  JSON.parse(readFileSync(file, 'utf8')) as unknown;

async function main(): Promise<void> {
  const queriesFile = resolve(
    option('queries', 'evaluation/reference-queries.json'),
  );
  const judgmentsFile = resolve(
    option('judgments', 'evaluation/judgments.json'),
  );
  const outDir = resolve(option('out', 'evaluation/results'));

  const queries = readReferenceQueries(readJson(queriesFile));
  const judgments = existsSync(judgmentsFile)
    ? readJudgments(readJson(judgmentsFile))
    : null;
  const sets = weightSets();

  const db = createKysely(createDatabasePool(readDatabaseUrl()));
  try {
    const search = new SearchService(db);
    const { count } = await db
      .selectFrom('establishments')
      .select((eb) => eb.fn.countAll<string>().as('count'))
      .where('publication_status', '=', 'PUBLISHED')
      .executeTakeFirstOrThrow();
    const runs = await runSensitivity(
      (query, weights) => search.search(query, weights),
      sets,
      queries,
      judgments,
    );

    const date = new Date().toISOString().slice(0, 10);
    mkdirSync(outDir, { recursive: true });
    const report = join(outDir, `sensibilite-${date}.md`);
    const table = join(outDir, `sensibilite-${date}.csv`);
    writeFileSync(
      report,
      toMarkdown(
        { date, publishedListings: Number(count) },
        sets,
        queries,
        runs,
      ),
    );
    // A byte-order mark, so that Excel reads the accents.
    writeFileSync(
      table,
      String.fromCharCode(0xfeff) + toCsv(sets, queries, runs),
    );
    console.log(
      `${queries.length} requêtes × ${sets.length} jeux de poids, sur ${count} fiches publiées.` +
        (judgments ? ' Jugements lus.' : ' Sans jugements : stabilité seule.'),
    );
    console.log(`Rapport : ${report}`);
    console.log(`Tableau : ${table}`);
  } finally {
    await db.destroy();
  }
}

// A wrong file or an unreachable database: the reason, without a stack.
main().catch((error: unknown) => {
  console.error(
    'Analyse impossible :',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
