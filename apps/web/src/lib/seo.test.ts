import { describe, expect, it, vi } from "vitest";
import { PRIVATE_PATHS, robots, sitemap, siteUrl } from "./seo";

const BASE = "https://cornergoodtg.com";

function api(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
}

describe("siteUrl", () => {
  it("keeps the origin only, without a final slash", () => {
    expect(siteUrl("https://cornergoodtg.com/")).toBe(BASE);
    expect(siteUrl("https://cornergoodtg.com/anything")).toBe(BASE);
  });

  it("falls back to the development address", () => {
    expect(siteUrl(undefined)).toBe("http://localhost:3000");
    expect(siteUrl("")).toBe("http://localhost:3000");
  });

  it("refuses an address that is not http(s)", () => {
    expect(() => siteUrl("ftp://cornergoodtg.com")).toThrow("SITE_URL");
  });
});

describe("robots", () => {
  it("lets engines in, except the private pages, and names the sitemap", () => {
    expect(robots(BASE)).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
      sitemap: `${BASE}/sitemap.xml`,
    });
  });

  it("keeps accounts, back-office and the API out", () => {
    for (const path of ["/admin", "/pro", "/api/", "/connexion"]) {
      expect(PRIVATE_PATHS).toContain(path);
    }
    // The public pages must stay reachable.
    for (const path of [
      "/",
      "/recherche",
      "/fiches",
      "/inscription",
      "/installer",
      "/mentions-legales",
      "/confidentialite",
      "/conditions",
    ]) {
      expect(PRIVATE_PATHS).not.toContain(path);
    }
  });
});

describe("sitemap", () => {
  it("lists the public pages and every published listing", async () => {
    const fetchImpl = api({
      listings: [
        { slug: "atelier-afi", updatedAt: "2026-12-01T10:00:00.000Z" },
        { slug: "salon-ama", updatedAt: "2026-11-30T08:30:00.000Z" },
      ],
    });

    const entries = await sitemap(BASE, fetchImpl);

    expect(fetchImpl.mock.calls[0][0]).toMatch(/\/listings$/);
    expect(entries.map((e) => e.url)).toEqual([
      BASE,
      `${BASE}/recherche`,
      `${BASE}/cette-semaine`,
      `${BASE}/pharmacies-de-garde`,
      `${BASE}/inscription`,
      `${BASE}/installer`,
      `${BASE}/mentions-legales`,
      `${BASE}/confidentialite`,
      `${BASE}/conditions`,
      `${BASE}/fiches/atelier-afi`,
      `${BASE}/fiches/salon-ama`,
    ]);
    expect(entries[9].lastModified).toEqual(
      new Date("2026-12-01T10:00:00.000Z"),
    );
    expect(entries[0].priority).toBe(1);
  });

  it("never lists a private page", async () => {
    const entries = await sitemap(BASE, api({ listings: [] }));
    for (const { url } of entries) {
      const path = new URL(url).pathname;
      expect(PRIVATE_PATHS.some((p) => path.startsWith(p))).toBe(false);
    }
  });

  it("keeps the public pages when the API fails or cannot be reached", async () => {
    const down = await sitemap(BASE, api({ message: "boom" }, 503));
    expect(down.map((e) => e.url)).toEqual([
      BASE,
      `${BASE}/recherche`,
      `${BASE}/cette-semaine`,
      `${BASE}/pharmacies-de-garde`,
      `${BASE}/inscription`,
      `${BASE}/installer`,
      `${BASE}/mentions-legales`,
      `${BASE}/confidentialite`,
      `${BASE}/conditions`,
    ]);
    const unreachable = await sitemap(
      BASE,
      vi.fn<typeof fetch>(() => Promise.reject(new Error("offline"))),
    );
    expect(unreachable).toHaveLength(9);
  });
});
