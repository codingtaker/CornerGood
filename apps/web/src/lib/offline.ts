/*
 * Browser side of the offline mode (public/sw.js, ADR-022).
 */

/** Header the service worker puts on a response it gives from its cache. */
export const SAVED_AT_HEADER = "x-cornergood-saved-at";

/**
 * "le 28/11 à 14:05", in Lomé time (UTC, no daylight saving), or null when
 * the date cannot be read.
 */
export function savedAtLabel(
  iso: string | null | undefined,
  when: (day: string, month: string, hour: string, minute: string) => string = (
    day,
    month,
    hour,
    minute,
  ) => `le ${day}/${month} à ${hour}:${minute}`,
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lome",
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value;
  return when(
    part("day") ?? "",
    part("month") ?? "",
    part("hour") ?? "",
    part("minute") ?? "",
  );
}

/**
 * Asks the service worker whether this page came from its offline copy, and
 * of when. null: the page came from the network (or there is no worker).
 */
export function askCopyDate(path: string): Promise<string | null> {
  const controller = navigator.serviceWorker?.controller;
  if (!controller) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 2000);
    channel.port1.onmessage = (event: MessageEvent<{ savedAt?: unknown }>) => {
      clearTimeout(timer);
      const savedAt = event.data?.savedAt;
      resolve(typeof savedAt === "string" ? savedAt : null);
    };
    controller.postMessage({ type: "copy-date", path }, [channel.port2]);
  });
}

/**
 * Starts the service worker, in production only: in development it would
 * serve stale pages over the live reload, so a worker left by a production
 * run on the same address is removed.
 */
export async function startServiceWorker(production: boolean): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  if (!production) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
    return;
  }
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const ready = await navigator.serviceWorker.ready;
  // The files of this first page were loaded before the worker existed.
  const urls = performance
    .getEntriesByType("resource")
    .map((entry) => entry.name)
    .filter((name) => new URL(name).pathname.startsWith("/_next/static/"));
  ready.active?.postMessage({ type: "cache-static", urls });
}
