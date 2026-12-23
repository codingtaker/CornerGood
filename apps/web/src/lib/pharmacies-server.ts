import "server-only";
import { API_URL } from "./api-url";
import type { OnDutyRoster } from "./pharmacies";

/**
 * The pharmacies on duty today, or null: not set up, no list for today, or no
 * answer. The home page waits 2 seconds at most, since it can do without; the
 * page itself waits for the source.
 */
export async function loadOnDuty(
  timeoutMs = 15_000,
): Promise<OnDutyRoster | null> {
  try {
    const response = await fetch(`${API_URL}/pharmacies/on-duty`, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const answer = (await response.json()) as { status: string } & OnDutyRoster;
    return answer.status === "ok" ? answer : null;
  } catch {
    return null;
  }
}
