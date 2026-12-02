"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import {
  useVoiceSearch,
  VoiceButton,
  VoiceStatus,
} from "@/components/voice-search";
import { useUi } from "@/components/lang-provider";
import { CategoryOptions } from "./category-options";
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
 * commune and the service as small pills that search as soon as they
 * change. "Nearest first" is one of the filters below (search-filters.tsx).
 */
export function SearchForm({
  categories,
  communes,
  initial = {},
}: {
  categories: Category[];
  communes: Commune[];
  initial?: SearchCriteria;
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

      <div className="-mx-4 flex gap-2 no-scrollbar overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0">
        <PillSelect
          label={ui.search.activity}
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
        >
          <option value="">{ui.search.activity}</option>
          <CategoryOptions
            categories={categories}
            value="slug"
            wholeLabel={ui.search.wholeCategory}
          />
        </PillSelect>
        <PillSelect
          label={ui.search.commune}
          value={commune}
          onChange={(value) => {
            setCommune(value);
            apply({ ...criteria(), commune: value || undefined });
          }}
        >
          <option value="">{ui.search.commune}</option>
          {communes.map((item) => (
            <option key={item.slug} value={item.slug}>
              {item.name}
            </option>
          ))}
        </PillSelect>
        {services.length > 0 && (
          <PillSelect
            label={ui.search.service}
            value={service}
            onChange={(value) => {
              setService(value);
              apply({ ...criteria(), service: value || undefined });
            }}
          >
            <option value="">{ui.search.service}</option>
            {services.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </PillSelect>
        )}
      </div>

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

/**
 * A choice as a small pill: its name while nothing is chosen, the choice
 * in orange once made. A native list underneath, so the phone shows its
 * own picker.
 */
function PillSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  const chosen = value !== "";
  return (
    <span className="relative shrink-0">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-9 max-w-[12rem] appearance-none truncate rounded-full border pr-8 pl-3 text-sm font-medium ${
          chosen
            ? "border-accent bg-brand/10 text-accent"
            : "border-line bg-surface text-brown"
        }`}
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className={`pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 ${
          chosen ? "text-accent" : "text-muted"
        }`}
      />
    </span>
  );
}
