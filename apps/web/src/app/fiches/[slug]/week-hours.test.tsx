import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WeekHours } from "./week-hours";

const hours = {
  mon: [
    ["08:00", "12:00"],
    ["14:00", "18:00"],
  ] as [string, string][],
  tue: [["08:00", "18:00"]] as [string, string][],
  sun: [] as [string, string][],
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function rowOf(day: string): HTMLTableRowElement {
  return screen.getByRole("rowheader", { name: new RegExp(day) })
    .parentElement as HTMLTableRowElement;
}

describe("the week on a listing page", () => {
  it("shows all seven days, saying which are closed or not given", () => {
    render(<WeekHours hours={hours} />);
    expect(screen.getAllByRole("row")).toHaveLength(7);
    expect(rowOf("Lundi").textContent).toContain("8 h – 12 h, 14 h – 18 h");
    expect(rowOf("Dimanche").textContent).toContain("Fermé");
    expect(rowOf("Mercredi").textContent).toContain("Non précisé");
  });

  it("marks today, in Lomé time, for screen readers too", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Tuesday 1 December 2026, 23:30 in Lomé (UTC all year).
    vi.setSystemTime(new Date("2026-12-01T23:30:00Z"));
    render(<WeekHours hours={hours} />);
    const tuesday = rowOf("Mardi");
    expect(tuesday.getAttribute("aria-current")).toBe("date");
    expect(tuesday.textContent).toContain("Aujourd'hui");
    expect(rowOf("Lundi").getAttribute("aria-current")).toBeNull();
    expect(screen.getAllByText("Aujourd'hui")).toHaveLength(1);
  });
});
