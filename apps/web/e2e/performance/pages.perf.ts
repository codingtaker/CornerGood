import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type Browser } from "@playwright/test";
import {
  CPU_SLOWDOWN,
  LOADS_PER_PAGE,
  NETWORK_PROFILES,
  PERF_LISTINGS,
  QUIET_MS,
  pagesCsv,
  pagesMarkdown,
  type MeasuredPage,
  type NetworkProfile,
  type PageMeasure,
} from "../../src/lib/page-measures";

/*
 * The weight and load times of the main pages (ADR-085), measured on the
 * production build through a simulated slow mobile network. Each load is a
 * first visit: a new browser context, so nothing is cached. The numbers and
 * the report are in src/lib/page-measures.ts.
 */
const PAGES: MeasuredPage[] = [
  { id: "accueil", label: "Accueil", path: "/" },
  {
    id: "recherche",
    label: "Résultats d'une recherche",
    path: "/recherche?q=pharmacie",
  },
  {
    id: "fiche",
    label: "Fiche d'une activité",
    path: "/fiches/atelier-navigateur-kodjo",
  },
  {
    id: "carte",
    label: "Résultats sur la carte",
    path: "/recherche?q=pharmacie&vue=carte",
  },
];

/** kbit/s into the bytes per second Chromium expects. */
const bytesPerSecond = (kbps: number) => (kbps * 1000) / 8;

async function measure(
  browser: Browser,
  options: Parameters<Browser["newContext"]>[0],
  page: MeasuredPage,
  profile: NetworkProfile,
): Promise<PageMeasure> {
  const context = await browser.newContext(options);
  try {
    const tab = await context.newPage();
    const cdp = await context.newCDPSession(tab);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: profile.latencyMs,
      downloadThroughput: bytesPerSecond(profile.downKbps),
      uploadThroughput: bytesPerSecond(profile.upKbps),
    });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });

    let bytes = 0;
    let requests = 0;
    // By id: a redirect announces the same request twice.
    const pending = new Map<string, string>();
    let lastActivity = Date.now();
    cdp.on("Network.requestWillBeSent", (event) => {
      requests += 1;
      pending.set(event.requestId, event.request.url);
      lastActivity = Date.now();
    });
    cdp.on("Network.loadingFinished", (event) => {
      bytes += event.encodedDataLength;
      pending.delete(event.requestId);
      lastActivity = Date.now();
    });
    cdp.on("Network.loadingFailed", (event) => {
      pending.delete(event.requestId);
      lastActivity = Date.now();
    });

    // The largest paint, kept by the page from its very start.
    await tab.addInitScript(() => {
      const w = window as unknown as { __lcp: number | null };
      w.__lcp = null;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });

    await tab.goto(page.path, { waitUntil: "load", timeout: 180_000 });
    // What comes after the load (data, the map and its tiles, links fetched
    // ahead) counts in the weight. Playwright's "networkidle" (0.5 s of quiet)
    // stops too early on a slowed phone, still busy running the page before
    // its next request; here, QUIET_MS without any request, at most 60 s.
    const deadline = Date.now() + 60_000;
    while (
      Date.now() < deadline &&
      (pending.size > 0 || Date.now() - lastActivity < QUIET_MS)
    ) {
      await tab.waitForTimeout(250);
    }
    if (Date.now() >= deadline) {
      console.log(
        `${page.id} (${profile.id}) jamais au repos ; en cours :`,
        [...pending.values()].slice(0, 5),
      );
    }

    const times = await tab.evaluate(() => {
      const navigation = performance.getEntriesByType(
        "navigation",
      )[0] as PerformanceNavigationTiming;
      const fcp = performance
        .getEntriesByType("paint")
        .find((entry) => entry.name === "first-contentful-paint");
      return {
        fcpMs: fcp ? fcp.startTime : null,
        lcpMs: (window as unknown as { __lcp: number | null }).__lcp,
        loadMs: navigation.loadEventEnd,
      };
    });
    return {
      pageId: page.id,
      profileId: profile.id,
      bytes,
      requests,
      ...times,
    };
  } finally {
    await context.close();
  }
}

test("weight and load times of the main pages (ADR-085)", async ({
  browser,
  playwright,
}) => {
  const device = "Pixel 7";
  const options = {
    ...playwright.devices[device],
    baseURL: "http://localhost:3200",
    locale: "fr-FR",
    timezoneId: "Africa/Lome",
    // The service worker would answer some requests itself, out of sight.
    serviceWorkers: "block" as const,
  };

  // A first visit of each page, not counted: the site builds the pages it
  // keeps (ADR-081), so the measured loads find them ready, as a visitor would.
  for (const page of PAGES) {
    const context = await browser.newContext(options);
    const tab = await context.newPage();
    await tab.goto(page.path, { waitUntil: "load", timeout: 120_000 });
    await context.close();
  }

  const measures: PageMeasure[] = [];
  for (const profile of NETWORK_PROFILES) {
    for (const page of PAGES) {
      for (let load = 0; load < LOADS_PER_PAGE; load += 1) {
        measures.push(await measure(browser, options, page, profile));
      }
    }
  }

  const date = new Date().toISOString().slice(0, 10);
  const conditions = {
    date,
    browser: `Chromium ${browser.version()}`,
    device,
    listings: PERF_LISTINGS,
  };
  const folder = join("evaluation", "results");
  mkdirSync(folder, { recursive: true });
  const base = join(folder, `performance-pages-${date}`);
  writeFileSync(
    `${base}.md`,
    pagesMarkdown(conditions, PAGES, NETWORK_PROFILES, measures),
  );
  // A byte-order mark, so that Excel reads the accents.
  writeFileSync(
    `${base}.csv`,
    String.fromCharCode(0xfeff) + pagesCsv(measures),
  );
  console.log(`Rapport : ${base}.md`);
});
