import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { Category } from "@/lib/listings";
import { CategoryGrid } from "./category-grid";

afterEach(cleanup);

const category = (slug: string, name: string) =>
  ({ id: slug, slug, name, parentId: null, applicableTo: null }) as Category;

describe("the categories of Explorer (ADR-110)", () => {
  it("shows them all as round pictures, four a row, without a white card", () => {
    render(
      <CategoryGrid
        title="Activités et services"
        categories={[
          category("commerce", "Commerce"),
          category("reparation", "Réparation"),
        ]}
      />,
    );
    const section = screen.getByRole("region", {
      name: "Activités et services",
    });
    expect(section.className).not.toContain("card");
    expect(section.querySelector("ul")?.className).toContain("grid-cols-4");
    const link = screen.getByRole("link", { name: "Réparation" });
    expect(link.getAttribute("href")).toBe("/recherche?category=reparation");
    expect(link.querySelector("span")?.className).toContain("rounded-full");
  });
});
