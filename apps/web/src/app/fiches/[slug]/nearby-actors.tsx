import { CompactCard } from "@/components/compact-card";
import type { SearchResult } from "@/lib/search";

/**
 * « Découvrez d'autres acteurs près d'ici » (ADR-105), at the foot of a
 * listing: whoever came for one actor, from a poster, a shared link or
 * Google, finds the others: the small cards of « À découvrir », on a row
 * that scrolls (ADR-111). Nothing when there is none.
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
      <h2 id="pres-d-ici" className="text-base font-semibold">
        {title}
      </h2>
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 no-scrollbar overflow-x-auto scroll-px-4 px-4 pb-2">
        {results.map((result) => (
          <li key={result.slug} className="w-[42%] shrink-0 snap-start">
            <CompactCard result={result} />
          </li>
        ))}
      </ul>
    </section>
  );
}
