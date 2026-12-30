import { describe, expect, it } from "vitest";
import {
  listPharmacies,
  pharmacySearchLink,
  rosterEnded,
  type OnDutyPharmacy,
} from "./pharmacies";

const pharmacy = (
  name: string,
  address: string,
  position: OnDutyPharmacy["position"],
): OnDutyPharmacy => ({
  name,
  address,
  city: "LOME",
  phones: [],
  position,
  photoUrl: null,
});

const far = pharmacy("PHARMACIE DENIS", "Agoè Kové", { lat: 6.25, lng: 1.15 });
const nowhere = pharmacy("PHARMACIE HEDZRANAWOE", "Hédzranawoé", null);
const near = pharmacy("PHARMACIE HORIZON", "Nyekonakpoè", {
  lat: 6.129,
  lng: 1.211,
});

describe("listPharmacies", () => {
  it("keeps the order of the source without a position", () => {
    const listed = listPharmacies([far, nowhere, near], "", null);
    expect(listed.map((p) => p.name)).toEqual([
      far.name,
      nowhere.name,
      near.name,
    ]);
    expect(listed.every((p) => p.metres === null)).toBe(true);
  });

  it("puts the nearest first, and those without a point last", () => {
    const here = { lat: 6.13, lng: 1.21 };
    const listed = listPharmacies([far, nowhere, near], "", here);
    expect(listed.map((p) => p.name)).toEqual([
      near.name,
      far.name,
      nowhere.name,
    ]);
    expect(listed[0].metres).toBeLessThan(200);
  });

  it("finds a neighbourhood without its accents", () => {
    expect(
      listPharmacies([far, nowhere, near], "agoe kove", null),
    ).toHaveLength(1);
    expect(listPharmacies([far, near], "kara", null)).toHaveLength(0);
  });
});

it("ends the day after the last one, in Lomé", () => {
  expect(rosterEnded("2026-12-27", new Date("2026-12-27T23:59:00Z"))).toBe(
    false,
  );
  expect(rosterEnded("2026-12-27", new Date("2026-12-28T00:00:00Z"))).toBe(
    true,
  );
});

it("searches a pharmacy without a point by its name and address", () => {
  const link = new URL(pharmacySearchLink(nowhere));
  expect(link.searchParams.get("query")).toBe(
    "PHARMACIE HEDZRANAWOE, Hédzranawoé, Lomé",
  );
});
