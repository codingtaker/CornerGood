import { describe, expect, it } from "vitest";
import {
  referenceHref,
  selectedReference,
  type ReferenceQuery,
} from "./reference-queries";

const query = (overrides: Partial<ReferenceQuery> = {}): ReferenceQuery => ({
  id: "R01",
  q: "réparer écran téléphone",
  lat: null,
  lng: null,
  radius: null,
  need: "Réparation d'écran",
  ...overrides,
});

describe("referenceHref", () => {
  it("fills the words of a query without a position", () => {
    const url = new URL(referenceHref(query()), "http://x");
    expect(url.pathname).toBe("/admin/evaluation");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      ref: "R01",
      q: "réparer écran téléphone",
    });
  });

  it("adds the position and the radius when the query has them", () => {
    const url = new URL(
      referenceHref(query({ lat: 6.1319, lng: 1.2228, radius: 1500 })),
      "http://x",
    );
    expect(url.searchParams.get("position")).toBe("6.1319, 1.2228");
    expect(url.searchParams.get("rayon")).toBe("1500");
  });

  it("leaves the radius to the page's default when the file gives none", () => {
    const url = new URL(
      referenceHref(query({ lat: 6.1319, lng: 1.2228 })),
      "http://x",
    );
    expect(url.searchParams.has("rayon")).toBe(false);
  });
});

describe("selectedReference", () => {
  const queries = [query(), query({ id: "R02", q: "plombier" })];

  it("finds the query named in the address", () => {
    expect(selectedReference(queries, "R02", "plombier")?.id).toBe("R02");
  });

  it("forgets it once other words are typed", () => {
    expect(selectedReference(queries, "R02", "plombier Bè")).toBeNull();
    expect(selectedReference(queries, undefined, "plombier")).toBeNull();
  });
});
