/*
 * CornerGood service worker: the offline mode of ADR-022 (contract §8).
 *
 * - Next.js files (/_next/static, names carry a hash): cache first.
 * - Reference lists, icons, commune shapes: stale-while-revalidate.
 * - Public pages (/, /recherche, /pharmacies-de-garde, /fiches/…), the search and listing photos:
 *   network first. The copy kept for offline use is at most 24 hours old,
 *   and a listing the server no longer shows (404, 410) is deleted at once.
 * - Everything else, above all /pro, /admin and the sign-in pages and their
 *   API (/auth, /pro, /admin), is never stored: offline, a page shows the
 *   "Pas de connexion" page instead.
 *
 * Only this site's own requests are handled; map tiles go to their server.
 * A plain script, without build step: public/ is served as it is. It is
 * tested by src/app/service-worker.test.ts, which runs it against a fake
 * Cache API.
 */

const VERSION = "v1";
const STATIC = `cornergood-static-${VERSION}`;
const REFERENCE = `cornergood-reference-${VERSION}`;
const FRESH = `cornergood-fresh-${VERSION}`;
const LIMITS = { [STATIC]: 200, [REFERENCE]: 40, [FRESH]: 80 };

const OFFLINE_PAGE = "/hors-ligne";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Past this, a slow network gives way to the copy, if there is one. */
const NETWORK_WAIT_MS = 6000;
/** Date a copy was saved, on the responses the cache gives back. */
const SAVED_AT = "x-cornergood-saved-at";

const PUBLIC_PAGE = /^\/(recherche|pharmacies-de-garde|fiches\/[^/]+)?$/;
const REFERENCE_API = /^\/api\/v1\/(categories|communes|services)$/;
const FRESH_API = /^\/api\/v1\/(search|listings\/[^/]+(\/photos\/[^/]+)?)$/;
const REFERENCE_FILE =
  /^\/(manifest\.webmanifest|favicon\.ico|apple-icon\.png|(icons|brand|data)\/[^/]+)$/;

/** Which strategy a request gets; null: not handled, straight to the network. */
function strategyOf(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return null;
  const path = url.pathname;
  if (request.mode === "navigate") {
    return PUBLIC_PAGE.test(path) ? "page" : "navigate";
  }
  if (path.startsWith("/_next/static/")) return "static";
  if (REFERENCE_API.test(path) || REFERENCE_FILE.test(path)) return "reference";
  if (FRESH_API.test(path)) return "fresh";
  return null;
}

/** Pages are chosen by address above; an API answer must also allow it. */
function storable(response, strategy) {
  if (!response || !response.ok || response.type !== "basic") return false;
  if (strategy === "page") return true;
  return !/no-store/i.test(response.headers.get("cache-control") || "");
}

async function save(cacheName, key, response) {
  const headers = new Headers(response.headers);
  headers.set(SAVED_AT, new Date().toISOString());
  headers.delete("vary");
  const copy = new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
  const cache = await caches.open(cacheName);
  await cache.put(key, copy);
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - LIMITS[cacheName]))) {
    await cache.delete(old);
  }
}

/** The copy of key if it is less than 24 hours old; an older one is deleted. */
async function recentCopy(key) {
  const cache = await caches.open(FRESH);
  const copy = await cache.match(key, { ignoreVary: true });
  if (!copy) return null;
  const savedAt = Date.parse(copy.headers.get(SAVED_AT) || "");
  if (!(Date.now() - savedAt <= MAX_AGE_MS)) {
    await cache.delete(key);
    return null;
  }
  return copy;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms, "slow"));

/** Addresses of the pages last given from a copy, with the copy's date. */
const servedCopies = new Map();

async function networkFirst(event, strategy) {
  const { request } = event;
  const url = new URL(request.url);
  const key = url.origin + url.pathname + url.search;

  const network = fetch(request).then(async (response) => {
    if (response.status === 404 || response.status === 410) {
      // Withdrawn or suspended: no copy may outlive it.
      await (await caches.open(FRESH)).delete(key);
    } else if (storable(response, strategy)) {
      await save(FRESH, key, response.clone());
    }
    return response;
  });
  event.waitUntil(network.catch(() => undefined));

  const first = await Promise.race([
    network.catch(() => "failed"),
    pause(NETWORK_WAIT_MS),
  ]);
  if (typeof first === "object" && first.status < 500) return first;

  const copy = await recentCopy(key);
  if (copy) {
    if (strategy === "page") {
      servedCopies.set(url.pathname + url.search, copy.headers.get(SAVED_AT));
    }
    return copy;
  }
  if (typeof first === "object") return first; // a server error, no copy
  if (first === "slow") {
    try {
      return await network;
    } catch {
      // offline after all
    }
  }
  return null;
}

async function offlinePage() {
  const cache = await caches.open(STATIC);
  const page = await cache.match(OFFLINE_PAGE, { ignoreVary: true });
  return (
    page ||
    new Response("Pas de connexion.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (storable(response, "static")) await save(STATIC, request.url, response.clone());
  return response;
}

async function staleWhileRevalidate(event) {
  const { request } = event;
  const cache = await caches.open(REFERENCE);
  const hit = await cache.match(request, { ignoreVary: true });
  const network = fetch(request).then(async (response) => {
    if (storable(response, "reference")) {
      await save(REFERENCE, request.url, response.clone());
    }
    return response;
  });
  if (hit) {
    event.waitUntil(network.catch(() => undefined));
    return hit;
  }
  return network;
}

async function handle(event, strategy) {
  switch (strategy) {
    case "static":
      return cacheFirst(event.request);
    case "reference":
      return staleWhileRevalidate(event);
    case "fresh":
      return (await networkFirst(event, strategy)) || Response.error();
    case "page":
      return (await networkFirst(event, strategy)) || offlinePage();
    default:
      return fetch(event.request).catch(() => offlinePage());
  }
}

self.addEventListener("fetch", (event) => {
  const strategy = strategyOf(event.request);
  if (strategy) event.respondWith(handle(event, strategy));
});

/** Caches the "Pas de connexion" page, with its style sheets. */
async function saveOfflinePage() {
  const response = await fetch(OFFLINE_PAGE);
  if (!response.ok) throw new Error(`${OFFLINE_PAGE}: ${response.status}`);
  const html = await response.clone().text();
  await save(STATIC, OFFLINE_PAGE, response);
  const sheets = html.match(/\/_next\/static\/[^"'\s]+\.css/g) || [];
  await saveStatic(sheets);
}

async function saveStatic(urls) {
  for (const raw of new Set(urls)) {
    const url = new URL(raw, self.location.origin);
    if (url.origin !== self.location.origin) continue;
    if (!url.pathname.startsWith("/_next/static/")) continue;
    const cache = await caches.open(STATIC);
    if (await cache.match(url.href)) continue;
    try {
      const response = await fetch(url.href);
      if (storable(response, "static")) await save(STATIC, url.href, response);
    } catch {
      // fetched again on the next visit
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(saveOfflinePage().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  const current = [STATIC, REFERENCE, FRESH];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("cornergood-") && !current.includes(name))
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "copy-date" && typeof data.path === "string") {
    // When this page came from a copy, the page shows its date (§8).
    const savedAt = servedCopies.get(data.path) || null;
    servedCopies.delete(data.path);
    if (event.ports[0]) event.ports[0].postMessage({ savedAt });
  } else if (data.type === "cache-static" && Array.isArray(data.urls)) {
    // The Next.js files of the first page, loaded before this worker ran.
    event.waitUntil(saveStatic(data.urls.filter((u) => typeof u === "string")));
  }
});
