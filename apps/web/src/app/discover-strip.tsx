"use client";

import { useEffect, useState } from "react";
import { ResultCard } from "@/components/result-card";
import type { SearchPage, SearchResult } from "@/lib/search";
import { ui } from "@/lib/ui-text";

/** How many listings the home page shows. */
export const DISCOVER_COUNT = 6;

/**
 * "À découvrir": a few activities of Grand Lomé, the most complete first
 * (photo, hours, services, second contact: the completeness part of the
 * score, ADR-064). Asked from the browser like any search, so the home page
 * itself stays light; nothing is shown if the search fails.
 */
export function DiscoverStrip() {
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
      <h2 className="text-xl font-bold">{ui.home.discover}</h2>
      {results.length === 0 ? (
        <p className="text-sm opacity-80">{ui.home.discoverEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {results.map((result) => (
            <li key={result.slug}>
              <ResultCard result={result} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
