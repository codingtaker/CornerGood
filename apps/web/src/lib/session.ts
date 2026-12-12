import "server-only";
import { cookies } from "next/headers";
import { API_URL } from "./api-url";
import { SESSION_COOKIE } from "./session-cookie";
import { LANG_COOKIE, isLang } from "./ui-text";

export type Role = "PROFESSIONAL" | "MODERATOR" | "ADMIN";

export interface SessionUser {
  id: string;
  role: Role;
  fullName: string;
  /**
   * A professional who has not accepted the conditions in force (ADR-089):
   * the professional space sends them to /accepter-les-conditions first.
   */
  termsPending: boolean;
  /**
   * A team member without a secret phrase (ADR-100): the back-office sends
   * them to /phrase-secrete first.
   */
  phrasePending: boolean;
}

/** Roles that may open /admin. The API checks it again on every call. */
export const ADMIN_ROLES: Role[] = ["MODERATOR", "ADMIN"];

/**
 * Calls the API on behalf of the visitor, with their session cookie.
 * Server components only: the cookie is HttpOnly, page scripts cannot read it.
 */
export async function apiFetch(path: string): Promise<Response> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  // The language too, so the API answers in it (its messages, ADR-070).
  const lang = jar.get(LANG_COOKIE)?.value;
  const sent = [
    token && `${SESSION_COOKIE}=${token}`,
    lang && isLang(lang) && `${LANG_COOKIE}=${lang}`,
  ].filter(Boolean);
  return fetch(`${API_URL}${path}`, {
    headers: sent.length > 0 ? { Cookie: sent.join("; ") } : {},
    cache: "no-store",
  });
}

/** The signed-in user, or null when there is no valid session. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const response = await apiFetch("/auth/me");
  if (!response.ok) return null;
  const body = (await response.json()) as { user: SessionUser };
  return body.user;
}
