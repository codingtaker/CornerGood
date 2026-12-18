"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SAVED_AT_HEADER, savedAtLabel } from "@/lib/offline";
import { useUi } from "@/components/lang-provider";
import { ResultRow } from "@/components/result-row";
import { searchHref, type SearchCriteria, type SearchPage } from "@/lib/search";

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; page: SearchPage; savedAt: string | null };

/**
 * Asked from the browser, through the /api/v1 rewrite: the API then counts
 * the searches of each visitor, not those of the web server (§9), and the
 * position never goes through the pages' own server.
 */
export function SearchResults({
  criteria,
  query,
  subject,
}: {
  criteria: SearchCriteria;
  query: string;
  /** What is looked for, in words (« Réparation · Golfe 1 »), after the count. */
  subject?: string;
}) {
  const ui = useUi();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/v1/search?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (response.ok) {
          setState({
            kind: "done",
            page: body as SearchPage,
            // Set when the service worker answered from its copy (offline).
            savedAt: savedAtLabel(
              response.headers.get(SAVED_AT_HEADER),
              ui.offline.when,
            ),
          });
          return;
        }
        const message =
          (body as { message?: string } | null)?.message ?? ui.results.failed;
        setState({ kind: "error", message });
      })
      .catch((error: unknown) => {
        if ((error as Error).name === "AbortError") return;
        setState({
          kind: "error",
          message: ui.results.offline,
        });
      });
    return () => controller.abort();
  }, [query, ui]);

  if (state.kind === "loading") {
    return <p aria-live="polite">{ui.results.loading}</p>;
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-danger">
        {state.message}
      </p>
    );
  }

  const { data, meta } = state.page;
  const copyNote = state.savedAt && (
    <p role="status" className="text-sm text-warn">
      {ui.results.savedCopy(state.savedAt)}
    </p>
  );
  const lastPage = Math.max(1, Math.ceil(meta.total / meta.limit));
  if (meta.total === 0) {
    return (
      <div aria-live="polite" className="flex flex-col gap-2">
        {copyNote}
        <p className="font-semibold">{ui.results.none}</p>
        <p className="text-sm text-muted">{ui.results.noneHint}</p>
      </div>
    );
  }

  return (
    <section aria-live="polite" className="flex flex-col gap-3">
      {copyNote}
      <p className="text-sm text-muted">
        <span className="font-semibold text-brown">
          {ui.results.count(meta.total)}
        </span>
        {subject && ` · ${subject}`}
      </p>
      {/* Compact rows, four or five a screen (ADR-110). */}
      <ul className="flex flex-col gap-2">
        {data.map((result, index) => (
          <li key={result.slug}>
            <ResultRow result={result} priority={index === 0} />
          </li>
        ))}
      </ul>
      {lastPage > 1 && (
        <nav className="flex items-center justify-between text-sm">
          {meta.page > 1 ? (
            <Link
              href={searchHref({ ...criteria, page: meta.page - 1 })}
              className="font-semibold text-accent underline"
            >
              {ui.results.previous}
            </Link>
          ) : (
            <span />
          )}
          <span>{ui.results.page(meta.page, lastPage)}</span>
          {meta.page < lastPage ? (
            <Link
              href={searchHref({ ...criteria, page: meta.page + 1 })}
              className="font-semibold text-accent underline"
            >
              {ui.results.next}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </section>
  );
}
