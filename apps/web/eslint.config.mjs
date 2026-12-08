import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    // Builds of the browser tests (ADR-081) and of the page measurements (ADR-085).
    ".next-e2e/**",
    ".next-perf/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);
