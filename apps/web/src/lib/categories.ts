import type { Category } from "./listings";

/** A first-level category with its subcategories (ADR-065). */
export interface CategoryGroup {
  category: Category;
  children: Category[];
}

/**
 * Builds the two levels from the flat list of GET /categories, keeping its
 * order. A subcategory whose parent is not in the list is left out: the API
 * hides it with its parent, and so does the form.
 */
export function groupCategories(categories: Category[]): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const category of categories) {
    if (category.parentId === null) {
      groups.set(category.id, { category, children: [] });
    }
  }
  for (const category of categories) {
    if (category.parentId !== null) {
      groups.get(category.parentId)?.children.push(category);
    }
  }
  return [...groups.values()];
}

/** First-level categories only, for the links of the home page. */
export function firstLevel(categories: Category[]): Category[] {
  return categories.filter((category) => category.parentId === null);
}
