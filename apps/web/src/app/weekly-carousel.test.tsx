import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { SearchResult } from "@/lib/search";
import {
  MAX_SLIDES,
  weeklySlides,
  type WeeklyNews,
  type WeeklyPage,
} from "@/lib/weekly";
import { WeeklyCarousel } from "./weekly-carousel";

const week = { start: "2026-12-14", end: "2026-12-20" };
const card = (name: string, cover: string | null = null) =>
  ({ slug: name, name, coverPhotoUrl: cover }) as SearchResult;
const news = (n: number, photoId: string | null = null): WeeklyNews => ({
  title: `Titre ${n}`,
  body: null,
  sourceLabel: `Source ${n}`,
  sourceUrl: "https://s.tg",
  photoId,
  section: n === 1 ? "Politique" : null,
});

const page = (
  newsCount: number,
  discoveries: SearchResult[],
  newcomers: SearchResult[],
): WeeklyPage => ({
  week,
  edition: {
    intro: "L'essentiel.",
    publishedAt: "2026-12-14T08:00:00Z",
    discoveries: discoveries.map((d) => ({ ...d, note: null })),
    news: Array.from({ length: newsCount }, (_, i) =>
      news(i + 1, i === 0 ? "p1" : null),
    ),
  },
  newcomers,
});

afterEach(cleanup);

describe("the cards of « Cette semaine » on the home page (ADR-107)", () => {
  it("gives each news item its own card, with its own photo", () => {
    expect(
      weeklySlides(page(2, [], []), "fr").map((slide) => [
        slide.badge,
        slide.title,
        slide.meta,
        slide.href,
        slide.image,
      ]),
    ).toEqual([
      [
        "Politique",
        "Titre 1",
        "Source 1",
        "/cette-semaine/actualites/1",
        "/api/v1/weekly/photos/p1",
      ],
      ["Actualité", "Titre 2", "Source 2", "/cette-semaine/actualites/2", null],
    ]);
  });

  it("ends with the listings to discover and the newcomers, five cards at most", () => {
    const slides = weeklySlides(
      page(
        5,
        [card("Atelier Afi"), card("Chez Kodjo", "/k.webp")],
        [card("A"), card("B")],
      ),
    );
    expect(MAX_SLIDES).toBe(5);
    expect(slides.map((slide) => slide.title)).toEqual([
      "Titre 1",
      "Titre 2",
      "Titre 3",
      "2 activités choisies pour vous",
      "2 nouveaux venus sur CornerGood",
    ]);
    expect(slides[3]).toMatchObject({
      meta: "Atelier Afi · Chez Kodjo",
      image: "/k.webp",
      href: "/cette-semaine#a-decouvrir",
    });
    expect(weeklySlides(page(0, [], [card("A")]), "en")[0].title).toBe(
      "1 newcomer on CornerGood",
    );
  });

  it("leaves out what the week does not have", () => {
    expect(weeklySlides({ week, edition: null, newcomers: [] })).toEqual([]);
    expect(weeklySlides(null)).toEqual([]);
    expect(weeklySlides(page(0, [], []))[0]).toMatchObject({
      kind: "intro",
      title: "L'essentiel.",
    });
  });

  it("shows the picture full size with the words over it", () => {
    const week2 = page(2, [], []);
    const { container } = render(
      <WeeklyCarousel page={week2} slides={weeklySlides(week2)} lang="fr" />,
    );
    const list = screen.getByRole("list", { name: "Cette semaine" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["PolitiqueTitre 1Source 1", "ActualitéTitre 2Source 2"]);
    expect(container.querySelectorAll("img")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "Tout voir" }).getAttribute("href"),
    ).toBe("/cette-semaine");
  });

  it("is left out of the home page when the week has nothing", () => {
    const { container } = render(
      <WeeklyCarousel
        page={{ week, edition: null, newcomers: [] }}
        slides={[]}
        lang="fr"
      />,
    );
    expect(container.innerHTML).toBe("");
  });
});
