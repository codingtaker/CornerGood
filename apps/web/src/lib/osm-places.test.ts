import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadOsmPlaces,
  osmFeatures,
  sameName,
  withoutListed,
  type ListedPlace,
  type OsmPlace,
} from "./osm-places";

const place = (overrides: Partial<OsmPlace> = {}): OsmPlace => ({
  name: "Bar Élavagnon",
  lat: 6.17,
  lng: 1.23,
  kind: "Bar ou buvette",
  publicPlace: false,
  ...overrides,
});
const listing = (overrides: Partial<ListedPlace> = {}): ListedPlace => ({
  name: "ELAVAGNON",
  // About 45 m away.
  position: { lat: 6.1704, lng: 1.23 },
  hidden: false,
  ...overrides,
});
/** Answers for the copy of OpenStreetMap and for the listings. */
const serve = (listings: Response) =>
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url === "/data/osm-places.json"
          ? new Response(readFileSync("public/data/osm-places.json", "utf8"))
          : listings.clone(),
      ),
    ),
  );

afterEach(() => vi.unstubAllGlobals());

describe("OpenStreetMap places", () => {
  it("reads the copy kept by the site, in the visitor's language", async () => {
    serve(Response.json({ data: [] }));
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
    expect(withoutListed([place(), other], [listing()])).toEqual([other]);
  });

  it("stays when the twin is far", () => {
    const far = listing({ position: { lat: 6.1715, lng: 1.23 } });
    expect(withoutListed([place()], [far])).toHaveLength(1);
  });

  it("never shows the exact place of a home (ADR-046)", () => {
    // The centre of its cell of 0.005°; the home is in the far corner.
    const home = listing({ position: { lat: 6.17, lng: 1.23 }, hidden: true });
    const corner = place({ lat: 6.17249, lng: 1.23249 });
    const other = place({ name: "Pharmacie de la Paix" });
    const elsewhere = place({ lat: 6.18 });
    expect(withoutListed([corner, other, elsewhere], [home])).toEqual([
      other,
      elsewhere,
    ]);
  });

  it("hides the twin of a listing that tells no place", () => {
    const unplaced = listing({ position: null, hidden: true });
    const longer = place({ name: "Élavagnon Grâce" });
    expect(withoutListed([place(), longer], [unplaced])).toEqual([longer]);
  });

  it("draws nothing when the listings are not known", async () => {
    serve(Response.json({ data: [] }, { status: 503 }));
    await expect(loadOsmPlaces("fr")).rejects.toThrow();
  });

  it("leaves out the listings of the site", async () => {
    serve(Response.json({ data: [] }));
    const all = await loadOsmPlaces("fr");
    const { name, lat, lng } = all[0];
    serve(
      Response.json({
        data: [{ name, position: { lat, lng }, hidden: true }],
      }),
    );
    const rest = await loadOsmPlaces("fr");
    expect(rest.length).toBeLessThan(all.length);
    expect(rest).not.toContainEqual(all[0]);
  });

  it("gives the map a point that leads back to its place", () => {
    expect(osmFeatures([place()]).features[0]).toEqual({
      type: "Feature",
      properties: { place: 0 },
      geometry: { type: "Point", coordinates: [1.23, 6.17] },
    });
  });
});
