/*
 * Installing the app from the site (ADR-091). Chrome and its family offer it
 * through the "beforeinstallprompt" event, often fired before React starts:
 * INSTALL_SCRIPT, in <head>, keeps the event for later. Safari on iPhone has
 * no such event: the visitor is shown the gestures instead.
 */

/** How this phone can install the app. */
export type InstallWay =
  /** Opened from the home screen already (or inside the Android app). */
  | "installed"
  /** The browser can ask right now. */
  | "prompt"
  /** iPhone or iPad: "Partager", then "Sur l'écran d'accueil". */
  | "ios"
  /** An Android phone whose browser did not offer it: its own menu. */
  | "android"
  /** A computer, or not known yet (on the server). */
  | "other";

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    cornergoodInstall?: InstallPromptEvent | null;
    cornergoodInstalled?: boolean;
  }
}

/** Told when the browser offers the installation, or when it is done. */
export const INSTALL_EVENT = "cornergood-install";

/**
 * Run in <head>: keeps the browser's offer, and its own banner away, since
 * the site shows its button. Tiny and self-contained, like THEME_SCRIPT.
 */
export const INSTALL_SCRIPT = `(function(){function tell(){window.dispatchEvent(new Event("${INSTALL_EVENT}"));}window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.cornergoodInstall=e;tell();});window.addEventListener("appinstalled",function(){window.cornergoodInstall=null;window.cornergoodInstalled=true;tell();});})();`;

function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    // Safari's own flag, older than the media query.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function installWay(): InstallWay {
  if (window.cornergoodInstalled || isStandalone()) return "installed";
  if (window.cornergoodInstall) return "prompt";
  const agent = navigator.userAgent;
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (
    /iPhone|iPad|iPod/.test(agent) ||
    (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
  ) {
    return "ios";
  }
  if (/Android/.test(agent)) return "android";
  return "other";
}

export function onInstallChange(listener: () => void): () => void {
  window.addEventListener(INSTALL_EVENT, listener);
  return () => window.removeEventListener(INSTALL_EVENT, listener);
}

/** Opens the browser's window. It can be used once: the browser's rule. */
export async function askInstall(): Promise<void> {
  const offer = window.cornergoodInstall;
  if (!offer) return;
  window.cornergoodInstall = null;
  try {
    await offer.prompt();
    await offer.userChoice;
  } catch {
    // The browser changed its mind: its menu remains.
  }
  window.dispatchEvent(new Event(INSTALL_EVENT));
}

/** When the card was closed, on this phone only. */
export const INSTALL_CLOSED_KEY = "cornergood-install-closed";
const QUIET_MS = 30 * 24 * 60 * 60 * 1000;

/** Closed less than 30 days ago. Blocked storage: do not insist. */
export function installCardClosed(now: number = Date.now()): boolean {
  try {
    const at = Number(window.localStorage.getItem(INSTALL_CLOSED_KEY));
    return at > 0 && now - at < QUIET_MS;
  } catch {
    return true;
  }
}

export function closeInstallCard(now: number = Date.now()): void {
  try {
    window.localStorage.setItem(INSTALL_CLOSED_KEY, String(now));
  } catch {
    // closed for this visit only
  }
}
