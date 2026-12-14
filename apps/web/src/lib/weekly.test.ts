import { describe, expect, it } from "vitest";
import {
  hasContent,
  isWeekEnd,
  weekLabel,
  whatsappShare,
  type WeeklyPage,
} from "./weekly";

const empty: WeeklyPage = {
  week: { start: "2026-12-14", end: "2026-12-20" },
  edition: null,
  newcomers: [],
};

describe("« Cette semaine » (ADR-106)", () => {
  it("names the week in French and in English", () => {
    expect(weekLabel(empty.week)).toBe("du 14 au 20 décembre");
    expect(weekLabel({ start: "2026-12-28", end: "2027-01-03" })).toBe(
      "du 28 décembre au 3 janvier",
    );
    expect(weekLabel(empty.week, "en")).toBe("14 to 20 December");
  });

  it("puts the dot on Friday, Saturday and Sunday only", () => {
    // 2026-12-14 is a Monday.
    const days = [14, 15, 16, 17, 18, 19, 20].map((day) =>
      isWeekEnd(new Date(`2026-12-${day}T12:00:00Z`)),
    );
    expect(days).toEqual([false, false, false, false, true, true, true]);
  });

  it("has nothing to show without newcomers nor a published edition", () => {
    expect(hasContent(empty)).toBe(false);
    expect(
      hasContent({
        ...empty,
        edition: { intro: null, publishedAt: "x", discoveries: [], news: [] },
      }),
    ).toBe(false);
    expect(
      hasContent({
        ...empty,
        edition: {
          intro: "Bonjour",
          publishedAt: "x",
          discoveries: [],
          news: [],
        },
      }),
    ).toBe(true);
  });

  it("shares the page on WhatsApp, counted as a shared link", () => {
    const link = new URL(
      whatsappShare("https://cornergoodtg.com/cette-semaine"),
    );
    expect(link.host).toBe("wa.me");
    expect(link.searchParams.get("text")).toBe(
      "Cette semaine sur CornerGood : https://cornergoodtg.com/cette-semaine?src=partage",
    );
  });
});
