import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import { CompactCard } from "./compact-card";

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
  distanceMeters: null,
  coverPhotoUrl: null,
  verificationStatus: "UNVERIFIED",
  avatar: null,
  ...changes,
});

describe("the small card of « À découvrir » (ADR-109)", () => {
  it("says « Ouvert » in green when the hours say so", () => {
    render(<CompactCard result={listing({ openNow: true })} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/fiches/atelier-afi");
    expect(link.textContent?.trim()).toBe(
      "Atelier AfiRéparationOuvert ·Golfe 1",
    );
    expect(screen.getByText("Ouvert ·").className).toContain("text-ok");
  });

  it("says nothing of the hours when closed or unknown", () => {
    render(<CompactCard result={listing({ openNow: false })} />);
    expect(screen.queryByText(/Ouvert/)).toBeNull();
    cleanup();
    render(<CompactCard result={listing({ openNow: null })} />);
    expect(screen.queryByText(/Ouvert|Fermé/)).toBeNull();
  });

  it("shows the photo, and the verified mark", () => {
    const { container } = render(
      <CompactCard
        result={listing({
          coverPhotoUrl: "/p.webp",
          verificationStatus: "VERIFIED",
        })}
      />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/p.webp");
    expect(screen.getByText("Vérifiée")).toBeTruthy();
  });

  it("shows the team's note in quotes, and nothing without one (ADR-112)", () => {
    render(
      <CompactCard
        result={listing({})}
        note="Répare les écrans en une heure."
      />,
    );
    expect(
      screen.getByText("« Répare les écrans en une heure. »"),
    ).toBeTruthy();
    cleanup();
    render(<CompactCard result={listing({})} />);
    expect(screen.queryByText(/«/)).toBeNull();
  });
});
