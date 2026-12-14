import "server-only";
import { API_URL } from "./api-url";
import type { WeeklyPage } from "./weekly";

/**
 * « Cette semaine », read fresh: a week published or taken off shows at
 * once. Null when the API does not answer.
 */
export async function loadWeekly(): Promise<WeeklyPage | null> {
  try {
    const response = await fetch(`${API_URL}/weekly`, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    return (await response.json()) as WeeklyPage;
  } catch {
    return null;
  }
}
