import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/lib/ui-text";
import AccountPage from "./page";

const user = { fullName: "Ama Mensah", role: "PROFESSIONAL" };

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/lang", () => ({ getT: async () => translator("fr") }));
vi.mock("@/lib/session", () => ({
  ADMIN_ROLES: ["MODERATOR", "ADMIN"],
  getCurrentUser: async () => user,
  apiFetch: async () =>
    new Response(JSON.stringify({ email: "ama@exemple.tg", setAt: null })),
}));

describe("the account page (ADR-115)", () => {
  it("says whose account it is, groups the settings, folds the deletion", async () => {
    render(await AccountPage());

    const header = screen.getByText("Ama Mensah").closest("header")!;
    expect(header.textContent).toContain("Compte professionnel");

    // Groups of rows; the email shows the address in use.
    for (const group of ["Mes informations", "Confidentialité"]) {
      expect(screen.getByRole("heading", { name: group })).toBeTruthy();
    }
    expect(screen.getByText("ama@exemple.tg")).toBeTruthy();
    // No secret phrase for a professional.
    expect(screen.queryByText("Sécurité")).toBeNull();

    // Deletion: last, folded, still guarded by the password.
    const deletion = screen
      .getByText("Supprimer mon compte")
      .closest("details")!;
    expect(deletion.open).toBe(false);
    expect(document.querySelector("main")!.lastElementChild).toBe(deletion);
    expect(
      within(deletion).getByText(/Supprimer définitivement mon compte/),
    ).toBeTruthy();
  });

  it("shows the team its secret phrase under « Sécurité »", async () => {
    user.role = "ADMIN";
    render(await AccountPage());
    expect(screen.getByText("Équipe CornerGood")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sécurité" })).toBeTruthy();
    // Not set yet: open, to be done first.
    expect(
      (
        screen
          .getByText("Pas encore définie")
          .closest("details") as HTMLDetailsElement
      ).open,
    ).toBe(true);
    user.role = "PROFESSIONAL";
  });
});
