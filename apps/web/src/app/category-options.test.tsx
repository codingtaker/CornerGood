import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Category } from "@/lib/listings";
import { CategoryOptions } from "./category-options";

const categories: Category[] = [
  {
    id: "r",
    slug: "restauration",
    name: "Restauration",
    applicableTo: "BUSINESS",
    parentId: null,
  },
  {
    id: "m",
    slug: "maquis",
    name: "Maquis",
    applicableTo: "BUSINESS",
    parentId: "r",
  },
  {
    id: "b",
    slug: "bibliotheque",
    name: "Bibliothèque",
    applicableTo: "COMMUNITY",
    parentId: null,
  },
];

describe("CategoryOptions", () => {
  afterEach(cleanup);

  it("groups subcategories and offers the category itself last", () => {
    render(
      <select aria-label="Catégorie">
        <CategoryOptions
          categories={categories}
          value="id"
          wholeLabel={(name) => `${name} (autre)`}
        />
      </select>,
    );
    const group = screen.getByRole("group", { name: "Restauration" });
    const options = within(group).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Maquis",
      "Restauration (autre)",
    ]);
    expect(options.map((option) => option.getAttribute("value"))).toEqual([
      "m",
      "r",
    ]);
    // A category without subcategories is a plain option.
    expect(
      screen.getByRole("option", { name: "Bibliothèque" }).parentElement
        ?.tagName,
    ).toBe("SELECT");
  });

  it("sends slugs for a search", () => {
    render(
      <select aria-label="Activité">
        <CategoryOptions
          categories={categories}
          value="slug"
          wholeLabel={(name) => `Toute la catégorie ${name}`}
        />
      </select>,
    );
    expect(
      screen
        .getByRole("option", { name: "Toute la catégorie Restauration" })
        .getAttribute("value"),
    ).toBe("restauration");
    expect(
      screen.getByRole("option", { name: "Maquis" }).getAttribute("value"),
    ).toBe("maquis");
  });
});
