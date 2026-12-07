import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { adminSection } from "./admin-nav";
import { Pagination, paginate } from "./admin-ui";

const items = Array.from({ length: 23 }, (_, i) => i + 1);

describe("paginate", () => {
  it("cuts pages of the given size", () => {
    const second = paginate(items, 2, 10);
    expect(second.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(second).toMatchObject({ page: 2, pages: 3, first: 11, last: 20 });
    expect(paginate(items, 3, 10)).toMatchObject({ first: 21, last: 23 });
  });

  it("keeps a page typed in the address within range", () => {
    expect(paginate(items, 99, 10).page).toBe(3);
    expect(paginate(items, -4, 10).page).toBe(1);
    expect(paginate(items, Number("abc"), 10).page).toBe(1);
  });

  it("has one empty page for an empty list", () => {
    expect(paginate([], 1, 10)).toMatchObject({
      items: [],
      page: 1,
      pages: 1,
      first: 0,
      total: 0,
    });
  });
});

describe("Pagination", () => {
  afterEach(cleanup);
  const hrefFor = (page: number) => `/liste?page=${page}`;

  it("says where one is, and links the pages around", () => {
    render(<Pagination {...paginate(items, 2, 10)} hrefFor={hrefFor} />);
    expect(screen.getByText("11–20 sur 23")).toBeTruthy();
    expect(screen.getByText("Page 2 sur 3")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: /Précédent/ }).getAttribute("href"),
    ).toBe("/liste?page=1");
    expect(
      screen.getByRole("link", { name: /Suivant/ }).getAttribute("href"),
    ).toBe("/liste?page=3");
  });

  it("offers no link beyond the first and the last page", () => {
    render(<Pagination {...paginate(items, 1, 30)} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("adminSection", () => {
  it.each([
    ["/admin", "/admin"],
    ["/admin/moderation", "/admin/moderation"],
    ["/admin/fiches", "/admin/fiches"],
    ["/admin/fiches/abc", "/admin/moderation"],
    ["/admin/signalements", "/admin/signalements"],
    ["/admin/signalements/xyz", "/admin/signalements"],
    ["/admin/equipe", "/admin/equipe"],
    ["/admin/comptes/abc", "/admin/comptes"],
    ["/admin/statistiques", "/admin/statistiques"],
    ["/admin/catalogue", "/admin/catalogue"],
  ])("puts %s under %s", (path, section) => {
    expect(adminSection(path)).toBe(section);
  });
});
