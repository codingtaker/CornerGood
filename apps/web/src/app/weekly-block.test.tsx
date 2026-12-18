import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import type { WeeklyPage } from "@/lib/weekly";
import { WeeklyBlock } from "./weekly-block";

afterEach(cleanup);

const card = { slug: "atelier" } as SearchResult;
const week = { start: "2026-12-14", end: "2026-12-20" };

describe("the home block of « Cette semaine » (ADR-106)", () => {
  it("is left out when the week has nothing", () => {
    const { container } = render(
      <WeeklyBlock page={{ week, edition: null, newcomers: [] }} lang="fr" />,
    );
    expect(container.innerHTML).toBe("");
    const none = render(<WeeklyBlock page={null} lang="fr" />);
    expect(none.container.innerHTML).toBe("");
  });

  it("tells what the week holds and leads to its page", () => {
    const page: WeeklyPage = {
      week,
      edition: {
        intro: null,
        publishedAt: "2026-12-14T08:00:00Z",
        discoveries: [
          { ...card, note: null },
          { ...card, note: null },
        ],
        news: [
          {
            title: "A",
            body: null,
            sourceLabel: "S",
            sourceUrl: "https://s",
            photoId: null,
            section: null,
          },
        ],
      },
      newcomers: [card],
    };
    render(<WeeklyBlock page={page} lang="fr" />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/cette-semaine");
    expect(link.textContent).toContain("du 14 au 20 décembre");
    expect(link.textContent).toContain(
      "2 à découvrir · 1 actualité · 1 nouveau venu",
    );
  });
});
