import type { NextConfig } from "next";
import { API_URL } from "./src/lib/api-url";
import { webSecurityHeaders } from "./src/lib/security-headers";

const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  // No "X-Powered-By: Next.js": it only helps someone looking for a known flaw.
  poweredByHeader: false,

  // A self-contained server for the Docker image (deploy/web.Dockerfile).
  output: "standalone",

  // The browser tests (e2e/, ADR-081) build into their own folder: they can
  // run while the development server uses .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",

  // The browser calls the API through the web app's own origin (/api/v1/...).
  // The session cookie is then first-party, sent with page requests too, so
  // the server can check it; and the API needs no cross-site cookie.
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${API_URL}/:path*` }];
  },

  async headers() {
    return [
      {
        // Every page; /api/v1 answers carry the API's own headers.
        source: "/((?!api/v1/).*)",
        headers: webSecurityHeaders(isDev),
      },
      {
        // The offline worker: checked on every visit, so a new version
        // reaches phones at once instead of after the HTTP cache expires.
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default nextConfig;
