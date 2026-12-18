import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AnnouncementList } from "./announcement-list";

afterEach(cleanup);

describe("the notifications page (ADR-108)", () => {
  it("lists the messages with their date, text and link", () => {
    render(
      <AnnouncementList
        lang="fr"
        announcements={[
          {
            id: "a2",
            title: "Nouveau : les carrousels",
            body: "La page de la semaine défile.",
            linkUrl: "https://cornergoodtg.com/cette-semaine",
            publishedAt: "2026-12-18T14:05:00Z",
          },
          {
            id: "a1",
            title: "Maintenance ce soir",
            body: "De 22 h à 23 h.",
            linkUrl: null,
            publishedAt: "2026-12-17T09:00:00Z",
          },
        ]}
      />,
    );
    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["Nouveau : les carrousels", "Maintenance ce soir"]);
    expect(screen.getByText("18 décembre 2026 à 14:05")).toBeTruthy();
    const links = screen.getAllByRole("link", { name: /En savoir plus/ });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe(
      "https://cornergoodtg.com/cette-semaine",
    );
    expect(links[0].getAttribute("rel")).toContain("noopener");
  });

  it("says so when there is nothing", () => {
    render(<AnnouncementList lang="fr" announcements={[]} />);
    expect(screen.getByText("Aucune notification")).toBeTruthy();
  });
});
