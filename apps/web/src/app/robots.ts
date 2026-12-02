import type { MetadataRoute } from "next";
import { robots } from "@/lib/seo";

// Read on request: SITE_URL is the server's, not the build's.
export const dynamic = "force-dynamic";

export default function Robots(): MetadataRoute.Robots {
  return robots();
}
