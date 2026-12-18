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

/** The most cards the home carousel shows. */
export const MAX_SLIDES = 5;

/** One card of the carousel « Cette semaine » at the top of the home page. */
export interface WeeklySlide {
  key: string;
  kind: "news" | "discoveries" | "newcomers" | "intro";
  href: string;
  /** The small label on the picture: the section, « À découvrir »… */
  badge: string;
  title: string;
  /** The line under the title: the source, the names, the dates. */
  meta: string | null;
  image: string | null;
}

/**
 * The cards of the home carousel (ADR-107): one per news item, each with its
 * own photo, then one for the listings to discover and one for the
 * newcomers; five at most, the news giving way to the other two.
 */
export function weeklySlides(
  page: WeeklyPage | null,
  lang: "fr" | "en" = "fr",
): WeeklySlide[] {
  if (!page) return [];
  const en = lang === "en";
  const others: WeeklySlide[] = [];
  const discoveries = page.edition?.discoveries ?? [];
  if (discoveries.length > 0) {
    const n = discoveries.length;
    others.push({
      key: "discoveries",
      kind: "discoveries",
      href: "/cette-semaine#a-decouvrir",
      badge: en ? "To discover" : "À découvrir",
      title: en
        ? `${n} place${n > 1 ? "s" : ""} chosen for you`
        : `${n} activité${n > 1 ? "s" : ""} choisie${n > 1 ? "s" : ""} pour vous`,
      meta: discoveries.map((card) => card.name).join(" · "),
      image:
        discoveries.find((card) => card.coverPhotoUrl)?.coverPhotoUrl ?? null,
    });
  }
  if (page.newcomers.length > 0) {
    const n = page.newcomers.length;
    others.push({
      key: "newcomers",
      kind: "newcomers",
      href: "/cette-semaine#nouveaux-venus",
      badge: en ? "New" : "Nouveau",
      title: en
        ? `${n} newcomer${n > 1 ? "s" : ""} on CornerGood`
        : `${n} nouveau${n > 1 ? "x" : ""} venu${n > 1 ? "s" : ""} sur CornerGood`,
      meta: page.newcomers.map((card) => card.name).join(" · "),
      image:
        page.newcomers.find((card) => card.coverPhotoUrl)?.coverPhotoUrl ??
        null,
    });
  }
  const news: WeeklySlide[] = (page.edition?.news ?? [])
    .slice(0, MAX_SLIDES - others.length)
    .map((item, index) => ({
      key: `news-${index + 1}`,
      kind: "news",
      href: newsHref(index + 1),
      badge: item.section ?? (en ? "News" : "Actualité"),
      title: item.title,
      meta: item.sourceLabel,
      image: item.photoId ? newsPhotoUrl(item.photoId) : null,
    }));
  const slides = [...news, ...others];
  // A week with only its introduction still has its card.
  const intro = page.edition?.intro;
  if (slides.length === 0 && intro) {
    slides.push({
      key: "intro",
      kind: "intro",
      href: "/cette-semaine",
      badge: en ? "This week" : "Cette semaine",
      title: intro,
      meta: weekLabel(page.week, lang),
      image: null,
    });
  }
  return slides;
}

/**
 * The pills of the cover of « Cette semaine » (ADR-112): one per part that
 * has something, with its count, leading to the part's heading.
 */
export function weekParts(
  page: WeeklyPage,
  lang: "fr" | "en",
): { href: string; label: string }[] {
  const en = lang === "en";
  const edition = page.edition;
  const parts: { href: string; label: string }[] = [];
  const news = edition?.news.length ?? 0;
  if (news > 0) {
    parts.push({
      href: "#actualites",
      label: en
        ? `${news} news item${news === 1 ? "" : "s"}`
        : `${news} actualité${news === 1 ? "" : "s"}`,
    });
  }
  const discoveries = edition?.discoveries.length ?? 0;
  if (discoveries > 0) {
    parts.push({
      href: "#a-decouvrir",
      label: `${discoveries} ${en ? "to discover" : "à découvrir"}`,
    });
  }
  const newcomers = page.newcomers.length;
  if (newcomers > 0) {
    parts.push({
      href: "#nouveaux-venus",
      label: en
        ? `${newcomers} newcomer${newcomers === 1 ? "" : "s"}`
        : `${newcomers} ${newcomers === 1 ? "nouveau venu" : "nouveaux venus"}`,
    });
  }
  return parts;
}
