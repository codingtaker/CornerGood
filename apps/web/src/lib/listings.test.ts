import { describe, expect, it } from "vitest";
import { changedParts, withProposed, type OwnListing } from "./listings";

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
