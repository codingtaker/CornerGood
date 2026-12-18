import { describe, expect, it } from "vitest";
import {
  changedParts,
  proCounts,
  statusHint,
  withProposed,
  type OwnListing,
} from "./listings";

const listing = {
  name: "Atelier Afi",
  phone: "+22890000001",
  services: [{ id: "s1", name: "Mécanique", details: null }],
  location: null,
  revision: null,
} as unknown as OwnListing;

describe("withProposed", () => {
  it("shows a waiting change in place of the current values", () => {
    const shown = withProposed({
      ...listing,
      revision: {
        id: "r",
        status: "PENDING",
        createdAt: "",
        decidedAt: null,
        rejectionReason: null,
        proposed: { services: [] },
      },
    });
    expect(shown.services).toEqual([]);
    expect(shown.name).toBe("Atelier Afi");
  });

  it("leaves the listing as it is once the change is decided", () => {
    const decided = {
      ...listing,
      revision: {
        id: "r",
        status: "REJECTED" as const,
        createdAt: "",
        decidedAt: "",
        rejectionReason: "Non.",
        proposed: { services: [] },
      },
    };
    expect(withProposed(decided).services).toHaveLength(1);
  });
});

describe("changedParts", () => {
  it("names the parts in words", () => {
    expect(changedParts({ services: [], location: undefined })).toEqual([
      "les services",
    ]);
  });
});

describe("the pro space's header and hints (ADR-113)", () => {
  it("counts all listings, those online and those being checked", () => {
    const statuses = ["PUBLISHED", "PENDING", "PUBLISHED", "REJECTED", "DRAFT"];
    expect(proCounts(statuses.map((status) => ({ status })))).toEqual({
      total: 5,
      online: 2,
      checking: 1,
    });
    expect(proCounts([])).toEqual({ total: 0, online: 0, checking: 0 });
  });

  it("says what to do next, and nothing for a listing online", () => {
    expect(statusHint("PENDING", "fr")).toContain("L'équipe vérifie");
    expect(statusHint("REJECTED", "fr")).toMatch(/^À corriger/);
    expect(statusHint("SUSPENDED", "en")).toContain("contact the team");
    expect(statusHint("DRAFT", "fr")).toContain("envoyez-la");
    expect(statusHint("PUBLISHED", "fr")).toBeNull();
  });
});
