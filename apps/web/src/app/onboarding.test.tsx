import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ONBOARDING_KEY, Onboarding } from "./onboarding";

describe("first visit", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(cleanup);

  it("shows three pictures, then remembers it was seen", () => {
    render(<Onboarding />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("heading").textContent).toBe("Découvrir");
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    expect(screen.getByRole("heading").textContent).toBe("Explorer");
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    expect(screen.getByRole("heading").textContent).toBe("Contacter");
    fireEvent.click(screen.getByRole("button", { name: /Commencer/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(ONBOARDING_KEY)).toBe("1");
  });

  it("can be skipped at once, by the button or Escape", () => {
    render(<Onboarding />);
    fireEvent.click(screen.getByRole("button", { name: /Passer/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(ONBOARDING_KEY)).toBe("1");

    window.localStorage.clear();
    cleanup();
    render(<Onboarding />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not come back once seen", () => {
    window.localStorage.setItem(ONBOARDING_KEY, "1");
    render(<Onboarding />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
