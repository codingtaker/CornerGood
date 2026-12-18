import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import { ResultRow } from "./result-row";

afterEach(cleanup);

const listing = (changes: Partial<SearchResult>): SearchResult => ({
  slug: "atelier-afi",
  name: "Atelier Afi",
  entityType: "BUSINESS",
  category: { slug: "reparation", name: "Réparation", parentSlug: null },
  openNow: null,
  matchedServices: [],
  commune: { slug: "golfe-1", name: "Golfe 1" },
  locationType: "FIXED",
  position: null,
  distanceMeters: 800,
  coverPhotoUrl: null,
  verificationStatus: "UNVERIFIED",
  avatar: null,
  ...changes,
});

describe("a result as a compact row (ADR-110)", () => {
  it("says « Ouvert » in green, then where and how far", () => {
    render(<ResultRow result={listing({ openNow: true })} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/fiches/atelier-afi");
    expect(link.textContent?.trim()).toBe(
      "Atelier AfiRéparationOuvert ·Golfe 1 · 800 m",
    );
    expect(screen.getByText(/^Ouvert/).className).toContain("text-ok");
  });

  it("says « Fermé » when closed, nothing when the hours are unknown", () => {
    render(<ResultRow result={listing({ openNow: false })} />);
    expect(screen.getByText(/^Fermé/).className).toContain("text-muted");
    cleanup();
    render(<ResultRow result={listing({ openNow: null })} />);
    expect(screen.queryByText(/Ouvert|Fermé/)).toBeNull();
  });

  it("marks a verified listing beside its name", () => {
    render(<ResultRow result={listing({ verificationStatus: "VERIFIED" })} />);
    expect(screen.getByText("Vérifiée").closest("span")?.className).toContain(
      "sr-only",
    );
  });
});
