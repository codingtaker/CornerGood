"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import {
  useVoiceSearch,
  VoiceButton,
  VoiceStatus,
} from "@/components/voice-search";
import { useUi } from "@/components/lang-provider";
import { CategoryPicker, CommunePicker, ServicePicker } from "./search-pickers";
import { SearchFilters } from "./recherche/search-filters";
import type { CatalogueService, Category, Commune } from "@/lib/listings";
import {
  hasCriterion,
  MAX_QUERY_LENGTH,
  searchHref,
  type SearchCriteria,
} from "@/lib/search";

/**
 * What the visitor looks for, where (contract §4.1), above the results and
 * prefilled with the current search: one field, then the activity, the
 * commune and the service as pills; each opens a panel of large rows
 * (search-pickers.tsx) and a choice searches at once. With `filters`,
 * "Ouvert maintenant" and "Le plus proche" (search-filters.tsx) close the
 * same row, which scrolls sideways: one line above the results (ADR-110).
 */
export function SearchForm({
  categories,
  communes,
  initial = {},
  filters = false,
}: {
  categories: Category[];
  communes: Commune[];
  initial?: SearchCriteria;
  filters?: boolean;
}) {
  const router = useRouter();
  const ui = useUi();
  const [q, setQ] = useState(initial.q ?? "");
  const [category, setCategory] = useState(initial.category ?? "");
  const [service, setService] = useState(initial.service ?? "");
  // The catalogue of the chosen activity, with the activity it was read for.
  const [catalogue, setCatalogue] = useState<{
    category: string;
    services: CatalogueService[];
  } | null>(null);
  const [commune, setCommune] = useState(initial.commune ?? "");
  const [position, setPosition] = useState(
    initial.lat !== undefined && initial.lng !== undefined
      ? { lat: initial.lat, lng: initial.lng }
      : null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [filterMessage, setFilterMessage] = useState<string | null>(null);

  // Services belong to the activity (ADR-006, ADR-065): read again when it
  // changes. The API lets the browser keep the list a day (§8).
  useEffect(() => {
    if (!category) return;
    const controller = new AbortController();
    fetch(`/api/v1/services?category=${encodeURIComponent(category)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          services: CatalogueService[];
        };
        setCatalogue({ category, services: body.services });
      })
      // Without the list, the search still works by activity.
      .catch(() => undefined);
    return () => controller.abort();
  }, [category]);
  const services =
    category && catalogue?.category === category ? catalogue.services : [];

  function criteria(
    near = position,
    sort: SearchCriteria["sort"] = initial.sort,
  ): SearchCriteria {
    return {
      q: q.trim() || undefined,
      category: category || undefined,
      service: (category && service) || undefined,
      commune: commune || undefined,
      entityType: initial.entityType,
      view: initial.view,
      // The filters stay as they were; nearest first needs the position.
      open: initial.open,
      sort: near ? sort : undefined,
      ...(near ? near : {}),
    };
  }

  // Said instead of typed: the phrase replaces the words, then the search starts.
  const voice = useVoiceSearch((text) => {
    setQ(text);
    go({ ...criteria(), q: text });
  });

  function go(next: SearchCriteria) {
    // The map needs no criterion: it shows everything in the area.
    if (!hasCriterion(next) && next.view !== "map") {
      setMessage(ui.search.needCriterion);
      return;
    }
    setMessage(null);
    router.push(searchHref(next));
  }

  /** A pill changed: search at once, unless nothing is left to look for. */
  function apply(next: SearchCriteria) {
    if (hasCriterion(next) || next.view === "map") go(next);
  }

  return (
    <form
      role="search"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        go(criteria());
      }}
    >
      <div className="flex items-stretch gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface pr-1 pl-3 shadow-soft focus-within:ring-2 focus-within:ring-accent">
          <span className="sr-only">{ui.search.label}</span>
          <Icon name="search" size={20} className="shrink-0 text-muted" />
          <input
            type="search"
            name="q"
            value={q}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => setQ(event.target.value)}
            placeholder={ui.search.placeholder}
            className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none"
          />
          {voice.supported && (
            <VoiceButton listening={voice.listening} onClick={voice.toggle} />
          )}
        </label>
        <button
          type="submit"
          className="flex w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent"
        >
          <Icon name="search" size={20} />
          <span className="sr-only">{ui.search.submit}</span>
        </button>
      </div>
      <VoiceStatus listening={voice.listening} message={voice.message} />

      {/* One row of pills that scrolls sideways (ADR-110). */}
      <div className="-mx-4 flex gap-2 no-scrollbar overflow-x-auto px-4 pb-0.5">
        <CategoryPicker
          categories={categories}
          value={category}
          onChange={(value) => {
            setCategory(value);
            // A service of the old activity means nothing in the new one.
            setService("");
            apply({
              ...criteria(),
              category: value || undefined,
              service: undefined,
            });
          }}
        />
        <CommunePicker
          communes={communes}
          value={commune}
          onChange={(value) => {
            setCommune(value);
            apply({ ...criteria(), commune: value || undefined });
          }}
        />
        {services.length > 0 && (
          <ServicePicker
            services={services}
            value={service}
            onChange={(value) => {
              setService(value);
              apply({ ...criteria(), service: value || undefined });
            }}
          />
        )}
        {filters && (
          <SearchFilters criteria={initial} onMessage={setFilterMessage} />
        )}
      </div>
      {filterMessage && (
        <p role="alert" className="text-sm text-danger">
          {filterMessage}
        </p>
      )}

      {position && (
        <p className="flex items-center justify-between gap-2 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <Icon name="locate" size={16} className="text-accent" />
            {ui.search.aroundPosition}
          </span>
          <button
            type="button"
            className="min-h-9 font-medium text-accent underline"
            onClick={() => setPosition(null)}
          >
            {ui.search.remove}
          </button>
        </p>
      )}
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </form>
  );
}
