// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Runs public/sw.js as the browser would, against an in-memory Cache API
 * and a network the test controls.
 */

const ORIGIN = "https://cornergood.test";
const code = readFileSync(
  join(__dirname, "..", "..", "public", "sw.js"),
  "utf8",
);

class FakeCache {
  entries = new Map<string, Response>();
  async match(key: Request | string) {
    const hit = this.entries.get(
      typeof key === "string" ? new URL(key, ORIGIN).href : key.url,
    );
    return hit ? hit.clone() : undefined;
  }
  async put(key: Request | string, response: Response) {
    const url = typeof key === "string" ? new URL(key, ORIGIN).href : key.url;
    this.entries.delete(url);
    this.entries.set(url, response);
  }
  async delete(key: Request | string) {
    return this.entries.delete(
      typeof key === "string" ? new URL(key, ORIGIN).href : key.url,
    );
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
}

class FakeCaches {
  stores = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.stores.has(name)) this.stores.set(name, new FakeCache());
    return this.stores.get(name)!;
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
}

type Handler = (event: unknown) => void;
type Network = (url: string) => Promise<Response>;

let caches: FakeCaches;
let handlers: Record<string, Handler>;
let network: Network;
let fetched: string[];

/** A same-origin response, as fetch gives it ("basic"). */
function reply(body: string, init: ResponseInit = {}): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, "type", { value: "basic" });
  return response;
}

const offline: Network = () => Promise.reject(new TypeError("Failed to fetch"));

function load() {
  caches = new FakeCaches();
  handlers = {};
  fetched = [];
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
  };
  const fetchFn = (input: Request | string) => {
    const url =
      typeof input === "string" ? new URL(input, ORIGIN).href : input.url;
    fetched.push(url);
    return network(url);
  };
  new Function("self", "caches", "fetch", code)(self, caches, fetchFn);
}

/** Dispatches a fetch event; undefined when the worker lets it through. */
async function request(
  path: string,
  init: { mode?: RequestMode; method?: string } = {},
): Promise<Response | undefined> {
  const url = new URL(path, ORIGIN).href;
  const req = { url, method: init.method ?? "GET", mode: init.mode ?? "cors" };
  let answer: Promise<Response> | undefined;
  const waits: Promise<unknown>[] = [];
  handlers.fetch({
    request: req,
    respondWith: (p: Promise<Response>) => (answer = p),
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  });
  if (!answer) return undefined;
  const response = await answer;
  await Promise.all(waits);
  return response;
}

const page = (path: string) => request(path, { mode: "navigate" });

