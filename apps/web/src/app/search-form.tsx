"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { capturePosition } from "@/lib/geolocation";
import { CategoryOptions } from "./category-options";
import type { CatalogueService, Category, Commune } from "@/lib/listings";
import {
  hasCriterion,
  MAX_QUERY_LENGTH,
  searchHref,
  type SearchCriteria,
} from "@/lib/search";

/**
 * What the visitor looks for, where (contract §4.1). Used on the home page
 * and above the results, prefilled there with the current search.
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
  const [locating, setLocating] = useState(false);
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

  function go(next: SearchCriteria) {
    // The map needs no criterion: it shows everything in the area.
    if (!hasCriterion(next) && next.view !== "map") {
      setMessage(
        "Tapez au moins 2 lettres, ou choisissez une activité ou une commune.",
      );
      return;
    }
    setMessage(null);
    router.push(searchHref(next));
  }

  async function aroundMe() {
    setLocating(true);
    setMessage(null);
    try {
      const { lat, lng } = await capturePosition();
      setPosition({ lat, lng });
      // Around me: the nearest first.
      go(criteria({ lat, lng }, "distance"));
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setLocating(false);
    }
  }

  return (
    <form
      role="search"
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        go(criteria());
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-brown">Que cherchez-vous ?</span>
        <span className="flex items-center gap-2 rounded-2xl border-2 border-brand bg-white px-3 focus-within:ring-2 focus-within:ring-accent">
          <Icon name="search" size={24} className="shrink-0 text-accent" />
          <input
            type="search"
            name="q"
            value={q}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Couturière, écran de téléphone, pharmacie…"
            className="min-w-0 flex-1 bg-transparent py-3 outline-none"
          />
        </span>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span>Activité</span>
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              // A service of the old activity means nothing in the new one.
              setService("");
            }}
            className="rounded-md border border-foreground/20 px-2 py-2"
          >
            <option value="">Toutes</option>
            <CategoryOptions
              categories={categories}
              value="slug"
              wholeLabel={(name) => `Toute la catégorie ${name}`}
            />
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>Commune</span>
          <select
            value={commune}
            onChange={(event) => setCommune(event.target.value)}
            className="rounded-md border border-foreground/20 px-2 py-2"
          >
            <option value="">Tout le Grand Lomé</option>
            {communes.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {services.length > 0 && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="flex items-center gap-1 font-semibold">
            <Icon name="checkCircle" size={18} className="text-accent" />
            Service
          </span>
          <select
            value={service}
            onChange={(event) => setService(event.target.value)}
            className="rounded-md border border-foreground/20 px-2 py-2"
          >
            <option value="">Tous les services</option>
            {services.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {position && (
        <p className="flex items-center justify-between rounded-md bg-accent/10 px-3 py-2 text-sm">
          Autour de ma position
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => setPosition(null)}
          >
            Retirer
          </button>
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-accent px-3 font-semibold text-white"
        >
          <Icon name="search" size={22} />
          Rechercher
        </button>
        <button
          type="button"
          onClick={() => void aroundMe()}
          disabled={locating}
          className="flex min-h-14 items-center justify-center gap-2 rounded-2xl border-2 border-accent px-3 font-semibold text-accent disabled:opacity-60"
        >
          <Icon name="locate" size={22} />
          {locating ? "Position…" : "Autour de moi"}
        </button>
      </div>
      {message && (
        <p role="alert" className="text-sm text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}
