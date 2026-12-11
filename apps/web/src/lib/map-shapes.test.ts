import { describe, expect, it } from "vitest";
import { metresApart, readCoordinates } from "./map-shapes";

describe("metresApart", () => {
  it("agrees with the distance on the globe over the city", () => {
    const a = { lat: 6.13, lng: 1.22 };
    const b = { lat: 6.21, lng: 1.13 };
    // Haversine, earth of 6 371 km: the 13 km from the beach to Agoè.
    const rad = Math.PI / 180;
    const h =
      Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
      Math.cos(a.lat * rad) *
        Math.cos(b.lat * rad) *
        Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
    const globe = 2 * 6_371_000 * Math.asin(Math.sqrt(h));
    expect(Math.abs(metresApart(a, b) - globe) / globe).toBeLessThan(0.01);
    expect(metresApart(a, a)).toBe(0);
  });
});

describe("readCoordinates", () => {
  it("reads what people paste", () => {
    for (const text of [
      "6.157323, 1.233431",
      "6.157323/1.233431",
      " 6.157323 / 1.233431 ",
      "(6.157323, 1.233431)",
      "6,157323 1,233431",
      "6,157323, 1,233431",
    ]) {
      expect(readCoordinates(text), text).toEqual({
        lat: 6.157323,
        lng: 1.233431,
      });
    }
  });

  it("refuses the rest", () => {
    for (const text of ["", "6.157323", "Nukafu", "6, 1", "96.1, 1.2"]) {
      expect(readCoordinates(text), text).toBeNull();
    }
  });
});
