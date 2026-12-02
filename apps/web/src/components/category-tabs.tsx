"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import type { Category } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { categoryName } from "@/lib/ui-text";

/**
 * The home page's categories in one place: two tabs across the whole width
 * (the activities, the neighbourhood's places), then a row of small picture
 * tiles that scrolls sideways and ends with "Tout voir". A tap shows that
 * category and its subcategories (ADR-065).
 */
export function CategoryTabs({
  groups,
  moreHref,
}: {
  groups: { label: string; categories: Category[] }[];
  moreHref: string;
}) {
  const ui = useUi();
  const id = useId();
  const shown = groups.filter((group) => group.categories.length > 0);
  const [selected, setSelected] = useState(0);
  if (shown.length === 0) return null;
  const current = shown[Math.min(selected, shown.length - 1)];

  return (
    <section className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label={ui.home.categories}
        className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-cream p-1"
      >
        {shown.map((group, index) => {
          const active = group === current;
          return (
            <button
              key={group.label}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={active}
              aria-controls={`${id}-panel`}
              onClick={() => setSelected(index)}
              className={`min-h-10 rounded-lg px-3 text-sm font-medium ${
                active ? "bg-surface text-accent shadow-soft" : "text-muted"
              }`}
            >
              {group.label}
            </button>
          );
        })}
      </div>
      <ul
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${shown.indexOf(current)}`}
        className="-mx-4 flex snap-x gap-2 no-scrollbar overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
      >
        {current.categories.map((category) => (
          <li key={category.slug} className="w-20 shrink-0 snap-start">
            <Link
              href={searchHref({ category: category.slug })}
              className="flex h-full flex-col items-center gap-1.5 rounded-xl p-1 text-center focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-cream">
                <CategoryArt slug={category.slug} size={44} />
              </span>
              <span className="text-xs leading-snug text-foreground">
                {categoryName(ui, category)}
              </span>
            </Link>
          </li>
        ))}
        {/* The last tile: every category, on the search page. */}
        <li className="w-20 shrink-0 snap-start">
          <Link
            href={moreHref}
            className="flex h-full flex-col items-center gap-1.5 rounded-xl p-1 text-center focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-accent/50 text-accent">
              <Icon name="arrowRight" size={22} />
            </span>
            <span className="text-xs leading-snug font-medium text-accent">
              {ui.home.seeAll}
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
