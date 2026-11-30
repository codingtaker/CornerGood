import { cookies } from "next/headers";
import { LANG_COOKIE, isLang, uiFor, type Lang, type UiText } from "./ui-text";

/*
 * The visitor's language on the server (ADR-067): the cookie set by the
 * preferences panel, French without it. Server components only.
 */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : "fr";
}

/** The words of the visitor's language, for a server component. */
export async function getUi(): Promise<UiText> {
  return uiFor(await getLang());
}
