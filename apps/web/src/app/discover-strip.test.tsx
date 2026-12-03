import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiscoverStrip } from "./discover-strip";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const result = {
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
};

describe("to discover", () => {
  it("shows a few activities as picture cards", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [result],
          meta: { page: 1, limit: 6, total: 1 },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DiscoverStrip />);
    const card = await screen.findByRole("link", { name: /Atelier Afi/ });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/search?entityType=BUSINESS&limit=6",
    );
    // No photo: the drawing of its category, and whether it is open.
    expect(card.querySelector("[data-art=restaurant]")).not.toBeNull();
    expect(card.textContent).toContain("Ouvert");
    // "Tout voir": every activity, in the search.
    expect(
      screen.getByRole("link", { name: "Tout voir" }).getAttribute("href"),
    ).toBe("/recherche?entityType=BUSINESS");
  });

  it("shows nothing when the search fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(<DiscoverStrip />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});
