import { describe, expect, it } from "vitest";
import {
  kilobytes,
  median,
  NETWORK_PROFILES,
  pagesCsv,
  pagesMarkdown,
  paintRating,
  PAINT_LANDMARKS,
  seconds,
  summarisePages,
  type MeasuredPage,
  type PageMeasure,
} from "./page-measures";

const pages: MeasuredPage[] = [
  { id: "accueil", label: "Accueil", path: "/" },
  { id: "fiche", label: "Fiche", path: "/fiches/x" },
];
const measure = (
  pageId: string,
  profileId: string,
  loadMs: number,
  lcpMs: number | null = loadMs - 500,
): PageMeasure => ({
  pageId,
  profileId,
  bytes: 200_000 + loadMs,
  requests: 20,
  fcpMs: 1000,
  lcpMs,
  loadMs,
});

describe("median", () => {
  it("takes the middle value, or the mean of the two middle ones", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe("formats and ratings", () => {
  it("writes kilobytes and seconds as in French", () => {
    expect(kilobytes(245_400)).toBe("245 Ko");
    expect(seconds(2450)).toBe("2,5 s");
    expect(seconds(null)).toBe("—");
  });

  it("places a paint time among the web.dev landmarks", () => {
    expect(paintRating(2500, PAINT_LANDMARKS.lcp)).toBe("bon");
    expect(paintRating(2501, PAINT_LANDMARKS.lcp)).toBe("à améliorer");
    expect(paintRating(4001, PAINT_LANDMARKS.lcp)).toBe("mauvais");
    expect(paintRating(null, PAINT_LANDMARKS.fcp)).toBe("—");
  });
});

describe("the report", () => {
  const measures = [
    measure("accueil", "3g-lente", 6000),
    measure("accueil", "3g-lente", 5000),
    measure("accueil", "3g-lente", 9000),
    measure("accueil", "4g-lente", 2000),
    measure("fiche", "4g-lente", 3000, null),
  ];

  it("keeps the median of the loads of each page on each network", () => {
    const [home3g] = summarisePages(pages, NETWORK_PROFILES, measures);
    expect(home3g).toMatchObject({
      loads: 3,
      loadMs: 6000,
      lcpMs: 5500,
      bytes: 206_000,
    });
    // A page never measured on a network says so.
    const fiche3g = summarisePages(pages, NETWORK_PROFILES, measures)[1];
    expect(fiche3g).toMatchObject({ loads: 0, loadMs: null });
  });

  it("writes the conditions, one table per network and the landmarks", () => {
    const report = pagesMarkdown(
      {
        date: "2026-12-08",
        browser: "Chromium 140",
        device: "Pixel 7",
        listings: 200,
      },
      pages,
      NETWORK_PROFILES,
      measures,
    );
    expect(report).toContain("# Poids et chargement des pages");
    expect(report).toContain("3G lente (400 kbit/s descendant");
    expect(report).toContain("## 4G lente");
    expect(report).toContain(
      "| Accueil | 206 Ko | 20 | 1,0 s (bon) | 5,5 s (mauvais) | 6,0 s |",
    );
    // No LCP given by the browser: a dash, not a made-up value.
    expect(report).toContain(
      "| Fiche | 203 Ko | 20 | 1,0 s (bon) | — (—) | 3,0 s |",
    );
    expect(report).toContain("pas de critère de réussite");
    expect(report).toContain("https://web.dev/articles/lcp");
  });

  it("writes one CSV line per load", () => {
    const lines = pagesCsv(measures).trim().split("\n");
    expect(lines).toHaveLength(6);
    expect(lines[5]).toBe("4g-lente;fiche;203000;20;1000;;3000");
  });
});
