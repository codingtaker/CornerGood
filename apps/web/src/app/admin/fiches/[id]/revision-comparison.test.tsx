import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { OwnListing } from "@/lib/listings";
import { comparisonRows, RevisionComparison } from "./revision-comparison";

const listing = {
  name: "Atelier Afi",
  category: {
    id: "c",
    name: "Réparation",
    slug: "reparation",
    parentSlug: null,
  },
  description: "Téléphones.",
  phone: "+22890000001",
  whatsapp: null,
  email: null,
  openingHours: null,
  services: [],
  location: {
    type: "FIXED",
    visibility: "PUBLIC",
    commune: { id: "g1", name: "Golfe 1" },
    point: { lat: 6.1319, lng: 1.2228 },
    accuracyM: null,
    capturedAt: null,
    source: "MANUAL_PIN",
    addressHint: null,
    servedCommunes: [],
  },
} as unknown as OwnListing;

describe("RevisionComparison", () => {
  afterEach(cleanup);

  it("lists only what changes, current then proposed", () => {
    const rows = comparisonRows(listing, {
      details: {
        category: listing.category,
        name: "Atelier Afi et fils",
        description: "Téléphones.",
        phone: "+22890000001",
        whatsapp: null,
        email: null,
        links: null,
        openingHours: null,
      },
      location: {
        ...listing.location!,
        commune: { id: "g2", name: "Golfe 2" },
      },
    });
    expect(rows.map((row) => [row.label, row.before, row.after])).toEqual([
      ["Nom", "Atelier Afi", "Atelier Afi et fils"],
      ["Commune", "Golfe 1", "Golfe 2"],
    ]);
  });

  it("shows a new link whole, for the moderator to check", () => {
    const rows = comparisonRows(listing, {
      details: {
        category: listing.category,
        name: listing.name,
        description: listing.description,
        phone: listing.phone,
        whatsapp: listing.whatsapp,
        email: listing.email,
        links: { facebook: "https://www.facebook.com/atelier.afi" },
        openingHours: listing.openingHours,
      },
    });
    expect(rows.map((row) => [row.label, row.before, row.after])).toEqual([
      ["Facebook", "—", "https://www.facebook.com/atelier.afi"],
    ]);
  });

  it("says so when nothing differs", () => {
    render(
      <RevisionComparison listing={listing} proposed={{ services: [] }} />,
    );
    expect(screen.getByText(/identiques/)).toBeTruthy();
  });
});
