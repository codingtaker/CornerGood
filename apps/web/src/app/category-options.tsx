import { groupCategories } from "@/lib/categories";
import type { Category } from "@/lib/listings";

/**
 * The options of a category list, grouped by first-level category (ADR-065):
 * a native <select> shows the groups on a phone without any extra screen.
 * A group also offers its category itself, for an activity that fits none
 * of the subcategories ("Restauration (autre)") or, in a search, for the
 * whole group ("Toute la catégorie Restauration").
 */
export function CategoryOptions({
  categories,
  value,
  wholeLabel,
}: {
  categories: Category[];
  /** What the option sends: the id (forms of a listing) or the slug (search). */
  value: "id" | "slug";
  /** Label of the option for the first-level category itself. */
  wholeLabel: (name: string) => string;
}) {
  return groupCategories(categories).map(({ category, children }) =>
    children.length === 0 ? (
      <option key={category.id} value={category[value]}>
        {category.name}
      </option>
    ) : (
      <optgroup key={category.id} label={category.name}>
        {children.map((child) => (
          <option key={child.id} value={child[value]}>
            {child.name}
          </option>
        ))}
        <option value={category[value]}>{wholeLabel(category.name)}</option>
      </optgroup>
    ),
  );
}
