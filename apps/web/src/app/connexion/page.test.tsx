import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/lib/ui-text";
import SignInPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/lang", () => ({ getT: async () => translator("fr") }));

describe("the sign-in page (ADR-116)", () => {
  it("welcomes back, leads home, and offers a real button to sign up", async () => {
    render(
      await SignInPage({ searchParams: Promise.resolve({ suivant: "/pro" }) }),
    );
    expect(screen.getByRole("heading", { name: "Bon retour !" })).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Retour à l'accueil" })
        .getAttribute("href"),
    ).toBe("/");
    const signUp = screen.getByRole("link", {
      name: "Inscrire mon activité, c'est gratuit",
    });
    // Back to the page asked for, once the account exists.
    expect(signUp.getAttribute("href")).toBe("/inscription?suivant=%2Fpro");
    expect(signUp.className).toContain("border-accent");
  });
});
