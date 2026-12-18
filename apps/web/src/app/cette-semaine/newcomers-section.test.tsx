import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import { NewcomersSection } from "./newcomers-section";

afterEach(cleanup);

const newcomer = (n: number) =>
  ({
    slug: `venu-${n}`,
    name: `Venu ${n}`,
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
  }) satisfies SearchResult;

describe("the newcomers of the week (ADR-107)", () => {
  it("puts them in a sliding carousel, newest first, as the API sends them", () => {
    const ten = Array.from({ length: 10 }, (_, i) => newcomer(i + 1));
    const { container } = render(
      <NewcomersSection newcomers={ten} lang="fr" />,
    );
    const carousel = screen.getByRole("list", { name: "Nouveaux venus" });
    expect(
      within(carousel)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(ten.map((card) => `/fiches/${card.slug}`));
    // One dot per card: it slides, it is not a list down the page.
    expect(container.querySelectorAll("[data-current]")).toHaveLength(10);
  });

  it("shows them as small cards, two and a half in view (ADR-112)", () => {
    render(
      <NewcomersSection newcomers={[newcomer(1), newcomer(2)]} lang="fr" />,
    );
    const carousel = screen.getByRole("list", { name: "Nouveaux venus" });
    const items = carousel.querySelectorAll("li");
    expect(items[0].className).toContain("w-[42%]");
    // The small card: no « Voir » button of the large one.
    expect(within(carousel).queryByText("Voir")).toBeNull();
  });
});
