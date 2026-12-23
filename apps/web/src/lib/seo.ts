/*
 * What search engines read: robots.txt (where they may go) and sitemap.xml
 * (the pages worth indexing: the public pages and every published listing).
 */
import type { MetadataRoute } from "next";
import { API_URL } from "./api-url";

/**
 * The site's public address, without a final "/". SITE_URL is set on the
 * server (deploy/compose.yml); without it, the local development address.
 */
export function siteUrl(value: string | undefined = process.env.SITE_URL) {
  const url = new URL(value || "http://localhost:3000");
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("SITE_URL must be an http(s) address");
  }
  return url.origin;
}

/** Public pages everyone may land on, besides the listings. */
const PUBLIC_PAGES: {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
}[] = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/recherche", priority: 0.8, changeFrequency: "daily" },
  { path: "/cette-semaine", priority: 0.7, changeFrequency: "weekly" },
  { path: "/pharmacies-de-garde", priority: 0.8, changeFrequency: "weekly" },
  { path: "/inscription", priority: 0.5, changeFrequency: "monthly" },
  { path: "/installer", priority: 0.5, changeFrequency: "yearly" },
  { path: "/mentions-legales", priority: 0.2, changeFrequency: "yearly" },
  { path: "/confidentialite", priority: 0.2, changeFrequency: "yearly" },
  { path: "/conditions", priority: 0.2, changeFrequency: "yearly" },
];

/**
 * Account, back-office and technical pages: nothing to index, and the API
 * is not a page.
 */
export const PRIVATE_PATHS = [
  "/admin",
  "/pro",
  "/api/",
  "/connexion",
  "/accepter-les-conditions",
  "/mot-de-passe-oublie",
  "/compte-supprime",
  "/hors-ligne",
];

export function robots(base: string = siteUrl()): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: `${base}/sitemap.xml`,
  };
}

/**
 * The sitemap. When the API cannot answer, the public pages are still
 * listed: a sitemap without listings beats an error for the search engine.
 */
export async function sitemap(
  base: string = siteUrl(),
  fetchImpl: typeof fetch = fetch,
): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = PUBLIC_PAGES.map((page) => ({
    url: `${base}${page.path === "/" ? "" : page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  let listings: { slug: string; updatedAt: string }[] = [];
  try {
    const response = await fetchImpl(`${API_URL}/listings`, {
      next: { revalidate: 3600 },
    } as RequestInit);
    if (response.ok) {
      listings = ((await response.json()) as { listings: typeof listings })
        .listings;
    }
  } catch {
    // The API is down: the public pages only.
  }

  return [
    ...pages,
    ...listings.map((listing) => ({
      url: `${base}/fiches/${encodeURIComponent(listing.slug)}`,
      lastModified: new Date(listing.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
