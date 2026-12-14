import { describe, expect, it } from "vitest";
import type { PublicListing } from "./listings";
import {
  coverUrl,
  jsonForScript,
  listingJsonLd,
  listingUrl,
} from "./listing-seo";

const SITE = "https://cornergoodtg.com";

const shop: PublicListing = {
  slug: "atelier-kodjo",
  name: "Atelier Kodjo",
  entityType: "BUSINESS",
  category: { slug: "reparation", name: "Réparation" },
  description: "Réparation de téléphones.",
  phone: "+22890000001",
  whatsapp: null,
  email: null,
  links: { website: "https://kodjo.tg" },
  openingHours: {
    mon: [
      ["08:00", "12:00"],
      ["14:00", "18:00"],
    ],
    sun: [],
  },
  services: [],
  verificationStatus: "VERIFIED",
  avatar: null,
  publishedAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  location: {
    type: "FIXED",
    commune: { slug: "golfe-1", name: "Golfe 1" },
    position: { lat: 6.13, lng: 1.22 },
    approximate: false,
    addressHint: "Face à la pharmacie",
    servedCommunes: [],
  },
  photos: [
    { id: "p1", isCover: false },
    { id: "p2", isCover: true },
  ],
  iconImageId: null,
};

describe("what Google reads of a listing (ADR-105)", () => {
  it("gives one address without parameter, and the cover photo", () => {
    expect(listingUrl(SITE, "atelier-kodjo")).toBe(
      "https://cornergoodtg.com/fiches/atelier-kodjo",
    );
    expect(coverUrl(SITE, shop)).toBe(
      "https://cornergoodtg.com/api/v1/listings/atelier-kodjo/photos/p2",
    );
    expect(coverUrl(SITE, { ...shop, photos: [] })).toBeNull();
  });

  it("describes a shop as a local business, with its point and hours", () => {
    expect(listingJsonLd(SITE, shop)).toEqual({
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      name: "Atelier Kodjo",
      url: "https://cornergoodtg.com/fiches/atelier-kodjo",
      description: "Réparation de téléphones.",
      telephone: "+22890000001",
      image: "https://cornergoodtg.com/api/v1/listings/atelier-kodjo/photos/p2",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Face à la pharmacie",
        addressLocality: "Golfe 1",
        addressRegion: "Grand Lomé",
        addressCountry: "TG",
      },
      geo: { "@type": "GeoCoordinates", latitude: 6.13, longitude: 1.22 },
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: "https://schema.org/Monday",
          opens: "08:00",
          closes: "12:00",
        },
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: "https://schema.org/Monday",
          opens: "14:00",
          closes: "18:00",
        },
      ],
      sameAs: ["https://kodjo.tg"],
    });
  });

  it("never gives the point nor the street of an activity at home", () => {
    const home = listingJsonLd(SITE, {
      ...shop,
      location: {
        ...shop.location!,
        type: "HOME_BASED",
        approximate: true,
        position: { lat: 6.14, lng: 1.23 },
        servedCommunes: [{ slug: "golfe-2", name: "Golfe 2" }],
      },
    });
    expect(home).not.toHaveProperty("geo");
    expect(home.address).not.toHaveProperty("streetAddress");
    expect(home.areaServed).toEqual([{ "@type": "City", name: "Golfe 2" }]);
  });

  it("cannot close its script early", () => {
    expect(jsonForScript({ name: "</script><b>" })).toBe(
      '{"name":"\\u003c/script>\\u003cb>"}',
    );
  });
});
