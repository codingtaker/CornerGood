"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import {
  useVoiceSearch,
  VoiceButton,
  VoiceStatus,
} from "@/components/voice-search";
import type { Category } from "@/lib/listings";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH, searchHref } from "@/lib/search";
import { categoryName, type UiText } from "@/lib/ui-text";
import { useUi } from "@/components/lang-provider";

/** Lowercase without accents, to match "ecran" with "Écran". */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Up to 4 categories whose name holds what is typed, first-level first; in
 * English, the English names of the first-level categories count too.
 */
export function suggestCategories(
  categories: Category[],
  typed: string,
  t?: UiText,
): Category[] {
  const words = fold(typed)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (words.length === 0) return [];
  return categories
    .filter((c) => {
      const names = [c.name, ...(t ? [categoryName(t, c)] : [])].map(fold);
      return words.some((word) => names.some((name) => name.includes(word)));
    })
    .sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)))
    .slice(0, 4);
}

/**
 * The search of the home page: one field with the magnifier, and, as
 * soon as two letters are typed, the matching activities with their
 * drawings, to tap instead of finishing the word.
 */
export function VisualSearch({ categories }: { categories: Category[] }) {
  const ui = useUi();
  const router = useRouter();
  const [q, setQ] = useState("");
  const listId = useId();
  const suggestions = suggestCategories(categories, q, ui);
  // Said instead of typed: shown in the field, then searched at once.
  const voice = useVoiceSearch((text) => {
    setQ(text);
    if (text.length >= MIN_QUERY_LENGTH) router.push(searchHref({ q: text }));
  });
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
      <label htmlFor={`${listId}-q`} className="sr-only">
        {ui.home.searchLabel}
      </label>
      <div className="flex items-stretch gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-surface pr-1 pl-3 shadow-soft focus-within:ring-2 focus-within:ring-accent">
          <Icon name="search" size={20} className="shrink-0 text-muted" />
          <input
            id={`${listId}-q`}
            type="search"
            name="q"
            value={q}
            maxLength={MAX_QUERY_LENGTH}
            onChange={(event) => setQ(event.target.value)}
            placeholder={ui.home.searchPlaceholder}
            aria-describedby={suggestions.length > 0 ? listId : undefined}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none"
          />
          {voice.supported && (
            <VoiceButton listening={voice.listening} onClick={voice.toggle} />
          )}
        </div>
        <button
          type="submit"
          className="flex w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent"
        >
          <Icon name="search" size={20} />
          <span className="sr-only">{ui.home.searchButton}</span>
        </button>
      </div>
      <VoiceStatus listening={voice.listening} message={voice.message} />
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
                className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left text-sm font-medium text-brown"
              >
                <CategoryArt
                  slug={category.slug}
                  parentSlug={parentOf(category)}
                  size={32}
                />
                {categoryName(ui, category)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
