"use client";

import { useEffect, useState } from "react";
import { SectionTitle } from "@/components/page-header";
import { ResultCard } from "@/components/result-card";
import { searchHref } from "@/lib/search";
import type { SearchPage, SearchResult } from "@/lib/search";
import { useUi } from "@/components/lang-provider";

/** How many listings the home page shows. */
export const DISCOVER_COUNT = 6;

/**
 * "À découvrir": a few activities of Grand Lomé, the most complete first
 * (photo, hours, services, second contact: the completeness part of the
 * score, ADR-064). Asked from the browser like any search, so the home page
 * itself stays light; nothing is shown if the search fails.
 */
export function DiscoverStrip() {
  const ui = useUi();
  const [results, setResults] = useState<SearchResult[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/v1/search?entityType=BUSINESS&limit=${DISCOVER_COUNT}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        setResults(((await response.json()) as SearchPage).data);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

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
          {results.map((result) => (
            <li key={result.slug} className="w-[82%] shrink-0 snap-center">
              <ResultCard result={result} className="h-full" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
