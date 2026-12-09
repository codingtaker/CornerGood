import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadOsmPlaces,
  osmFeatures,
  sameName,
  withoutListed,
  type OsmPlace,
} from "./osm-places";
import type { SearchResult } from "./search";

const place = (overrides: Partial<OsmPlace> = {}): OsmPlace => ({
  name: "Bar Élavagnon",
  lat: 6.17,
  lng: 1.23,
  kind: "Bar ou buvette",
  publicPlace: false,
  ...overrides,
});
const listing = (overrides: Partial<SearchResult>) =>
  ({
    name: "ELAVAGNON",
    locationType: "FIXED",
    // About 45 m away.
    position: { lat: 6.1704, lng: 1.23 },
    ...overrides,
  }) as SearchResult;

afterEach(() => vi.unstubAllGlobals());

describe("OpenStreetMap places", () => {
  it("reads the copy kept by the site, in the visitor's language", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(readFileSync("public/data/osm-places.json", "utf8")),
        ),
      ),
    );
    const fr = await loadOsmPlaces("fr");
    expect(fr.length).toBeGreaterThan(5000);
    for (const { name, kind, lat, lng } of fr) {
      expect(name && kind).toBeTruthy();
      expect(lat > 6 && lat < 6.4 && lng > 1 && lng < 1.5).toBe(true);
    }
    const pharmacy = fr.findIndex((p) => p.kind === "Pharmacie");
    const en = await loadOsmPlaces("en");
    expect(en[pharmacy]).toEqual({ ...fr[pharmacy], kind: "Pharmacy" });
    expect(fr.find((p) => p.kind === "École")?.publicPlace).toBe(true);
  });

  it("recognises a name written otherwise, not a common word", () => {
    expect(sameName("Bar Élavagnon", "ELAVAGNON")).toBe(true);
    expect(sameName("Pharmacie", "pharmacie")).toBe(true);
    expect(sameName("Chez Ama Coiffure", "Salon Ama")).toBe(true);
    expect(sameName("Pharmacie du Marché", "Pharmacie de la Paix")).toBe(false);
    expect(sameName("Salon Ama", "Salon Afi")).toBe(false);
    expect(sameName("Bar", "Salon")).toBe(false);
  });

  it("gives way to the listing of the same place", () => {
    const other = place({ name: "Pharmacie de la Paix" });
    expect(withoutListed([place(), other], [listing({})])).toEqual([other]);
  });

  it("stays when the twin is far, or a home whose place is hidden", () => {
    const far = listing({ position: { lat: 6.1715, lng: 1.23 } });
    const home = listing({ locationType: "HOME_BASED" });
    const mobile = listing({ locationType: "MOBILE", position: null });
    expect(withoutListed([place()], [far, home, mobile])).toHaveLength(1);
  });

  it("gives the map a point that leads back to its place", () => {
    expect(osmFeatures([place()]).features[0]).toEqual({
      type: "Feature",
      properties: { place: 0 },
      geometry: { type: "Point", coordinates: [1.23, 6.17] },
    });
  });
});
