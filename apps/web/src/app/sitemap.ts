import type { MetadataRoute } from "next";
import { sitemap } from "@/lib/seo";

// Built on request, from the server's SITE_URL and the API: not at build
// time, when neither exists yet.
export const dynamic = "force-dynamic";

export default function Sitemap(): Promise<MetadataRoute.Sitemap> {
  return sitemap();
}
