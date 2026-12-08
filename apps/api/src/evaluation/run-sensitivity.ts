import { readSearchQuery } from '../search/search-input';
import type { ScoreWeights, SearchPage } from '../search/search.service';
import type { SearchQuery } from '../search/search-input';
import {
  compareRuns,
  runKey,
  TOP,
  type Judgments,
  type QueryRun,
  type ReferenceQuery,
  type WeightSet,
} from './sensitivity';

/** The multi-criteria search with chosen weights: SearchService.search. */
export type WeightedSearch = (
  query: SearchQuery,
  weights: ScoreWeights,
) => Promise<SearchPage>;

/** A reference query as the public search reads it, five results asked. */
export function searchQueryOf(query: ReferenceQuery): SearchQuery {
  const raw: Record<string, string> = { q: query.q, limit: String(TOP) };
  if (query.lat !== null && query.lng !== null) {
    raw.lat = String(query.lat);
    raw.lng = String(query.lng);
    if (query.radius !== null) raw.radius = String(query.radius);
  }
  return readSearchQuery(raw);
}

/**
 * Runs every reference query with every weight set (ADR-034) and compares
 * each run with the weights in use, the first set.
 */
export async function runSensitivity(
  search: WeightedSearch,
  sets: WeightSet[],
  queries: ReferenceQuery[],
  judgments: Judgments | null,
): Promise<QueryRun[]> {
  const tops = new Map<string, string[]>();
  for (const query of queries) {
    const searchQuery = searchQueryOf(query);
    for (const set of sets) {
      const page = await search(searchQuery, set.weights);
      tops.set(
        runKey(set.id, query.id),
        page.data.map((result) => result.slug),
      );
    }
  }
  return compareRuns(sets, queries, tops, judgments);
}
