/** A message of the administrator to every user, under the bell (ADR-108). */
export interface Announcement {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  publishedAt: string;
}

/**
 * When the user last opened the notifications, kept on the phone: a visitor
 * has no account, and a professional reads the same messages as everyone.
 */
export const SEEN_KEY = "cornergood-notifications-seen";

/** The newest message has come out since the user last looked. */
export function hasUnread(
  announcements: Announcement[],
  seenAt: string | null,
): boolean {
  const newest = announcements[0]?.publishedAt;
  if (!newest) return false;
  return !seenAt || Date.parse(newest) > Date.parse(seenAt);
}

export function readSeen(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

/** Remembers the newest message as read; nothing when storage is refused. */
export function markSeen(announcements: Announcement[]): void {
  const newest = announcements[0]?.publishedAt;
  if (!newest) return;
  try {
    window.localStorage.setItem(SEEN_KEY, newest);
    window.dispatchEvent(new Event(SEEN_KEY));
  } catch {
    // Private browsing: the dot simply stays.
  }
}

/** "18 décembre 2026, 14:05" in the user's language, Lomé time (UTC). */
export function announcementDate(iso: string, lang: "fr" | "en"): string {
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(iso));
}
