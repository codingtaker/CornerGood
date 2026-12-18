import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SignOutButton } from "./sign-out-button";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

describe("SignOutButton", () => {
  it("is a red row of the account menu in the pro space (ADR-113)", () => {
    render(<SignOutButton row />);
    const button = screen.getByRole("button", { name: "Se déconnecter" });
    expect(button.className).toContain("text-danger");
    expect(button.className).not.toContain("btn-secondary");
  });

  it("stays a plain button elsewhere", () => {
    render(<SignOutButton />);
    expect(
      screen.getAllByRole("button", { name: "Se déconnecter" }).at(-1)!
        .className,
    ).toBe("btn-secondary");
  });
});
