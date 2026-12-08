"use client";

import { SectionTitle } from "@/components/page-header";
import { ResultCard } from "@/components/result-card";
import { searchHref } from "@/lib/search";
import type { SearchResult } from "@/lib/search";
import { useUi } from "@/components/lang-provider";

/**
 * "À découvrir": a few activities of Grand Lomé, the most complete first
 * (photo, hours, services, second contact: the completeness part of the
 * score, ADR-064). Read by the server with the home page (lib/discover.ts,
 * ADR-088); nothing is shown if the search failed. The first photo comes
 * first: on a slow network it no longer shares the line with the others.
 */
export function DiscoverStrip({ results }: { results: SearchResult[] | null }) {
  const ui = useUi();
  if (results === null) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={ui.home.discover}>
      <SectionTitle
        title={ui.home.discover}
        moreHref={searchHref({ entityType: "BUSINESS" })}
        moreLabel={ui.home.seeAll}
      />
      {results.length === 0 ? (
        <p className="text-sm text-muted">{ui.home.discoverEmpty}</p>
      ) : (
        // Swiped sideways, one card and the edge of the next in view.
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 no-scrollbar overflow-x-auto px-4 pb-2">
          {results.map((result, index) => (
            <li key={result.slug} className="w-[82%] shrink-0 snap-center">
              <ResultCard
                result={result}
                className="h-full"
                priority={index === 0}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
