import "server-only";
import { API_URL } from "./api-url";
import type { SearchPage, SearchResult } from "./search";

/**
 * Sent with the lists the site's pages ask for themselves: the API does not
 * count them as a visitor's search (ADR-105).
 */
export const SKIP_USAGE = { "X-CornerGood-Usage": "skip" };

/** How many listings "À découvrir" shows on the home page. */
export const DISCOVER_COUNT = 6;

/**
 * The listings of "À découvrir", read by the server with the rest of the
 * home page (ADR-088): in the browser, they waited for the page's scripts,
 * 6 s on a slow 3G network, before their photos could even start. Kept a
 * minute, so one search a minute at most, whatever the number of visits.
 * null when the search fails: the home page then shows nothing there.
 */
export async function loadDiscover(): Promise<SearchResult[] | null> {
  try {
    const response = await fetch(
      `${API_URL}/search?entityType=BUSINESS&limit=${DISCOVER_COUNT}`,
      { next: { revalidate: 60 }, headers: SKIP_USAGE },
    );
    if (!response.ok) return null;
    return ((await response.json()) as SearchPage).data;
  } catch {
    return null;
  }
}
