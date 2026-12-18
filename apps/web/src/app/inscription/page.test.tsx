import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/lib/ui-text";
import SignUpPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/lang", () => ({ getT: async () => translator("fr") }));

describe("the sign-up page (ADR-117)", () => {
  it("offers a real button to sign in, back to the page asked for", async () => {
    render(
      await SignUpPage({ searchParams: Promise.resolve({ suivant: "/pro" }) }),
    );
    const signIn = screen.getByRole("link", { name: "Se connecter" });
    expect(signIn.getAttribute("href")).toBe("/connexion?suivant=%2Fpro");
    expect(signIn.className).toContain("border-accent");
  });
});
