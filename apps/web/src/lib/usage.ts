/*
 * The anonymous measure of use (ADR-104), on the phone's side. The phone
 * keeps only the week of its last visit, so that it can tell « came back
 * from last week: yes or no » without the server ever linking two visits.
 * Nothing is sent but a closed list of fields; the API records nothing while
 * the measure is off on the server.
 */

export const VISIT_WEEK_KEY = "cornergood-visit-week";

export type ContactChannel = "PHONE" | "WHATSAPP" | "DIRECTIONS" | "WEBSITE";
export type VisitSource = "QR" | "SHARE" | "SEARCH_ENGINE";

export type UsageEvent =
  | { type: "VISIT"; returningWeekly: boolean; source: VisitSource | null }
  | { type: "CONTACT_CLICK"; listing: string; channel: ContactChannel };

/** The Monday of the week, "YYYY-MM-DD", in Lomé time (UTC). */
export function weekOf(date: Date): string {
  const day = (date.getUTCDay() + 6) % 7; // Monday 0 … Sunday 6
  const monday = new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() - day,
    ),
  );
  return monday.toISOString().slice(0, 10);
}

function weekBefore(week: string): string {
  const monday = new Date(`${week}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - 7);
  return monday.toISOString().slice(0, 10);
}

const SEARCH_ENGINES =
  /(^|\.)(google|bing|yahoo|duckduckgo|ecosia|qwant|yandex|baidu)\.[a-z.]+$/;

/**
 * Where the visit comes from: ?src=qr (a poster) or ?src=partage (a link sent
 * with the share button, by any app, ADR-105), else a search engine by the page that led here. Only the kind is
 * kept, never the address of that page.
 */
export function visitSource(
  search: string,
  referrer: string,
): VisitSource | null {
  const src = new URLSearchParams(search).get("src");
  if (src === "qr") return "QR";
  if (src === "partage") return "SHARE";
  try {
    if (SEARCH_ENGINES.test(new URL(referrer).hostname)) return "SEARCH_ENGINE";
  } catch {
    // No page before this one, or not an address.
  }
  return null;
}

/** The visit to send, once a week per phone; null when already sent. */
export function visitToSend(
  storedWeek: string | null,
  now: Date,
  search: string,
  referrer: string,
): { week: string; event: UsageEvent } | null {
  const week = weekOf(now);
  if (storedWeek === week) return null;
  return {
    week,
    event: {
      type: "VISIT",
      returningWeekly: storedWeek === weekBefore(week),
      source: visitSource(search, referrer),
    },
  };
}

/** Sent without waiting, even as the page is left; a failure is ignored. */
export function sendUsage(event: UsageEvent): void {
  try {
    void fetch("/api/v1/events", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    }).catch(() => {});
  } catch {
    // No fetch: nothing to count.
  }
}
