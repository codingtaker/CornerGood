import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SearchResult } from "@/lib/search";
import { fr } from "@/lib/ui-text";
import { listingCard, ResultsMap } from "./results-map";

// A map that draws nothing: the test looks at what floats on it.
vi.mock("maplibre-gl", () => {
  class Map {
    touchZoomRotate = { disableRotation: () => undefined };
    addControl() {}
    on() {}
    remove() {}
  }
  return { Map, NavigationControl: class {}, setWorkerUrl: () => undefined };
});
vi.mock("maplibre-gl/dist/maplibre-gl.css", () => ({}));
vi.mock("@/lib/maplibre-worker", () => ({ setWorkerUrl: () => undefined }));

const listing = (changes: Partial<SearchResult>): SearchResult => ({
  slug: "atelier-afi",
  name: "Atelier <b>Afi</b>",
  entityType: "BUSINESS",
  category: { slug: "reparation", name: "Réparation", parentSlug: null },
  openNow: null,
  matchedServices: [],
  commune: { slug: "golfe-1", name: "Golfe 1" },
  locationType: "FIXED",
  position: { lat: 6.13, lng: 1.22 },
  distanceMeters: null,
  coverPhotoUrl: null,
  verificationStatus: "UNVERIFIED",
  avatar: null,
  ...changes,
});

describe("the card of a tapped listing, at the bottom of the map (ADR-114)", () => {
  it("shows its photo, name, place, distance, « Ouvert » and its page", () => {
    const box = listingCard(
      listing({ openNow: true, coverPhotoUrl: "/photo.jpg" }),
      fr,
      fr.map.away(fr.distance(450)),
    );
    expect(box.querySelector("img")?.getAttribute("src")).toBe("/photo.jpg");
    // The name comes from its owner: never read as HTML.
    expect(box.querySelector("b")).toBeNull();
    expect(box.querySelector("strong")?.textContent).toBe("Atelier <b>Afi</b>");
    expect(box.textContent).toContain("Réparation · Golfe 1");
    expect(box.textContent).toContain("À 450 m de vous");
    const open = Array.from(box.querySelectorAll("span")).find(
      (span) => span.textContent === "Ouvert",
    );
    expect(open?.className).toContain("text-ok");
    expect(box.querySelector("a")?.getAttribute("href")).toBe(
      "/fiches/atelier-afi",
    );
  });

  it("shows the drawing of its category without a photo, and no hours unknown", () => {
    const box = listingCard(listing({}), fr, null);
    expect(box.querySelector("img")).toBeNull();
    expect(box.querySelector("svg")).not.toBeNull();
    expect(box.textContent).not.toMatch(/Ouvert|Fermé/);
  });
});

describe("the map on the whole screen (ADR-114)", () => {
  it("floats the count, round buttons and a legend behind « i »", async () => {
    await act(async () => {
      render(<ResultsMap criteria={{ view: "map" }} />);
    });
    // The count floats on the map, nothing written above it any more.
    expect(screen.getByText("Recherche dans la zone…")).toBeTruthy();
    expect(screen.queryByText(/Touchez « Me situer »/)).toBeNull();
    expect(screen.getByRole("button", { name: "Me situer" })).toBeTruthy();

    const info = screen.getByRole("button", { name: "Légende" });
    const legend = document.getElementById("legende-carte")!;
    expect(legend.hidden).toBe(true);
    fireEvent.click(info);
    expect(legend.hidden).toBe(false);
    expect(info.getAttribute("aria-expanded")).toBe("true");

    // No card until a place is touched.
    expect(
      screen.getByRole("button", { name: "Fermer la carte", hidden: true })
        .parentElement!.hidden,
    ).toBe(true);
  });
});
