"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  fr,
  translator,
  uiFor,
  type Lang,
  type Translate,
  type UiText,
} from "@/lib/ui-text";

/*
 * The visitor's language for the components drawn in the browser. The
 * layout reads the cookie on the server and passes it down, so the page and
 * its components always speak the same language. French without a provider
 * (tests, a page that has none).
 */
const LangContext = createContext<UiText>(fr);

export function LangProvider({
  lang,
  children,
}: {
  lang: Lang;
  children: ReactNode;
}) {
  return (
    <LangContext.Provider value={uiFor(lang)}>{children}</LangContext.Provider>
  );
}

/** A text in the visitor's language: `t("Enregistrer", "Save")`. */
export function useT(): Translate {
  return translator(useContext(LangContext).lang);
}

/** The words in the visitor's language. */
export function useUi(): UiText {
  return useContext(LangContext);
}
