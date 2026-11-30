import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BottomNav, currentSection } from "./bottom-nav";

const location = { pathname: "/", search: "" };
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));

afterEach(cleanup);

describe("bottom navigation", () => {
  it("knows the section of each page", () => {
    expect(currentSection("/", null)).toBe("home");
    expect(currentSection("/recherche", null)).toBe("explore");
    expect(currentSection("/recherche", "carte")).toBe("map");
    expect(currentSection("/fiches/atelier-afi", null)).toBe("explore");
    expect(currentSection("/pro/compte", null)).toBe("profile");
    expect(currentSection("/admin", null)).toBeNull();
  });

  it("shows four icons with their words, the current one marked", () => {
    location.pathname = "/recherche";
    location.search = "vue=carte";
    render(<BottomNav />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Accueil",
      "Explorer",
      "Carte",
      "Profil",
    ]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/",
      "/recherche",
      "/recherche?vue=carte",
      "/pro",
    ]);
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe(
      "Carte",
    );
    for (const link of links) expect(link.querySelector("svg")).not.toBeNull();
  });
});
