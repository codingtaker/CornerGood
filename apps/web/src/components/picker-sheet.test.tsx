import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PickerRow, PickerSheet } from "./picker-sheet";

function Harness({ onPick = () => undefined }: { onPick?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Ouvrir
      </button>
      {open && (
        <PickerSheet
          title="Choisir"
          closeLabel="Fermer"
          onClose={() => setOpen(false)}
        >
          <ul>
            <PickerRow label="Golfe 1" selected onClick={onPick} />
            <PickerRow label="Golfe 2" opens onClick={onPick} />
          </ul>
        </PickerSheet>
      )}
    </>
  );
}

afterEach(cleanup);

describe("picker sheet", () => {
  it("is a named dialog that takes the focus, then gives it back", () => {
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Ouvrir" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Choisir" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Fermer" }),
    );
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(document.body.style.overflow).toBe("");
  });

  it("closes on a tap outside the panel, not inside it", () => {
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(dialog.parentElement as HTMLElement);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("marks the chosen row, and an arrow on a row with a next step", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    const chosen = screen.getByRole("button", { name: "Golfe 1" });
    expect(chosen.getAttribute("aria-current")).toBe("true");
    expect(chosen.querySelector("[data-icon=check]")).not.toBeNull();
    const next = screen.getByRole("button", { name: "Golfe 2" });
    expect(next.getAttribute("aria-current")).toBeNull();
    expect(next.querySelector("[data-icon=arrowRight]")).not.toBeNull();
  });
});
