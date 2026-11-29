"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import type { Category } from "@/lib/listings";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH, searchHref } from "@/lib/search";
import { ui } from "@/lib/ui-text";

/** Lowercase without accents, to match "ecran" with "Écran". */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Up to 4 categories whose name holds what is typed, first-level first. */
export function suggestCategories(
  categories: Category[],
  typed: string,
): Category[] {
  const words = fold(typed)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (words.length === 0) return [];
  return categories
    .filter((c) => words.some((word) => fold(c.name).includes(word)))
    .sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)))
    .slice(0, 4);
}

/**
 * The search of the home page: one large field with the magnifier, and, as
 * soon as two letters are typed, the matching activities with their
 * drawings, to tap instead of finishing the word.
 */
export function VisualSearch({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const listId = useId();
  const suggestions = suggestCategories(categories, q);
  const parentOf = (category: Category) =>
    categories.find((c) => c.id === category.parentId)?.slug ?? null;

  return (
    <form
      role="search"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const text = q.trim();
        if (text.length >= MIN_QUERY_LENGTH)
          router.push(searchHref({ q: text }));
      }}
    >
      <label htmlFor={`${listId}-q`} className="text-lg font-bold text-brown">
        {ui.home.searchLabel}
      </label>
      <div className="flex items-center gap-2 rounded-2xl border-2 border-brand bg-white p-2 focus-within:ring-2 focus-within:ring-accent">
        <Icon name="search" size={28} className="ml-1 shrink-0 text-accent" />
        <input
          id={`${listId}-q`}
          type="search"
          name="q"
          value={q}
          maxLength={MAX_QUERY_LENGTH}
          onChange={(event) => setQ(event.target.value)}
          placeholder={ui.home.searchPlaceholder}
          aria-describedby={suggestions.length > 0 ? listId : undefined}
          className="min-w-0 flex-1 bg-transparent py-2 text-lg outline-none"
        />
        <button
          type="submit"
          className="flex min-h-12 items-center gap-1 rounded-xl bg-accent px-4 font-semibold text-white"
        >
          <Icon name="search" size={20} />
          {ui.home.searchButton}
        </button>
      </div>
      {suggestions.length > 0 && (
        <ul
          id={listId}
          aria-label={ui.home.suggestions}
          className="flex flex-col gap-2"
        >
          {suggestions.map((category) => (
            <li key={category.slug}>
              <button
                type="button"
                onClick={() =>
                  router.push(searchHref({ category: category.slug }))
                }
                className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-brand/10 px-3 py-2 text-left font-semibold text-brown"
              >
                <CategoryArt
                  slug={category.slug}
                  parentSlug={parentOf(category)}
                  size={40}
                />
                {category.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
