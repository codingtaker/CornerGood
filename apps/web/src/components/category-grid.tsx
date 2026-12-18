import Link from "next/link";
import { CategoryArt } from "@/components/category-art";
import { SectionTitle } from "@/components/page-header";
import type { Category } from "@/lib/listings";
import { searchHref } from "@/lib/search";
import { categoryName, fr, type UiText } from "@/lib/ui-text";

/**
 * First-level categories as round pictures, like the home page (ADR-110):
 * the drawing says what it is before the name is read. "row" scrolls
 * sideways, "grid" shows them all, four a row, without a white card
 * (Explorer). A tap shows that category and its subcategories (ADR-065).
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
    <section className="flex flex-col gap-3" aria-label={title}>
      <SectionTitle
        title={title}
        moreHref={moreHref}
        moreLabel={t.home.seeAll}
      />
      <ul
        className={
          layout === "row"
            ? "-mx-1 flex snap-x gap-3 no-scrollbar overflow-x-auto px-1 pb-1"
            : "grid grid-cols-4 gap-x-1 gap-y-3"
        }
      >
        {categories.map((category) => (
          <li
            key={category.slug}
            className={layout === "row" ? "w-20 shrink-0 snap-start" : ""}
          >
            <Link
              href={searchHref({ category: category.slug })}
              className="flex h-full flex-col items-center gap-1.5 rounded-xl p-1 text-center focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-cream">
                <CategoryArt slug={category.slug} size={40} />
              </span>
              <span className="text-xs leading-tight text-foreground [hyphens:auto]">
                {categoryName(t, category)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
