import { describe, expect, it } from "vitest";
import { en, fr } from "@/lib/ui-text";
import { osmCard } from "./osm-card";

const place = {
  name: "Chez <b>Ama</b>",
  lat: 6.17,
  lng: 1.23,
  kind: "Coiffure",
  publicPlace: false,
};

describe("the card of an OpenStreetMap place", () => {
  it("says it is not checked, gives the way and invites its owner", () => {
    const box = osmCard(place, fr);
    // The name comes from anyone: never read as HTML.
    expect(box.querySelector("b")).toBeNull();
    expect(box.querySelector("strong")?.textContent).toBe("Chez <b>Ama</b>");
    expect(box.textContent).toContain("non vérifié par CornerGood");
    const [way, claim] = box.querySelectorAll("a");
    expect(way.textContent).toBe("Itinéraire");
    expect(way.href).toContain("destination=6.17,1.23");
    expect(way.rel).toContain("noopener");
    expect(claim.getAttribute("href")).toBe("/inscription");
  });

  it("does not ask who owns a school or a police station", () => {
    const box = osmCard({ ...place, publicPlace: true }, en);
    expect(box.querySelectorAll("a")).toHaveLength(1);
  });
});
