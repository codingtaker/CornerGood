import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Poster } from "./poster";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the poster", () => {
  it("shows the code and the address in full, and prints", () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    render(
      <Poster
        title="Salon Fictif"
        text="Scannez."
        url="https://exemple.tg/fiches/salon-fictif-4f9k2a"
      />,
    );
    expect(screen.getByRole("heading").textContent).toBe("Salon Fictif");
    expect(
      screen.getByRole("img", { name: /QR code/ }).querySelector("path"),
    ).toBeTruthy();
    expect(
      screen.getByText("exemple.tg/fiches/salon-fictif-4f9k2a"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Imprimer/ }));
    expect(print).toHaveBeenCalledOnce();
  });
});
