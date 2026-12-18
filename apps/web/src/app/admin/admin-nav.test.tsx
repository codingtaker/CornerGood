import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminFrame, SIDE_MENU_KEY } from "./admin-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/signalements/xyz",
}));

const frame = (role = "ADMIN") =>
  render(
    <AdminFrame role={role} brand={null} person={null}>
      <p>La page</p>
    </AdminFrame>,
  );
const names = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole("link")
    .map((link) => link.textContent);
const side = () => screen.getByRole("navigation", { name: "Autres sections" });

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("the back-office menus", () => {
  it("keeps three links at the top and the rest on the side", () => {
    frame();
    expect(
      names(screen.getByRole("navigation", { name: "Back-office" })),
    ).toEqual(["Tableau de bord", "Fiches à examiner", "Mon compte"]);
    expect(names(side())).toEqual([
      "Toutes les fiches",
      "Signalements",
      "Évaluation H4",
      "Statistiques",
      "Cette semaine",
      "Notifications",
      "Catalogue",
      "Affiche",
      "Comptes",
      "Équipe",
    ]);
    expect(
      screen
        .getByRole("link", { name: "Signalements" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("hides the administrator's sections from a moderator", () => {
    frame("MODERATOR");
    expect(names(side())).not.toContain("Comptes");
    expect(names(side())).not.toContain("Cette semaine");
    expect(names(side())).not.toContain("Notifications");
    expect(names(side())).not.toContain("Équipe");
  });

  it("is reduced to icons that keep their names, and stays so", () => {
    frame();
    fireEvent.click(screen.getByRole("button", { name: "Réduire le menu" }));
    expect(window.localStorage.getItem(SIDE_MENU_KEY)).toBe("reduced");
    cleanup();

    frame();
    const link = screen.getByRole("link", { name: "Catalogue" });
    expect(link.getAttribute("title")).toBe("Catalogue");
    const button = screen.getByRole("button", { name: "Agrandir le menu" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(
      screen.getByRole("link", { name: "Catalogue" }).getAttribute("title"),
    ).toBeNull();
  });

  it("opens over the page on a phone, until a choice or Escape", () => {
    frame();
    const open = () =>
      fireEvent.click(screen.getByRole("button", { name: "Ouvrir le menu" }));
    open();
    const panel = screen.getByRole("dialog", { name: "Autres sections" });
    const link = within(panel).getByRole("link", { name: "Catalogue" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole("dialog")).toBeNull();
    open();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
