import { describe, expect, it } from "vitest";
import {
  countLabel,
  formatDistance,
  hasCriterion,
  readCriteria,
  roundCoordinate,
  searchHref,
} from "./search";

describe("search criteria", () => {
  it("reads the address bar and ignores the rest", () => {
    const params = new URLSearchParams(
      "q=+couture+&category=artisanat&entityType=PERSON&lat=6.13&lng=&page=2&publicationStatus=DRAFT",
    );
    expect(readCriteria(params)).toEqual({
      q: "couture",
      category: "artisanat",
      page: 2,
    });
  });

  it("keeps a position only with both coordinates", () => {
    expect(readCriteria(new URLSearchParams("lat=6.131&lng=1.222"))).toEqual({
      lat: 6.131,
      lng: 1.222,
    });
  });

  it("rounds the position to about 110 m in the address", () => {
    expect(roundCoordinate(6.131234)).toBe(6.131);
    expect(searchHref({ q: "plombier", lat: 6.131234, lng: 1.222876 })).toBe(
      "/recherche?q=plombier&lat=6.131&lng=1.223",
    );
  });

  it("leaves out the first page and empty values", () => {
    expect(searchHref({ category: "reparation", page: 1 })).toBe(
      "/recherche?category=reparation",
    );
    expect(searchHref({})).toBe("/recherche");
  });

  it("keeps the service after the activity", () => {
    expect(
      readCriteria(
        new URLSearchParams("service=reparation-moto&category=reparation"),
      ),
    ).toEqual({ category: "reparation", service: "reparation-moto" });
    expect(
      searchHref({ service: "reparation-moto", category: "reparation" }),
    ).toBe("/recherche?category=reparation&service=reparation-moto");
    expect(hasCriterion({ service: "reparation-moto" })).toBe(true);
  });

  it("keeps the map view in the address, last", () => {
    expect(readCriteria(new URLSearchParams("vue=carte&q=garage"))).toEqual({
      q: "garage",
      view: "map",
    });
    expect(readCriteria(new URLSearchParams("vue=autre"))).toEqual({});
    expect(searchHref({ view: "map", category: "sante" })).toBe(
      "/recherche?category=sante&vue=carte",
    );
  });

  it("knows when the API will refuse a search", () => {
    expect(hasCriterion({})).toBe(false);
    expect(hasCriterion({ q: "a" })).toBe(false);
    expect(hasCriterion({ q: "ab" })).toBe(true);
    expect(hasCriterion({ lat: 6.1, lng: 1.2 })).toBe(true);
  });
});

describe("labels", () => {
  it("writes distances the French way", () => {
    expect(formatDistance(3)).toBe("10 m");
    expect(formatDistance(644)).toBe("640 m");
    expect(formatDistance(1234)).toBe("1,2 km");
    expect(formatDistance(12345)).toBe("12 km");
  });

  it("counts results", () => {
    expect(countLabel(0)).toBe("0 résultat");
    expect(countLabel(1)).toBe("1 résultat");
    expect(countLabel(37)).toBe("37 résultats");
  });
});

describe("filters in the address", () => {
  it("reads open=now, and sort=distance only with a position", () => {
    expect(readCriteria(new URLSearchParams("q=pain&open=now"))).toEqual({
      q: "pain",
      open: true,
    });
    expect(readCriteria(new URLSearchParams("q=pain&sort=distance"))).toEqual({
      q: "pain",
    });
    expect(
      readCriteria(new URLSearchParams("lat=6.13&lng=1.22&sort=distance")).sort,
    ).toBe("distance");
    expect(
      readCriteria(new URLSearchParams("q=pain&open=yes")).open,
    ).toBeUndefined();
  });

  it("writes them after the place, the distance sort only with a position", () => {
    expect(
      searchHref({
        q: "pain",
        open: true,
        lat: 6.1311,
        lng: 1.2234,
        sort: "distance",
      }),
    ).toBe("/recherche?q=pain&lat=6.131&lng=1.223&open=now&sort=distance");
    expect(searchHref({ q: "pain", sort: "distance" })).toBe(
      "/recherche?q=pain",
    );
  });

  it("does not take a filter alone as a search", () => {
    expect(hasCriterion({ open: true })).toBe(false);
  });
});
