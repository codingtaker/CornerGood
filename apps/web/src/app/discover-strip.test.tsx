import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import { DiscoverStrip } from "./discover-strip";

afterEach(cleanup);

const result = (overrides: Partial<SearchResult> = {}): SearchResult =>
  ({
    slug: "atelier-afi",
    name: "Atelier Afi",
    entityType: "BUSINESS",
    category: { slug: "maquis", name: "Maquis", parentSlug: "restauration" },
    openNow: true,
    matchedServices: [],
    commune: { slug: "golfe-1", name: "Golfe 1" },
    locationType: "FIXED",
    position: { lat: 6.13, lng: 1.22 },
    distanceMeters: null,
    coverPhotoUrl: null,
    verificationStatus: "UNVERIFIED",
    avatar: null,
    ...overrides,
  }) as SearchResult;

describe("to discover", () => {
  it("shows a few activities as picture cards", () => {
    render(<DiscoverStrip results={[result()]} />);
    const card = screen.getByRole("link", { name: /Atelier Afi/ });
    // No photo: the drawing of its category, and whether it is open.
    expect(card.querySelector("[data-art=restaurant]")).not.toBeNull();
    expect(card.textContent).toContain("Ouvert");
    // "Tout voir": every activity, in the search.
    expect(
      screen.getByRole("link", { name: "Tout voir" }).getAttribute("href"),
    ).toBe("/recherche?entityType=BUSINESS");
  });

  it("loads the first photo at once and first, the others when near (ADR-088)", () => {
    const { container } = render(
      <DiscoverStrip
        results={[
          result({ slug: "a", name: "A", coverPhotoUrl: "/photos/a" }),
          result({ slug: "b", name: "B", coverPhotoUrl: "/photos/b" }),
        ]}
      />,
    );
    const [first, second] = Array.from(container.querySelectorAll("img"));
    expect(first.getAttribute("loading")).toBe("eager");
    expect(first.getAttribute("fetchpriority")).toBe("high");
    expect(second.getAttribute("loading")).toBe("lazy");
    expect(second.getAttribute("fetchpriority")).toBe("auto");
  });

  it("shows nothing when the search failed", () => {
    const { container } = render(<DiscoverStrip results={null} />);
    expect(container.textContent).toBe("");
  });
});
