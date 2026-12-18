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
 * The home page's categories in one place: two tabs filling the row (the
 * activities, the neighbourhood's places) with "Tout voir" on their right,
 * then one row of round pictures that scrolls sideways; « Tout voir » leads
 * to all of them (ADR-109). A tap shows that category and its subcategories
 * (ADR-065).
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
      <div className="flex items-center gap-2">
        <div
          role="tablist"
          aria-label={ui.home.categories}
          className="grid flex-1 grid-cols-2 gap-1 rounded-xl border border-line bg-cream p-1"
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
                className={`min-h-10 rounded-lg px-1.5 text-[0.8125rem] font-medium whitespace-nowrap ${
                  active ? "bg-surface text-accent shadow-soft" : "text-muted"
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>
        <Link
          href={moreHref}
          className="flex min-h-10 shrink-0 items-center gap-1 text-sm font-medium text-accent"
        >
          {ui.home.seeAll}
          <Icon name="arrowRight" size={16} />
        </Link>
      </div>
      <ul
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-tab-${shown.indexOf(current)}`}
        className="-mx-4 flex snap-x gap-1 no-scrollbar overflow-x-auto scroll-px-4 px-4 pb-1 sm:mx-0 sm:px-0"
      >
        {current.categories.map((category) => (
          <li key={category.slug} className="w-20 shrink-0 snap-start">
            <Link
              href={searchHref({ category: category.slug })}
              className="flex h-full flex-col items-center gap-1.5 rounded-xl p-1 text-center focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-cream">
                <CategoryArt slug={category.slug} size={40} />
              </span>
              <span className="line-clamp-2 text-xs leading-tight text-foreground [hyphens:auto]">
                {categoryName(ui, category)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
