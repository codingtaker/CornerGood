/*
 * The pure parts of the anonymous measure of use (ADR-104): what the browser
 * may send (a closed list of fields), and the words of a search as they are
 * kept (no digit, 100 characters at most).
 */

import type { ContactChannel, VisitSource } from '../database/database.types';

export const CONTACT_CHANNELS: readonly ContactChannel[] = [
  'PHONE',
  'WHATSAPP',
  'DIRECTIONS',
  'WEBSITE',
];
export const VISIT_SOURCES: readonly VisitSource[] = [
  'QR',
  'WHATSAPP',
  'SEARCH_ENGINE',
];

/** What the words of a search may keep: never longer. */
export const MAX_QUERY_LENGTH = 100;
/** After this, only the weekly totals of the words remain. */
export const QUERY_TEXT_DAYS = 90;

export type UsageEventInput =
  | { type: 'VISIT'; returningWeekly: boolean; source: VisitSource | null }
  | { type: 'CONTACT_CLICK'; listing: string; channel: ContactChannel };

const FIELDS: Record<UsageEventInput['type'], readonly string[]> = {
  VISIT: ['type', 'returningWeekly', 'source'],
  CONTACT_CLICK: ['type', 'listing', 'channel'],
};

/**
 * The event the browser sends, or null when anything is off: an unknown type
 * or field, a wrong value. Nothing else is ever stored.
 */
export function readUsageEvent(body: unknown): UsageEventInput | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return null;
  }
  const raw = body as Record<string, unknown>;
  const type = raw.type;
  if (type !== 'VISIT' && type !== 'CONTACT_CLICK') return null;
  if (Object.keys(raw).some((key) => !FIELDS[type].includes(key))) {
    return null;
  }
  if (type === 'VISIT') {
    if (typeof raw.returningWeekly !== 'boolean') return null;
    const source = raw.source ?? null;
    if (source !== null && !VISIT_SOURCES.includes(source as VisitSource)) {
      return null;
    }
    return {
      type,
      returningWeekly: raw.returningWeekly,
      source: source as VisitSource | null,
    };
  }
  const listing = raw.listing;
  const channel = raw.channel;
  if (
    typeof listing !== 'string' ||
    !/^[a-z0-9-]{1,120}$/.test(listing) ||
    !CONTACT_CHANNELS.includes(channel as ContactChannel)
  ) {
    return null;
  }
  return { type, listing, channel: channel as ContactChannel };
}

/**
 * The words of a search as kept: those already folded by the search (no
 * accent, no stop word), every digit replaced by #, since a run of digits
 * can be a phone number, then cut to 100 characters. Null without words.
 */
export function keptQuery(words: readonly string[]): string | null {
  const text = words
    .map((word) => word.replace(/[0-9]+/g, '#'))
    .join(' ')
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
  return text === '' ? null : text;
}
