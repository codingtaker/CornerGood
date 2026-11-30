import { cleanup, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  ART_KEYS,
  CATEGORY_ART,
  CategoryArt,
  artFor,
  artSvg,
} from "./category-art";
import { ICON_NAMES, Icon } from "./icon";

afterEach(cleanup);

/** The first-level categories the API seeds (Kobo lists, ADR-065). */
function seededCategories(): string[] {
  const file = readFileSync(
    join(__dirname, "../../../api/src/database/seed-data/categories.ts"),
    "utf8",
  );
  return [...file.matchAll(/slug: '([a-z0-9-]+)'/g)].map((m) => m[1]);
}

const parses = (svg: string) =>
  new DOMParser()
    .parseFromString(svg, "image/svg+xml")
    .getElementsByTagName("parsererror").length === 0;

describe("category drawings", () => {
  it("give every first-level category its own drawing", () => {
    const slugs = seededCategories();
    expect(slugs.length).toBeGreaterThanOrEqual(19);
    for (const slug of slugs) expect(CATEGORY_ART[slug], slug).toBeDefined();
    // One look per category: no two categories share a drawing.
    const used = slugs.map((slug) => CATEGORY_ART[slug]);
    expect(new Set(used).size).toBe(used.length);
  });

  it("show a subcategory with its category's drawing, the shop when unknown", () => {
    expect(artFor("maquis", "restauration")).toBe("restaurant");
    expect(artFor("restauration")).toBe("restaurant");
    expect(artFor("nouvelle-categorie")).toBe("shop");
    expect(artFor("nouvelle", "inconnue")).toBe("shop");
  });

  it("are well-formed SVG, which the map needs to make its markers", () => {
    for (const key of ART_KEYS) expect(parses(artSvg(key)), key).toBe(true);
  });

  it("are hidden from screen readers next to a name, named when alone", () => {
    const { container, rerender } = render(<CategoryArt slug="sante" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.dataset.art).toBe("medicine");
    rerender(<CategoryArt slug="sante" label="Santé" />);
    expect(
      container.querySelector("[role=img]")?.getAttribute("aria-label"),
    ).toBe("Santé");
  });
});

describe("icons", () => {
  it("are well-formed, decorative by default, named when alone", () => {
    for (const name of ICON_NAMES) {
      const { container } = render(<Icon name={name} />);
      const svg = container.querySelector("svg")!;
      expect(parses(svg.outerHTML), name).toBe(true);
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      cleanup();
    }
    const { container } = render(<Icon name="phone" label="Appeler" />);
    expect(
      container.querySelector("[role=img]")?.getAttribute("aria-label"),
    ).toBe("Appeler");
  });
});
