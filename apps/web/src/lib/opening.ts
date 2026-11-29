import { DAYS, type OpeningHours } from "./listings";

/*
 * Whether a listing is open at a moment, from its opening hours (ADR-062):
 * times are Lomé time, which is UTC all year. The API answers the same for
 * the search (openNow); this one serves the listing page, in the browser,
 * so that a page kept offline still tells the truth of the moment.
 */

export type OpenState =
  | { open: true; closesAt: string }
  | { open: false; opensAt: string | null }
  | null;

/** The day key and "HH:MM" of a moment in Lomé. */
export function lomeMoment(now: Date): {
  day: (typeof DAYS)[number];
  time: string;
} {
  return {
    day: DAYS[(now.getUTCDay() + 6) % 7],
    time: now.toISOString().slice(11, 16),
  };
}

/**
 * Open (until when), closed (and when it opens again today), or null when
 * the hours of today are not given.
 */
export function openState(hours: OpeningHours | null, now: Date): OpenState {
  if (!hours) return null;
  const { day, time } = lomeMoment(now);
  const ranges = hours[day];
  if (ranges === undefined) return null;
  const current = ranges.find(([from, to]) => from <= time && time < to);
  if (current) return { open: true, closesAt: current[1] };
  const next = ranges.find(([from]) => from > time);
  return { open: false, opensAt: next ? next[0] : null };
}
