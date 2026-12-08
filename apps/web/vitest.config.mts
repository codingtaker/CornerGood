import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

// Unit tests of the web app (Next.js guide "How to set up Vitest").
// Components run in jsdom; proxy.ts and lib/ are plain functions.
export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  // "server-only" (lib/discover.ts, lib/reference-data.ts) comes with Next.js.
  resolve: {
    alias: {
      "server-only": new URL("./vitest.server-only.ts", import.meta.url)
        .pathname,
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // The longest tests walk a whole screen (about 1 s, the first of a file
    // also loading its components). With the dev server compiling at the
    // same time they took 7 s and went past the default 5 s. 15 s leaves
    // room for a busy machine and still stops a test that hangs.
    testTimeout: 15_000,
  },
});
