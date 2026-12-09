import { assetLinks } from "@/lib/android";

// Read on request: ANDROID_CERT_SHA256 is the server's, not the build's.
export const dynamic = "force-dynamic";

/** Names the Android app this site trusts (Digital Asset Links, ADR-092). */
export function GET(): Response {
  return Response.json(assetLinks(), {
    // Short, so that a new fingerprint is seen soon.
    headers: { "Cache-Control": "public, max-age=300" },
  });
}
