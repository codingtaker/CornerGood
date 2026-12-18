import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import { NearbyActors } from "./nearby-actors";

afterEach(cleanup);

const actor = (slug: string, name: string): SearchResult => ({
  slug,
  name,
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
});

describe("« Près d'ici » on a listing (ADR-111)", () => {
  it("shows the others as small cards on a row that scrolls", () => {
    render(
      <NearbyActors
        title="Près d'ici"
        results={[actor("kodjo", "Kodjo Phone"), actor("ama", "Chez Ama")]}
      />,
    );
    const row = screen.getByRole("list");
    expect(row.className).toContain("overflow-x-auto");
    expect(row.querySelectorAll("li")[0].className).toContain("w-[42%]");
    expect(
      screen.getByRole("link", { name: /Kodjo Phone/ }).getAttribute("href"),
    ).toBe("/fiches/kodjo");
    // The small card: no « Voir » button of the large one.
    expect(screen.queryByText("Voir")).toBeNull();
  });

  it("shows nothing when there is no one nearby", () => {
    const { container } = render(
      <NearbyActors title="Près d'ici" results={[]} />,
    );
    expect(container.textContent).toBe("");
  });
});
