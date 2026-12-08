import { defineConfig, devices } from "@playwright/test";
import { PERF_LISTINGS } from "./src/lib/page-measures";

/*
 * Page measurements of the dissertation (section 4.3.4, ADR-085): weight and
 * load times of the main pages on a simulated slow mobile network. Like the
 * browser tests, Playwright starts its own API (port 3201, on
 * cornergood_test, emptied and seeded, with fictitious listings) and its own
 * site, here the production build (port 3200, built into .next-perf): the
 * development servers on 3000 and 3001 and the development database are
 * never touched. Not at the same time as the database tests, the browser
 * tests or eval:performance, which use cornergood_test too.
 *
 *   npm run eval:pages -w @cornergood/web
 *
 * The report goes to evaluation/results/ (not in the repository).
 */
const API = "http://localhost:3201/api/v1";
const WEB = "http://localhost:3200";

export default defineConfig({
  testDir: "./e2e/performance",
  testMatch: "**/*.perf.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // 4 pages × 2 networks × 3 cold loads, some of them on 400 kbit/s.
  timeout: 60 * 60_000,
  reporter: [["list"]],
  use: {
    ...devices["Pixel 7"],
    baseURL: WEB,
    locale: "fr-FR",
    timezoneId: "Africa/Lome",
  },
  webServer: [
    {
      command: "npx ts-node --transpile-only test/browser/run-api.ts",
      cwd: "../api",
      url: `${API}/categories`,
      timeout: 180_000,
      reuseExistingServer: false,
      env: { E2E_SYNTHETIC_LISTINGS: String(PERF_LISTINGS) },
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      // The production build: what a visitor downloads, minified and split.
      command: "npx next build && npx next start --port 3200",
      url: WEB,
      timeout: 600_000,
      reuseExistingServer: false,
      env: { API_URL: API, NEXT_DIST_DIR: ".next-perf" },
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
