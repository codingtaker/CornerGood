import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { en } from "@/lib/ui-text";
import { OpeningHoursTable } from "../listing-extras";
import OfflinePage from "./page";

afterEach(cleanup);

describe("offline page", () => {
  it("speaks both languages, since it is kept once for every visit", () => {
    const { container } = render(<OfflinePage />);
    expect(container.querySelector('[lang="fr"]')?.textContent).toContain(
      "Pas de connexion",
    );
    expect(container.querySelector('[lang="en"]')?.textContent).toContain(
      "No connection",
    );
    // An empty href: the same address again, without any script.
    expect(screen.getByText("Réessayer · Retry").getAttribute("href")).toBe("");
  });
});

describe("opening hours table", () => {
  const hours = {
    mon: [["08:00", "12:00"]] as [string, string][],
    sun: [] as [string, string][],
  };

  it("is in French by default, as in the professionals' space", () => {
    render(<OpeningHoursTable hours={hours} />);
    const table = screen.getByRole("table");
    expect(table.textContent).toContain("Lundi8 h – 12 h");
    expect(table.textContent).toContain("DimancheFermé");
  });

  it("takes the words of the visitor's language", () => {
    render(
      <OpeningHoursTable
        hours={hours}
        days={en.days}
        closed={en.closedDay}
        caption={en.hoursCaption}
        time={en.time}
      />,
    );
    const table = screen.getByRole("table");
    expect(table.textContent).toContain("Monday08:00 – 12:00");
    expect(table.textContent).toContain("SundayClosed");
    expect(table.querySelector("caption")?.textContent).toBe("Opening hours");
  });
});
