import { InvalidInputError } from '../auth/account-input';

/*
 * What the administrator writes for « Cette semaine » (ADR-106): a short
 * introduction, up to five published listings to discover, up to five news
 * items that each name and link their source.
 */

export const MAX_DISCOVERIES = 5;
export const MAX_NEWS = 5;

export interface WeeklyDiscoveryInput {
  /** The listing's id, as the back-office lists it. */
  id: string;
  note: string | null;
}

export interface WeeklyNewsInput {
  title: string;
  body: string | null;
  sourceLabel: string;
  sourceUrl: string;
  /** A photo sent beforehand by the administrator (ADR-107). */
  photoId: string | null;
  /** A short section name, such as « Santé » (ADR-107). */
  section: string | null;
}

/** Longest section name of a news item (ADR-107). */
export const MAX_SECTION = 30;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface WeeklyEditionInput {
  intro: string | null;
  discoveries: WeeklyDiscoveryInput[];
  news: WeeklyNewsInput[];
}

/** The Monday of the week of a date, "YYYY-MM-DD" (Lomé is on UTC). */
export function mondayOf(date: Date): string {
  const day = (date.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() - day,
    ),
  )
    .toISOString()
    .slice(0, 10);
}

/** The Sunday that ends the week starting on a Monday. */
export function sundayOf(monday: string): string {
  const date = new Date(`${monday}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 6);
  return date.toISOString().slice(0, 10);
}

/** A week in the address: its Monday, "YYYY-MM-DD"; null otherwise. */
export function readWeekStart(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }
  return date.getUTCDay() === 1 ? value : null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed === '' ? null : trimmed;
}

function list(value: unknown): Record<string, unknown>[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  return value.map((item) =>
    typeof item === 'object' && item !== null
      ? (item as Record<string, unknown>)
      : {},
  );
}

function isWebAddress(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** The edition sent by the back-office; throws InvalidInputError. */
export function readWeeklyEdition(body: unknown): WeeklyEditionInput {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)
      : {};
  const problems: Record<string, string> = {};

  const intro = text(raw.intro);
  if (intro && intro.length > 280) {
    problems.intro = 'Introduction : 280 caractères au plus.';
  }

  const discoveries: WeeklyDiscoveryInput[] = [];
  const rawDiscoveries = list(raw.discoveries);
  if (rawDiscoveries === null || rawDiscoveries.length > MAX_DISCOVERIES) {
    problems.discoveries = 'Choisissez au plus 5 fiches.';
  } else {
    const seen = new Set<string>();
    for (const item of rawDiscoveries) {
      const id = text(item.id)?.toLowerCase() ?? null;
      const note = text(item.note);
      if (
        !id ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          id,
        ) ||
        seen.has(id)
      ) {
        problems.discoveries =
          'Choisissez des fiches publiées, chacune une fois.';
        break;
      }
      if (note && note.length > 140) {
        problems.discoveries = 'Le mot sur une fiche : 140 caractères au plus.';
        break;
      }
      seen.add(id);
      discoveries.push({ id, note });
    }
  }

  const news: WeeklyNewsInput[] = [];
  const rawNews = list(raw.news);
  if (rawNews === null || rawNews.length > MAX_NEWS) {
    problems.news = 'Au plus 5 actualités.';
  } else {
    for (const item of rawNews) {
      const title = text(item.title);
      const newsBody = text(item.body);
      const sourceLabel = text(item.sourceLabel);
      const sourceUrl = text(item.sourceUrl);
      if (!title || title.length > 120) {
        problems.news = 'Chaque actualité a un titre de 1 à 120 caractères.';
        break;
      }
      if (newsBody && newsBody.length > 400) {
        problems.news = 'Le texte d’une actualité : 400 caractères au plus.';
        break;
      }
      if (
        !sourceLabel ||
        sourceLabel.length > 80 ||
        !sourceUrl ||
        sourceUrl.length > 500 ||
        !isWebAddress(sourceUrl)
      ) {
        problems.news =
          'Chaque actualité nomme sa source et donne son adresse (https://…).';
        break;
      }
      const section = text(item.section);
      if (section && section.length > MAX_SECTION) {
        problems.news = 'La rubrique d’une actualité : 30 caractères au plus.';
        break;
      }
      const photoId = text(item.photoId)?.toLowerCase() ?? null;
      if (photoId && !UUID.test(photoId)) {
        problems.news = 'Envoyez de nouveau la photo de cette actualité.';
        break;
      }
      news.push({
        title,
        body: newsBody,
        sourceLabel,
        sourceUrl,
        photoId,
        section,
      });
    }
  }

  if (Object.keys(problems).length > 0) throw new InvalidInputError(problems);
  return { intro, discoveries, news };
}
