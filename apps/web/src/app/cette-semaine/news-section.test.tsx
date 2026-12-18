import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { WeeklyNews } from "@/lib/weekly";
import { NewsSection } from "./news-section";

afterEach(cleanup);

const item = (n: number, photoId: string | null = null): WeeklyNews => ({
  title: `Titre ${n}`,
  body: null,
  sourceLabel: `Source ${n}`,
  sourceUrl: `https://source${n}.tg`,
  photoId,
  section: n === 4 ? "Santé" : null,
});

describe("the news of the week, like a news site (ADR-107)", () => {
  it("puts all the news items in the carousel « À la une »", () => {
    render(
      <NewsSection
        news={[item(1, "p1"), item(2), item(3), item(4), item(5)]}
        lang="fr"
      />,
    );
    const carousel = screen.getByRole("list", { name: "À la une" });
    expect(
      within(carousel)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual([1, 2, 3, 4, 5].map((n) => `/cette-semaine/actualites/${n}`));
    expect(within(carousel).getByText("Santé")).toBeTruthy();
    expect(screen.queryByText("Plus d'actualités")).toBeNull();
  });

  it("shows the photo of a news item, and a plain block without one", () => {
    const { container } = render(
      <NewsSection news={[item(1, "p1"), item(2)]} lang="fr" />,
    );
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(1);
    expect(images[0].getAttribute("src")).toBe("/api/v1/weekly/photos/p1");
  });
});
