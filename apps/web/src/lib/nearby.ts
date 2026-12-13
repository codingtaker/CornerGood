import "server-only";
import { API_URL } from "./api-url";
import { SKIP_USAGE } from "./discover";
import type { SearchPage, SearchResult } from "./search";

/** How many other actors a listing shows at its foot. */
export const NEARBY_COUNT = 4;

async function search(query: string): Promise<SearchResult[]> {
  try {
    const response = await fetch(`${API_URL}/search?${query}`, {
      // Kept 5 minutes: one list per category and commune, whatever the
      // number of visits.
      next: { revalidate: 300 },
      headers: SKIP_USAGE,
    });
    if (!response.ok) return [];
    return ((await response.json()) as SearchPage).data;
  } catch {
    return [];
  }
}

/**
 * « Découvrez d'autres acteurs près d'ici » (ADR-105): the same activity in
 * the same commune first, then other activities of the commune. A visitor
 * who came for one actor finds the others. Never the listing itself.
 */
export async function loadNearby(
  slug: string,
  category: string,
  commune: string,
): Promise<SearchResult[]> {
  const same = new URLSearchParams({ category, commune, limit: "6" });
  const around = new URLSearchParams({ commune, limit: "8" });
  const [first, second] = await Promise.all([
    search(same.toString()),
    search(around.toString()),
  ]);
  const seen = new Set([slug]);
  const picked: SearchResult[] = [];
  for (const result of [...first, ...second]) {
    if (seen.has(result.slug)) continue;
    seen.add(result.slug);
    picked.push(result);
    if (picked.length === NEARBY_COUNT) break;
  }
  return picked;
}
