import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { translator } from "@/lib/ui-text";
import AcceptTermsPage from "./page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
}));
vi.mock("@/lib/lang", () => ({ getT: async () => translator("fr") }));
vi.mock("@/lib/session", () => ({
  getCurrentUser: async () => ({ role: "PROFESSIONAL", termsPending: true }),
}));
vi.mock("../sign-out-button", () => ({ SignOutButton: () => null }));

describe("the accept-terms page (ADR-120)", () => {
  it("welcomes in a cream header, one last step before the pro space", async () => {
    render(await AcceptTermsPage());
    const heading = screen.getByRole("heading", {
      name: "Bienvenue sur CornerGood",
    });
    const header = heading.closest("header")!;
    expect(header.className).toContain("bg-cream");
    expect(header.textContent).toContain(
      "Une dernière étape avant votre espace pro.",
    );
  });
});
