import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PageHeader, SectionTitle } from "./page-header";

afterEach(cleanup);

describe("page header", () => {
  it("has a named back button to a fixed page, and the title", () => {
    render(<PageHeader title="Explorer" backHref="/recherche" />);
    const back = screen.getByRole("link", { name: "Retour" });
    expect(back.getAttribute("href")).toBe("/recherche");
    expect(back.querySelector("[data-icon=arrowLeft]")).not.toBeNull();
    expect(screen.getByText("Explorer")).toBeTruthy();
  });

  it("goes home by default", () => {
    render(<PageHeader title="Recherche" />);
    expect(
      screen.getByRole("link", { name: "Retour" }).getAttribute("href"),
    ).toBe("/");
  });
});

describe("section title", () => {
  it("shows a 'Tout voir' link only when there is somewhere to go", () => {
    const { rerender } = render(
      <SectionTitle title="À découvrir" moreHref="/recherche" />,
    );
    expect(screen.getByRole("heading").textContent).toBe("À découvrir");
    expect(
      screen.getByRole("link", { name: "Tout voir" }).getAttribute("href"),
    ).toBe("/recherche");
    rerender(<SectionTitle title="À découvrir" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
