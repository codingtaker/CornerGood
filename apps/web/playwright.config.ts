import { rmSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { TEAM_PATH } from "./e2e/team-path";

/*
 * Browser tests (ADR-081): a few journeys through the real site, the real API
 * and a real database. Playwright starts its own API (port 3201, on
 * cornergood_test, emptied and seeded at each run) and its own site (port
 * 3200, built into .next-e2e): the development servers on 3000 and 3001 and
 * the development database are never touched. Not at the same time as the
 * database tests (npm run test:db), which use cornergood_test too.
 *
 *   npm run test:browser -w @cornergood/web
 */
// Public pages are kept 60 s (ADR-081): a copy left by the last run must not
// show an earlier state of the database. Once, before the servers start (the
// workers read this file too, while the site runs).
if (!process.env.TEST_WORKER_INDEX) {
  rmSync(".next-e2e/cache", { recursive: true, force: true });
}

const API = "http://localhost:3201/api/v1";
const WEB = "http://localhost:3200";

export default defineConfig({
  testDir: "./e2e",
  // One database for every journey: one at a time, in file order.
  workers: 1,
  fullyParallel: false,
  // One retry: the site's proxy to the API may once lose a reused connection
  // (ECONNRESET). A test passed on its retry is reported "flaky", not hidden.
  retries: 1,
  // Generous: the development server compiles each page the first time it is
  // opened, slower still on a busy machine.
  timeout: 150_000,
  // A first compilation alone was measured at 20 to 22 s (2026-12-09).
  expect: { timeout: 45_000 },
  reporter: [["list"]],
  use: {
    baseURL: WEB,
    locale: "fr-FR",
    timezoneId: "Africa/Lome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // A phone first: most visitors of Grand Lomé are on one.
    { name: "telephone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "npx ts-node --transpile-only test/browser/run-api.ts",
      cwd: "../api",
      url: `${API}/categories`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      command: "npx next dev --webpack --port 3200",
      url: WEB,
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        API_URL: API,
        NEXT_DIST_DIR: ".next-e2e",
        TEAM_SIGN_IN_PATH: TEAM_PATH,
      },
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
