import { InvalidInputError } from '../auth/account-input';

/* What the administrator writes for an announcement (ADR-108). */

export const MAX_TITLE = 80;
export const MAX_BODY = 500;

export interface AnnouncementInput {
  title: string;
  body: string;
  /** A page to read more, https only. */
  linkUrl: string | null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Reads the body of POST /admin/announcements, or throws the problems. */
export function readAnnouncement(body: unknown): AnnouncementInput {
  const input = (body ?? {}) as Record<string, unknown>;
  const problems: Record<string, string> = {};
  const title = text(input.title)?.replace(/\s+/g, ' ') ?? null;
  // The text keeps its line breaks: an announcement may have paragraphs.
  const message = text(input.body)?.replace(/[ \t]+/g, ' ') ?? null;
  const linkUrl = text(input.linkUrl);
  if (!title || title.length > MAX_TITLE) {
    problems.title = `Un titre de 1 à ${MAX_TITLE} caractères.`;
  }
  if (!message || message.length > MAX_BODY) {
    problems.body = `Un message de 1 à ${MAX_BODY} caractères.`;
  }
  if (linkUrl !== null && !isHttpsUrl(linkUrl)) {
    problems.linkUrl = 'Un lien complet, qui commence par https://.';
  }
  if (Object.keys(problems).length > 0) throw new InvalidInputError(problems);
  return { title: title!, body: message!, linkUrl };
}

function isHttpsUrl(value: string): boolean {
  if (value.length > 500) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}
