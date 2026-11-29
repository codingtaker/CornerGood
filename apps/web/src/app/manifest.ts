import type { MetadataRoute } from "next";
import {
  APP_DESCRIPTION,
  APP_NAME,
  BACKGROUND_COLOR,
  THEME_COLOR,
} from "@/lib/brand";

/*
 * Web app manifest (ADR-001, a PWA): lets a phone add CornerGood to its home
 * screen and open it full screen, like an installed app, without a store.
 * Next.js serves it at /manifest.webmanifest and links it from every page.
 * The icons are drawn by scripts/make-icons.mjs.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${APP_NAME} — Grand Lomé`,
    // Under the icon on the home screen: short enough not to be cut.
    short_name: APP_NAME,
    description: APP_DESCRIPTION,
    lang: "fr",
    dir: "ltr",
    // The public home page: the installed app opens on the search, signed in
    // or not; the professional space stays one tap away.
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    categories: ["business", "navigation", "shopping"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        // Full bleed: Android crops it to its own shape (circle, squircle).
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