async function lifecycle(type: "install" | "activate") {
  const waits: Promise<unknown>[] = [];
  handlers[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

async function message(data: unknown): Promise<unknown> {
  let answer: unknown;
  const waits: Promise<unknown>[] = [];
  handlers.message({
    data,
    ports: [{ postMessage: (m: unknown) => (answer = m) }],
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  });
  await Promise.all(waits);
  return answer;
}

const OFFLINE_HTML =
  '<html><head><link rel="stylesheet" href="/_next/static/css/app-1a2b.css"></head><body>Pas de connexion</body></html>';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-29T10:00:00Z"));
  network = async (url) => reply(`network ${new URL(url).pathname}`);
  load();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("public pages", () => {
  it("come from the network, and from the kept copy when offline, with its date", async () => {
    expect(await (await page("/fiches/atelier-afi"))!.text()).toBe(
      "network /fiches/atelier-afi",
    );

    network = offline;
    const copy = (await page("/fiches/atelier-afi"))!;
    expect(await copy.text()).toBe("network /fiches/atelier-afi");
    expect(copy.headers.get("x-cornergood-saved-at")).toBe(
      "2026-11-29T10:00:00.000Z",
    );
    // The page asks, once, whether it came from a copy.
    expect(
      await message({ type: "copy-date", path: "/fiches/atelier-afi" }),
    ).toEqual({
      savedAt: "2026-11-29T10:00:00.000Z",
    });
    expect(
      await message({ type: "copy-date", path: "/fiches/atelier-afi" }),
    ).toEqual({
      savedAt: null,
    });
  });

  it("keep the home page and searches, each address apart", async () => {
    await page("/");
    await page("/recherche?q=ecran");
    await page("/pharmacies-de-garde");
    network = offline;
    expect(await (await page("/"))!.text()).toBe("network /");
    expect(await (await page("/recherche?q=ecran"))!.text()).toBe(
      "network /recherche",
    );
    expect(await (await page("/pharmacies-de-garde"))!.text()).toBe(
      "network /pharmacies-de-garde",
    );
    expect((await page("/recherche?q=pain"))!.status).toBe(503);
  });

  it("never show a copy more than 24 hours old", async () => {
    await page("/fiches/atelier-afi");
    vi.setSystemTime(new Date("2026-11-30T10:00:01Z"));
    network = offline;
    const answer = (await page("/fiches/atelier-afi"))!;
    expect(await answer.text()).toBe("Pas de connexion.");
    const fresh = await caches.open("cornergood-fresh-v1");
    expect(fresh.entries.size).toBe(0);
  });

  it("forget a listing as soon as the server stops showing it", async () => {
    await page("/fiches/atelier-afi");
    network = async () => reply("Introuvable", { status: 404 });
    expect((await page("/fiches/atelier-afi"))!.status).toBe(404);
    network = offline;
    expect(await (await page("/fiches/atelier-afi"))!.text()).toBe(
      "Pas de connexion.",
    );
  });

  it("fall back on the copy when the server fails", async () => {
    await page("/");
    network = async () => reply("Erreur", { status: 502 });
    expect(await (await page("/"))!.text()).toBe("network /");
  });

  it("give way to the copy when the network is too slow", async () => {
    await page("/");
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-29T10:05:00Z"));
    network = () => new Promise(() => undefined); // never answers
    // Dispatched by hand: the hanging network keeps waitUntil open forever.
    let answer: Promise<Response> | undefined;
    handlers.fetch({
      request: { url: `${ORIGIN}/`, method: "GET", mode: "navigate" },
      respondWith: (p: Promise<Response>) => (answer = p),
      waitUntil: () => undefined,
    });
    let settled = false;
    void answer!.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(5900);
    expect(settled).toBe(false); // still giving the network its chance
    await vi.advanceTimersByTimeAsync(100);
    expect(await (await answer!).text()).toBe("network /");
  });
});

describe("pages that are never kept", () => {
  it.each([
    "/pro",
    "/pro/fiches/12",
    "/admin/moderation",
    "/connexion",
    "/inscription",
  ])(
    "%s goes to the network, and offline shows the offline page",
    async (path) => {
      await page(path);
      network = offline;
      expect(await (await page(path))!.text()).toBe("Pas de connexion.");
    },
  );

  it("serves the cached offline page, with its style sheet, once installed", async () => {
    network = async (url) =>
      url.endsWith("/hors-ligne") ? reply(OFFLINE_HTML) : reply("css");
    await lifecycle("install");
    expect(fetched).toContain(`${ORIGIN}/_next/static/css/app-1a2b.css`);
    network = offline;
    expect(await (await page("/pro"))!.text()).toBe(OFFLINE_HTML);
    expect(
      await (await request("/_next/static/css/app-1a2b.css"))!.text(),
    ).toBe("css");
  });
});

describe("API answers", () => {
  it("keep the search for offline use, marked with its date", async () => {
    await request("/api/v1/search?q=ecran", {});
    network = offline;
    const copy = (await request("/api/v1/search?q=ecran"))!;
    expect(await copy.text()).toBe("network /api/v1/search");
    expect(copy.headers.get("x-cornergood-saved-at")).not.toBeNull();
  });

  it("keep the photos of a listing", async () => {
    await request("/api/v1/listings/atelier-afi/photos/7");
    network = offline;
    expect((await request("/api/v1/listings/atelier-afi/photos/7"))!.ok).toBe(
      true,
    );
  });

  it("store nothing the API marks no-store", async () => {
    network = async () =>
      reply("{}", { headers: { "cache-control": "no-store" } });
    await request("/api/v1/search?q=ecran");
    network = offline;
    expect((await request("/api/v1/search?q=ecran"))!.type).toBe("error");
  });

  it.each([
    "/api/v1/auth/me",
    "/api/v1/pro/listings",
    "/api/v1/admin/listings",
    "/api/v1/communes/locate?lat=6.1&lng=1.2",
    "/api/v1/listings/atelier-afi/reports",
  ])("lets %s through untouched", async (path) => {
    expect(await request(path)).toBeUndefined();
  });

  it("lets other sites and other methods through untouched", async () => {
    expect(
      await request("https://tile.openstreetmap.org/15/1/2.png"),
    ).toBeUndefined();
    // Even with the path of something this site keeps.
    expect(
      await request("https://other.test/api/v1/search?q=ecran"),
    ).toBeUndefined();
    expect(
      await request("https://other.test/_next/static/a.js"),
    ).toBeUndefined();
    expect(
      await request("/api/v1/search?q=ecran", { method: "POST" }),
    ).toBeUndefined();
  });

  it("answer the reference lists from the copy, refreshed behind", async () => {
    await request("/api/v1/categories");
    network = async () => reply("new list");
    expect(await (await request("/api/v1/categories"))!.text()).toBe(
      "network /api/v1/categories",
    );
    expect(await (await request("/api/v1/categories"))!.text()).toBe(
      "new list",
    );
  });
});

describe("Next.js files and versions", () => {
  it("keeps the logo and the icons for offline pages", async () => {
    for (const path of [
      "/brand/logo.webp",
      "/icons/icon-192.png",
      "/favicon.ico",
    ]) {
      await request(path);
    }
    network = offline;
    expect((await request("/brand/logo.webp"))!.ok).toBe(true);
    expect((await request("/icons/icon-192.png"))!.ok).toBe(true);
  });

  it("serves the hashed files from the cache, without the network", async () => {
    await request("/_next/static/chunks/main-9f.js");
    network = offline;
    expect(
      await (await request("/_next/static/chunks/main-9f.js"))!.text(),
    ).toBe("network /_next/static/chunks/main-9f.js");
  });

  it("caches the files of the first page, but only this site's Next.js files", async () => {
    await message({
      type: "cache-static",
      urls: [
        `${ORIGIN}/_next/static/chunks/page-1.js`,
        `${ORIGIN}/api/v1/pro/listings`,
        "https://evil.test/_next/static/x.js",
      ],
    });
    expect(fetched).toEqual([`${ORIGIN}/_next/static/chunks/page-1.js`]);
  });

  it("deletes the caches of an older version when activated", async () => {
    await caches.open("cornergood-static-v0");
    await caches.open("other-app");
    await caches.open("cornergood-static-v1");
    await lifecycle("activate");
    expect(await caches.keys()).toEqual(["other-app", "cornergood-static-v1"]);
  });
});
