import Link from "next/link";
import { CategoryArt } from "@/components/category-art";
import type { Category } from "@/lib/listings";
import { searchHref } from "@/lib/search";

/**
 * First-level categories as large picture cards: the drawing says what it
 * is before the name is read. A tap shows that category and its
 * subcategories (ADR-065).
 */
export function CategoryGrid({
  title,
  categories,
}: {
  title: string;
  categories: Category[];
}) {
  if (categories.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="text-xl font-bold">{title}</h2>
      <ul className="grid grid-cols-3 gap-3">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={searchHref({ category: category.slug })}
              className="flex h-full min-h-28 flex-col items-center gap-2 rounded-2xl border border-foreground/10 bg-white p-2 text-center shadow-sm focus-visible:ring-2 focus-visible:ring-accent active:bg-brand/10"
            >
              <CategoryArt slug={category.slug} size={60} />
              <span className="text-sm leading-tight font-semibold text-brown">
                {category.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
