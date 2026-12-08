/*
 * The reference queries of H4 (ADR-086), as GET /admin/evaluation/queries
 * gives them: the file apps/api/evaluation/reference-queries.json, shared
 * with the sensitivity analysis (ADR-084). One click on a query fills the
 * comparison form with its words, position and radius.
 */
export interface ReferenceQuery {
  id: string;
  q: string;
  /** Degrees, or null for a query without a position. */
  lat: number | null;
  lng: number | null;
  /** Metres around the position; null for the default radius. */
  radius: number | null;
  need: string;
}

export const EVALUATION_PATH = "/admin/evaluation";

/** The page comparing the two methods on this query. */
export function referenceHref(query: ReferenceQuery): string {
  const params = new URLSearchParams({ ref: query.id, q: query.q });
  if (query.lat !== null && query.lng !== null) {
    params.set("position", `${query.lat}, ${query.lng}`);
    if (query.radius !== null) params.set("rayon", String(query.radius));
  }
  return `${EVALUATION_PATH}?${params}`;
}

/**
 * The reference query on screen: the one named by `ref`, as long as the
 * form still holds its words (typed again, it is a query of one's own).
 */
export function selectedReference(
  queries: ReferenceQuery[],
  ref: string | undefined,
  q: string,
): ReferenceQuery | null {
  const query = queries.find((item) => item.id === ref);
  return query && query.q === q ? query : null;
}
