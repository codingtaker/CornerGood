import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BarList, WeekBars } from "./charts";

afterEach(cleanup);

describe("BarList", () => {
  it("labels every bar with its count, the longest at full width", () => {
    render(
      <BarList
        caption="Par catégorie"
        rows={[
          { key: "reparation", label: "Réparation", count: 4 },
          { key: "commerce", label: "Commerce", count: 1 },
        ]}
      />,
    );
    const table = screen.getByRole("table", { name: "Par catégorie" });
    const rows = within(table).getAllByRole("row");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Réparation4",
      "Commerce1",
    ]);
    expect(screen.getByTitle("Réparation : 4").style.width).toBe("100%");
    expect(screen.getByTitle("Commerce : 1").style.width).toBe("25%");
  });
});

describe("WeekBars", () => {
  it("shows the total, a value on hover per week and a table view", () => {
    render(
      <WeekBars
        title="Inscriptions"
        weeks={[
          { week: "2026-11-23", value: 0 },
          { week: "2026-11-30", value: 3 },
        ]}
        formatWeek={(week) => week.slice(5)}
        tableLabel="Voir les chiffres"
        weekLabel="Semaine du"
      />,
    );
    expect(screen.getByText("3", { selector: "span" })).toBeTruthy();
    expect(screen.getByTitle("11-30 : 3")).toBeTruthy();
    expect(screen.getByTitle("11-23 : 0")).toBeTruthy();
    const table = screen.getByRole("table", { hidden: true });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(3);
  });
});
