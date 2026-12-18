import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { uiFor } from "@/lib/ui-text";
import ProPage from "./page";

const listing = (id: string, name: string, status: string) => ({
  id,
  name,
  slug: `${id}-slug`,
  status,
  category: {
    id: "c",
    name: "Réparation",
    slug: "reparation",
    parentSlug: null,
  },
  avatar: null,
  coverPhotoId: null,
  iconImage: null,
  assisted: false,
});

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/lang", () => ({ getUi: async () => uiFor("fr") }));
vi.mock("@/components/notification-bell", () => ({
  NotificationBell: () => null,
}));
vi.mock("@/lib/session", () => ({
  ADMIN_ROLES: ["MODERATOR", "ADMIN"],
  getCurrentUser: async () => ({
    fullName: "Ama Mensah",
    role: "PROFESSIONAL",
  }),
  apiFetch: async () =>
    new Response(
      JSON.stringify({
        listings: [
          listing("a", "Atelier Afi", "PUBLISHED"),
          listing("b", "Chez Kodjo", "PENDING"),
        ],
      }),
    ),
}));

describe("the pro space (ADR-113)", () => {
  it("greets, counts, guides each listing and ends with the account menu", async () => {
    render(await ProPage({ searchParams: Promise.resolve({}) }));

    expect(screen.getByText("Bonjour Ama Mensah")).toBeTruthy();
    // 2 listings, 1 online, 1 being checked.
    const counters = Array.from(document.querySelectorAll("dl > div")).map(
      (counter) => counter.textContent,
    );
    // Read as « fiches : 2 », shown with the number on top.
    expect(counters).toEqual(["fiches2", "en ligne1", "en vérification1"]);

    // Online: three shortcuts, the public one at its address.
    const online = screen.getByText("Atelier Afi").closest("li")!;
    expect(
      within(online).getByRole("link", { name: "Voir" }).getAttribute("href"),
    ).toBe("/fiches/a-slug");
    expect(
      within(online)
        .getByRole("link", { name: "Affiche" })
        .getAttribute("href"),
    ).toBe("/pro/fiches/a/affiche");
    // Being checked: what happens next, no shortcuts.
    const checking = screen.getByText("Chez Kodjo").closest("li")!;
    expect(checking.textContent).toContain("L'équipe vérifie votre fiche");
    expect(within(checking).queryByRole("link", { name: "Voir" })).toBeNull();

    // Create after the list; sign out in the menu, not in the header.
    const create = screen.getByRole("link", { name: "Créer une fiche" });
    expect(
      online.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const menu = screen.getByRole("navigation", { name: "Mon compte" });
    expect(
      within(menu).getByRole("button", { name: "Se déconnecter" }),
    ).toBeTruthy();
    expect(
      within(document.querySelector("header")!).queryByRole("button", {
        name: "Se déconnecter",
      }),
    ).toBeNull();
  });
});
