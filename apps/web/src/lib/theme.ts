/*
 * The theme (ADR-067): light, dark, or system (the phone's setting, the
 * default). Kept on this phone only (localStorage), like a setting of the
 * phone itself; the server never needs it. globals.css holds the colours.
 */

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "cornergood-theme";

/** The saved choice, "system" when there is none or storage is blocked. */
export function readTheme(): ThemeChoice {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

/** Applies a choice at once and remembers it. */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  try {
    if (choice === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // applied for this visit only
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Told when the theme changes, so every switch shows the same choice. */
export const THEME_EVENT = "cornergood-theme";

/**
 * Run in <head> before the page is drawn, so a dark choice never flashes
 * light first. Kept tiny and self-contained (allowed by the CSP's inline
 * scripts).
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;}catch(e){}})();`;
