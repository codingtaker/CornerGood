import type { SearchResult } from "./search";

/*
 * « Cette semaine » (ADR-106): one page a week for the whole of Grand Lomé,
 * written by the administrator and shown only once published, with the
 * listings published in the last 7 days.
 */

export interface WeeklyNews {
  title: string;
  body: string | null;
  sourceLabel: string;
  sourceUrl: string;
  /** Its photo (ADR-107), shown at newsPhotoUrl(); null when it has none. */
  photoId: string | null;
  /** A short section name, such as « Santé » (ADR-107). */
  section: string | null;
}

/** Where everyone sees the photo of a published news item (ADR-107). */
export function newsPhotoUrl(photoId: string): string {
  return `/api/v1/weekly/photos/${encodeURIComponent(photoId)}`;
}

/** The address of a news item of the week, numbered from 1. */
export function newsHref(position: number): string {
  return `/cette-semaine/actualites/${position}`;
}

export interface WeeklyPage {
  week: { start: string; end: string };
  edition: {
    intro: string | null;
    publishedAt: string;
    discoveries: (SearchResult & { note: string | null })[];
    news: WeeklyNews[];
  } | null;
  newcomers: SearchResult[];
}

/** An edition as the back-office edits it. */
export interface WeeklyEdition {
  weekStart: string;
  weekEnd: string;
  status: "DRAFT" | "PUBLISHED" | null;
  intro: string | null;
  publishedAt: string | null;
  discoveries: {
    id: string;
    slug: string;
    name: string;
    note: string | null;
  }[];
  news: WeeklyNews[];
}

/** Whether the page has anything to show. */
export function hasContent(page: WeeklyPage): boolean {
  return (
    page.newcomers.length > 0 ||
    (page.edition !== null &&
      (page.edition.intro !== null ||
        page.edition.discoveries.length > 0 ||
        page.edition.news.length > 0))
  );
}

/** "du 14 au 20 décembre", or "14 to 20 December", in Lomé time (UTC). */
export function weekLabel(
  week: { start: string; end: string },
  lang: "fr" | "en" = "fr",
): string {
  const locale = lang === "en" ? "en-GB" : "fr-FR";
  const start = new Date(`${week.start}T00:00:00Z`);
  const end = new Date(`${week.end}T00:00:00Z`);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const day = (date: Date) =>
    date.toLocaleDateString(locale, { day: "numeric", timeZone: "UTC" });
  const dayMonth = (date: Date) =>
    date.toLocaleDateString(locale, {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const from = sameMonth ? day(start) : dayMonth(start);
  return lang === "en"
    ? `${from} to ${dayMonth(end)}`
    : `du ${from} au ${dayMonth(end)}`;
}

/** Friday to Sunday, Lomé time: the end of the week (ADR-106). */
export function isWeekEnd(now: Date): boolean {
  const day = now.getUTCDay();
  return day === 5 || day === 6 || day === 0;
}

/** The message to share on WhatsApp, with ?src=partage (ADR-105). */
export function whatsappShare(url: string, lang: "fr" | "en" = "fr"): string {
  const text =
    lang === "en"
      ? `This week on CornerGood: ${url}?src=partage`
      : `Cette semaine sur CornerGood : ${url}?src=partage`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
