import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Category } from "@/lib/listings";
import { CategoryTabs } from "./category-tabs";

function category(slug: string, name: string): Category {
  return {
    id: slug,
    slug,
    name,
    parentId: null,
    applicableTo: "BOTH",
  } as Category;
}

const groups = [
  {
    label: "Activités",
    categories: [
      category("commerce", "Commerce"),
      category("restauration", "Restauration"),
    ],
  },
  { label: "Lieux du quartier", categories: [category("marche", "Marché")] },
];

afterEach(cleanup);

describe("category tabs on the home page", () => {
  it("shows the activities first, as links to their search", () => {
    render(<CategoryTabs groups={groups} moreHref="/recherche" />);
    const first = screen.getByRole("tab", { name: "Activités" });
    expect(first.getAttribute("aria-selected")).toBe("true");
    expect(
      screen.getByRole("link", { name: "Commerce" }).getAttribute("href"),
    ).toBe("/recherche?category=commerce");
    expect(screen.queryByRole("link", { name: "Marché" })).toBeNull();
  });

  it("switches to the neighbourhood places", () => {
    render(<CategoryTabs groups={groups} moreHref="/recherche" />);
    fireEvent.click(screen.getByRole("tab", { name: "Lieux du quartier" }));
    expect(
      screen
        .getByRole("tab", { name: "Lieux du quartier" })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(screen.getByRole("link", { name: "Marché" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Commerce" })).toBeNull();
    // The panel is named by its tab, for screen readers.
    const panel = screen.getByRole("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(
      screen.getByRole("tab", { name: "Lieux du quartier" }).id,
    );
  });

  it("leaves out an empty group, and shows nothing when all are", () => {
    const { container, rerender } = render(
      <CategoryTabs
        groups={[groups[0], { label: "Vide", categories: [] }]}
        moreHref="/recherche"
      />,
    );
    expect(screen.queryByRole("tab", { name: "Vide" })).toBeNull();
    rerender(
      <CategoryTabs
        groups={[{ label: "Vide", categories: [] }]}
        moreHref="/recherche"
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("links to every category", () => {
    render(<CategoryTabs groups={groups} moreHref="/recherche" />);
    expect(
      screen.getByRole("link", { name: /Tout voir/ }).getAttribute("href"),
    ).toBe("/recherche");
  });
});
