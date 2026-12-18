import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchResult } from "@/lib/search";
import { BottomNav } from "./bottom-nav";
import { LangProvider } from "./lang-provider";
import { ResultCard } from "./result-card";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(cleanup);

// A Thursday: from Friday to Sunday « Accueil » carries a dot (ADR-106),
// which would change these screens with the day the tests run.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const result: SearchResult = {
  slug: "atelier-kossi",
  name: "Atelier Kossi",
  entityType: "BUSINESS",
  category: { slug: "reparation", name: "Réparation", parentSlug: null },
  openNow: true,
  matchedServices: [],
  commune: { slug: "golfe-1", name: "Golfe 1" },
  locationType: "HOME_BASED",
  position: { lat: 6.13, lng: 1.22 },
  distanceMeters: 1234,
  coverPhotoUrl: null,
  verificationStatus: "VERIFIED",
  avatar: null,
};

describe("language of the screens", () => {
  it("is French without a choice", () => {
    render(<ResultCard result={result} />);
    const card = screen.getByRole("link");
    expect(card.textContent).toContain("Réparation");
    expect(card.textContent).toContain("Ouvert");
    expect(card.textContent).toContain("1,2 km");
  });

  it("is English when chosen, for words, categories and numbers", () => {
    render(
      <LangProvider lang="en">
        <ResultCard result={result} />
        <BottomNav />
      </LangProvider>,
    );
    const card = screen.getByRole("link", { name: /Atelier Kossi/ });
    expect(card.textContent).toContain("Repairs");
    expect(card.textContent).toContain("Open");
    expect(card.textContent).toContain("Home-based");
    expect(card.textContent).toContain("1.2 km");
    expect(card.textContent).toContain("View");
    expect(card.textContent).toContain("Verified");
    expect(screen.getByRole("navigation").textContent).toBe(
      "HomeExploreMapProfile",
    );
  });
});
