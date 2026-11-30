import Link from "next/link";
import { CategoryArt } from "@/components/category-art";
import { SectionTitle } from "@/components/page-header";
import type { Category } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { categoryName, fr, type UiText } from "@/lib/ui-text";

/**
 * First-level categories as rounded picture tiles in a white card: the
 * drawing says what it is before the name is read. "row" scrolls sideways
 * (home page), "grid" shows them all (Explorer). A tap shows that category
 * and its subcategories (ADR-065).
 */
export function CategoryGrid({
  title,
  categories,
  layout = "grid",
  moreHref,
  t = fr,
}: {
  title: string;
  categories: Category[];
  layout?: "row" | "grid";
  moreHref?: string;
  /** The words of the visitor's language. */
  t?: UiText;
}) {
  if (categories.length === 0) return null;
  return (
    <section className="card flex flex-col gap-3" aria-label={title}>
      <SectionTitle
        title={title}
        moreHref={moreHref}
        moreLabel={t.home.seeAll}
      />
      <ul
        className={
          layout === "row"
            ? "-mx-1 flex snap-x gap-3 no-scrollbar overflow-x-auto px-1 pb-1"
            : "grid grid-cols-3 gap-3"
        }
      >
        {categories.map((category) => (
          <li
            key={category.slug}
            className={layout === "row" ? "w-24 shrink-0 snap-start" : ""}
          >
            <Link
              href={searchHref({ category: category.slug })}
              className="flex h-full flex-col items-center gap-2 rounded-2xl p-1 text-center focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
            >
              <span className="flex h-20 w-20 items-center justify-center rounded-[1.25rem] bg-cream">
                <CategoryArt slug={category.slug} size={64} />
              </span>
              <span className="text-sm leading-tight font-semibold text-brown">
                {categoryName(t, category)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
