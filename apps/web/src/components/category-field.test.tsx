import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Category } from "@/lib/listings";
import { CategoryField } from "./category-field";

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
    id: "c",
    slug: "commerce",
    name: "Commerce",
    applicableTo: "BUSINESS",
    parentId: null,
  },
];

afterEach(cleanup);

function submitted(form: HTMLFormElement) {
  return new FormData(form).get("categoryId");
}

describe("the category of a listing", () => {
  it("is chosen in two steps and goes with the form by its id", () => {
    const { container } = render(
      <form>
        <CategoryField name="categoryId" categories={categories} />
      </form>,
    );
    const form = container.querySelector("form") as HTMLFormElement;
    expect(submitted(form)).toBe("");
    const field = screen.getByRole("button", { name: "Catégorie" });
    expect(field.textContent).toContain("Choisissez une catégorie");

    fireEvent.click(field);
    const dialog = screen.getByRole("dialog", {
      name: "Choisir une catégorie",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /^Restauration/ }),
    );
    // Second step: the subcategories, then the category alone, last.
    const rows = within(dialog)
      .getAllByRole("listitem")
      .map((row) => (row.textContent ?? "").trim());
    expect(rows).toEqual(["Maquis", "Restauration (autre)"]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Maquis" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(submitted(form)).toBe("m");
    // The choice, with its category under it.
    expect(field.textContent).toContain("Maquis");
    expect(field.textContent).toContain("Restauration");
    expect(field.textContent).toContain("Changer");
  });

  it("takes a category without subcategories at once", () => {
    const { container } = render(
      <form>
        <CategoryField name="categoryId" categories={categories} />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Catégorie" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /^Commerce/,
      }),
    );
    expect(submitted(container.querySelector("form") as HTMLFormElement)).toBe(
      "c",
    );
  });

  it("starts from the listing's category, and drops one it may not take", () => {
    const { container, rerender } = render(
      <form>
        <CategoryField
          name="categoryId"
          categories={categories}
          defaultValue="m"
        />
      </form>,
    );
    const form = container.querySelector("form") as HTMLFormElement;
    expect(submitted(form)).toBe("m");
    // Reopened on a subcategory, the panel shows its group.
    fireEvent.click(screen.getByRole("button", { name: "Catégorie" }));
    expect(
      within(screen.getByRole("dialog")).getByRole("heading").textContent,
    ).toBe("Restauration");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));

    rerender(
      <form>
        <CategoryField
          name="categoryId"
          categories={categories.filter((c) => c.id === "c")}
          defaultValue="m"
        />
      </form>,
    );
    expect(submitted(form)).toBe("");
  });
});
