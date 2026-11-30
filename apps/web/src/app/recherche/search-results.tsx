"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SAVED_AT_HEADER, savedAtLabel } from "@/lib/offline";
import { ResultCard } from "@/components/result-card";
import {
  countLabel,
  searchHref,
  type SearchCriteria,
  type SearchPage,
} from "@/lib/search";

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
}: {
  criteria: SearchCriteria;
  query: string;
}) {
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
            savedAt: savedAtLabel(response.headers.get(SAVED_AT_HEADER)),
          });
          return;
        }
        const message =
          (body as { message?: string } | null)?.message ??
          "La recherche n'a pas abouti. Réessayez dans un instant.";
        setState({ kind: "error", message });
      })
      .catch((error: unknown) => {
        if ((error as Error).name === "AbortError") return;
        setState({
          kind: "error",
          message: "Pas de connexion. Vérifiez le réseau, puis réessayez.",
        });
      });
    return () => controller.abort();
  }, [query]);

  if (state.kind === "loading") {
    return <p aria-live="polite">Recherche en cours…</p>;
  }
  if (state.kind === "error") {
    return (
      <p role="alert" className="text-red-700">
        {state.message}
      </p>
    );
  }

  const { data, meta } = state.page;
  const copyNote = state.savedAt && (
    <p role="status" className="text-sm text-amber-900">
      Hors ligne : résultats enregistrés {state.savedAt}.
    </p>
  );
  const lastPage = Math.max(1, Math.ceil(meta.total / meta.limit));
  if (meta.total === 0) {
    return (
      <div aria-live="polite" className="flex flex-col gap-2">
        {copyNote}
        <p className="font-semibold">Aucune activité trouvée.</p>
        <p className="text-sm text-muted">
          Essayez un autre mot, une autre commune, ou retirez un critère.
        </p>
      </div>
    );
  }

  return (
    <section aria-live="polite" className="flex flex-col gap-3">
      {copyNote}
      <p className="text-sm text-muted">{countLabel(meta.total)}</p>
      <ul className="flex flex-col gap-3">
        {data.map((result) => (
          <li key={result.slug}>
            <ResultCard result={result} />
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
              Page précédente
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {meta.page} sur {lastPage}
          </span>
          {meta.page < lastPage ? (
            <Link
              href={searchHref({ ...criteria, page: meta.page + 1 })}
              className="font-semibold text-accent underline"
            >
              Page suivante
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </section>
  );
}
