import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { positionMessage } from "./geolocation";
import { savedAtLabel } from "./offline";
import { mapStatus } from "./results-map";
import { categoryName, en, fr, isLang, uiFor } from "./ui-text";

/** Every path of an object, functions and arrays included. */
function shape(value: unknown, path = ""): string[] {
  if (typeof value === "function") return [`${path}()`];
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => shape(item, `${path}[${i}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) =>
      shape(item, path ? `${path}.${key}` : key),
    );
  }
  return [path];
}

describe("dictionaries", () => {
  it("say the same things in French and English", () => {
    const frPaths = shape(fr).filter((p) => !p.startsWith("categories."));
    const enPaths = shape(en).filter((p) => !p.startsWith("categories."));
    expect(enPaths.sort()).toEqual(frPaths.sort());
  });

  it("leave no English sentence empty", () => {
    for (const path of shape(en)) {
      const value = path
        .replace(/\(\)$/, "")
        .split(/\.|\[|\]/)
        .filter(Boolean)
        .reduce<unknown>(
          (obj, key) => (obj as Record<string, unknown>)[key],
          en,
        );
      if (typeof value === "string") expect(value.trim(), path).not.toBe("");
    }
  });

  it("name every first-level category in English", () => {
    const file = readFileSync(
      join(__dirname, "../../../api/src/database/seed-data/categories.ts"),
      "utf8",
    );
    const slugs = [...file.matchAll(/slug: '([a-z0-9-]+)'/g)].map((m) => m[1]);
    for (const slug of slugs) expect(en.categories[slug], slug).toBeTruthy();
  });

  it("keep the API's name for a subcategory, and in French", () => {
    expect(categoryName(en, { slug: "reparation", name: "Réparation" })).toBe(
      "Repairs",
    );
    expect(categoryName(en, { slug: "maquis", name: "Maquis" })).toBe("Maquis");
    expect(categoryName(fr, { slug: "reparation", name: "Réparation" })).toBe(
      "Réparation",
    );
  });

  it("write times, distances and counts the way each language does", () => {
    expect(fr.time("14:30")).toBe("14 h 30");
    expect(en.time("14:30")).toBe("14:30");
    expect(fr.distance(1234)).toBe("1,2 km");
    expect(en.distance(1234)).toBe("1.2 km");
    expect(en.results.count(1)).toBe("1 result");
    expect(en.results.count(0)).toBe("0 results");
    expect(fr.results.count(2)).toBe("2 résultats");
  });

  it("knows its languages", () => {
    expect(isLang("en")).toBe(true);
    expect(isLang("ee")).toBe(false);
    expect(uiFor("en")).toBe(en);
  });
});

describe("messages built from the dictionary", () => {
  it("say why the position failed, in the language", () => {
    expect(positionMessage({ code: 1 }, en.geo)).toBe(en.geo.refused);
    expect(positionMessage({ code: 3 }, en.geo)).toBe(en.geo.timeout);
    expect(positionMessage({ code: 0 }, fr.geo)).toBe(fr.geo.unsupported);
    expect(positionMessage(new Error("?"), fr.geo)).toBe(fr.geo.unavailable);
  });

  it("date an offline copy in the language", () => {
    expect(savedAtLabel("2026-11-28T14:05:00Z", en.offline.when)).toBe(
      "on 28/11 at 14:05",
    );
    expect(savedAtLabel("2026-11-28T14:05:00Z")).toBe("le 28/11 à 14:05");
  });

  it("tell what the map shows, in the language", () => {
    const page = (count: number, total: number) => ({
      data: Array.from({ length: count }) as never[],
      meta: { page: 1, limit: 50, total },
    });
    expect(mapStatus(page(3, 3), en)).toBe("3 results in this area.");
    expect(mapStatus(page(0, 0), en)).toBe(en.map.none);
    expect(mapStatus(page(50, 80), en)).toBe(en.map.partial(50, 80));
  });
});
