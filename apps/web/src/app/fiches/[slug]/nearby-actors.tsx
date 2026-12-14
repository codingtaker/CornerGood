import { ResultCard } from "@/components/result-card";
import type { SearchResult } from "@/lib/search";

/**
 * « Découvrez d'autres acteurs près d'ici » (ADR-105), at the foot of a
 * listing: whoever came for one actor, from a poster, a shared link or
 * Google, finds the others. Nothing when there is none.
 */
export function NearbyActors({
  results,
  title,
}: {
  results: SearchResult[];
  title: string;
}) {
  if (results.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="pres-d-ici">
      <h2 id="pres-d-ici" className="text-lg font-semibold">
        {title}
      </h2>
      <ul className="flex flex-col gap-3">
        {results.map((result) => (
          <li key={result.slug}>
            <ResultCard result={result} />
          </li>
        ))}
      </ul>
    </section>
  );
}
