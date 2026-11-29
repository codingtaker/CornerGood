import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Category } from "@/lib/listings";
import { VisualSearch, suggestCategories } from "./visual-search";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const category = (
  slug: string,
  name: string,
  parentId: string | null = null,
): Category =>
  ({ id: slug, slug, name, applicableTo: "BUSINESS", parentId }) as Category;
const categories = [
  category("reparation", "Réparation"),
  category("reparation-telephones", "Réparation de téléphones", "reparation"),
  category("restauration", "Restauration"),
  category("maquis", "Maquis", "restauration"),
];

describe("visual search", () => {
  beforeEach(() => push.mockReset());
  afterEach(cleanup);

  it("suggests the matching activities, without accents, first level first", () => {
    expect(
      suggestCategories(categories, "téléphones REPARATION").map((c) => c.slug),
    ).toEqual(["reparation", "reparation-telephones"]);
    expect(suggestCategories(categories, "m")).toEqual([]);
    // Whatever the order of the list, the category before its subcategory.
    expect(
      suggestCategories([...categories].reverse(), "reparation").map(
        (c) => c.slug,
      ),
    ).toEqual(["reparation", "reparation-telephones"]);
  });

  it("shows each suggestion with its drawing and opens its category", () => {
    render(<VisualSearch categories={categories} />);
    fireEvent.change(screen.getByLabelText("Que cherchez-vous ?"), {
      target: { value: "maq" },
    });
    const suggestion = screen.getByRole("button", { name: "Maquis" });
    // A subcategory shows its category's drawing.
    expect(suggestion.querySelector("[data-art=restaurant]")).not.toBeNull();
    fireEvent.click(suggestion);
    expect(push).toHaveBeenCalledWith("/recherche?category=maquis");
  });

  it("searches the words typed", () => {
    render(<VisualSearch categories={categories} />);
    fireEvent.change(screen.getByLabelText("Que cherchez-vous ?"), {
      target: { value: " pain chaud " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Chercher" }));
    expect(push).toHaveBeenCalledWith("/recherche?q=pain+chaud");
  });
});
