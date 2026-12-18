import "server-only";
import type { Announcement } from "./announcements";
import { API_URL } from "./api-url";

/** The announcements, read fresh; null when the API does not answer. */
export async function loadAnnouncements(): Promise<Announcement[] | null> {
  try {
    const response = await fetch(`${API_URL}/announcements`, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    return ((await response.json()) as { data: Announcement[] }).data;
  } catch {
    return null;
  }
}
