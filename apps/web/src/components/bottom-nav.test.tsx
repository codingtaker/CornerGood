import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BottomNav, currentSection, showsBottomNav } from "./bottom-nav";

const location = { pathname: "/", search: "" };
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));

afterEach(cleanup);

// A Thursday: from Friday to Sunday « Accueil » carries a dot (ADR-106),
// which would change these screens with the day the tests run.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("bottom navigation", () => {
  it("knows the section of each page", () => {
    expect(currentSection("/", null)).toBe("home");
    expect(currentSection("/recherche", null)).toBe("explore");
    expect(currentSection("/recherche", "carte")).toBe("map");
    expect(currentSection("/fiches/atelier-afi", null)).toBe("explore");
    expect(currentSection("/pro/compte", null)).toBe("profile");
    for (const page of [
      "/connexion",
      "/inscription",
      "/mot-de-passe-oublie",
      "/compte-supprime",
    ]) {
      expect(currentSection(page, null)).toBe("profile");
    }
    expect(currentSection("/admin", null)).toBeNull();
  });

  it("is on the sign-in and account pages, so nobody is stuck there", () => {
    location.pathname = "/connexion";
    location.search = "";
    render(<BottomNav />);
    expect(screen.getByRole("navigation")).toBeTruthy();
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe(
      "Profil",
    );
  });

  it("stays out of the back-office", () => {
    expect(showsBottomNav("/admin")).toBe(false);
    expect(showsBottomNav("/admin/moderation")).toBe(false);
    expect(showsBottomNav("/inscription")).toBe(true);
    location.pathname = "/admin/signalements";
    location.search = "";
    const { container } = render(<BottomNav />);
    expect(container.innerHTML).toBe("");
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

  it("puts a dot on « Accueil » from Friday to Sunday (ADR-106)", () => {
    location.pathname = "/recherche";
    location.search = "";
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-17T12:00:00Z")); // Thursday
      render(<BottomNav />);
      expect(screen.queryByTestId("semaine")).toBeNull();
      cleanup();
      vi.setSystemTime(new Date("2026-12-18T12:00:00Z")); // Friday
      render(<BottomNav />);
      expect(screen.getByTestId("semaine")).toBeTruthy();
      expect(screen.getByText(/la page de la semaine est sortie/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});
