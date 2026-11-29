import { describe, expect, it } from "vitest";
import { firstLevel, groupCategories } from "./categories";
import type { Category } from "./listings";

const category = (id: string, parentId: string | null = null): Category => ({
  id,
  slug: id,
  name: id,
  applicableTo: "BUSINESS",
  parentId,
});

describe("categories in two levels", () => {
  it("puts each subcategory under its parent, in the API's order", () => {
    const groups = groupCategories([
      category("commerce"),
      category("restauration"),
      category("maquis", "restauration"),
      category("friperie", "commerce"),
      category("restaurant", "restauration"),
    ]);
    expect(
      groups.map((group) => [
        group.category.id,
        group.children.map((child) => child.id),
      ]),
    ).toEqual([
      ["commerce", ["friperie"]],
      ["restauration", ["maquis", "restaurant"]],
    ]);
  });

  it("leaves out a subcategory whose parent is not offered", () => {
    expect(groupCategories([category("maquis", "restauration")])).toEqual([]);
  });

  it("keeps the first level for the home page", () => {
    expect(
      firstLevel([
        category("restauration"),
        category("maquis", "restauration"),
      ]).map((c) => c.id),
    ).toEqual(["restauration"]);
  });
});
