import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ListingActions,
  OpenNow,
  READ_MORE_AFTER,
  ReadMore,
  SERVICES_SHOWN,
  ServicesHighlights,
} from "./listing-actions";

describe("read more", () => {
  it("shows a short description whole, without a button", () => {
    render(<ReadMore text="Réparation de téléphones." />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("cuts a long description and opens it on demand", () => {
    const text = "Un atelier du quartier. ".repeat(20);
    expect(text.length).toBeGreaterThan(READ_MORE_AFTER);
    render(<ReadMore text={text} />);
    const button = screen.getByRole("button", { name: "Lire la suite" });
    const paragraph = screen.getByText(text.trim(), { exact: false });
    expect(paragraph.className).toContain("line-clamp-4");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.textContent).toBe("Réduire");
    expect(paragraph.className).not.toContain("line-clamp-4");
    fireEvent.click(button);
    expect(button.textContent).toBe("Lire la suite");
    expect(paragraph.className).toContain("line-clamp-4");
  });
});

describe("services highlights", () => {
  const services = Array.from({ length: 7 }, (_, index) => ({
    id: `s${index}`,
    name: `Service ${index + 1}`,
    details: index === 0 ? "en 1 heure" : null,
  }));

  it("shows the first few with a check, then a button for all", () => {
    render(<ServicesHighlights services={services} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(SERVICES_SHOWN);
    expect(screen.getByText(": en 1 heure", { exact: false })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: /Voir les 7 services/ }),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: /Moins de services/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(SERVICES_SHOWN);
  });

  it("needs no button when they all fit", () => {
    render(<ServicesHighlights services={services.slice(0, 3)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("listing actions", () => {
  it("shows each action as an icon with its word", () => {
    render(
      <ListingActions
        actions={[
          {
            icon: "phone",
            label: "Appeler",
            href: "tel:+22890000001",
            primary: true,
          },
          { icon: "clock", label: "Horaires", href: "#horaires" },
        ]}
      />,
    );
    const call = screen.getByRole("link", { name: "Appeler" });
    expect(call.getAttribute("href")).toBe("tel:+22890000001");
    expect(call.querySelector("[data-icon=phone]")).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "Horaires" }).getAttribute("href"),
    ).toBe("#horaires");
  });

  it("shares with the phone's own sheet, or copies the address", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, share });
    const action = {
      icon: "share" as const,
      label: "Partager",
      share: { title: "Atelier Afi", text: "Atelier Afi sur CornerGood" },
    };
    render(<ListingActions actions={[action]} />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Partager" })),
    );
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Atelier Afi",
        url: window.location.href,
      }),
    );

    cleanup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      ...navigator,
      share: undefined,
      clipboard: { writeText },
    });
    render(<ListingActions actions={[action]} />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Partager" })),
    );
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    expect(screen.getByRole("button").textContent).toBe("Lien copié");
  });
});

describe("open now on a listing", () => {
  const day: [string, string][] = [
    ["08:00", "12:00"],
    ["14:00", "18:00"],
  ];

  it("tells, in the browser, whether it is open and until when", () => {
    vi.useFakeTimers({ now: new Date("2026-11-30T10:00:00Z") });
    render(<OpenNow hours={{ mon: day }} />);
    expect(screen.getByText("Ouvert · ferme à 12 h")).toBeTruthy();
    cleanup();
    render(<OpenNow hours={{ mon: [["08:00", "24:00"]] }} />);
    expect(screen.getByText("Ouvert · ferme à minuit")).toBeTruthy();
  });

  it("tells when it opens again, and nothing when today is unknown", () => {
    vi.useFakeTimers({ now: new Date("2026-11-30T12:30:00Z") });
    const { container, rerender } = render(<OpenNow hours={{ mon: day }} />);
    expect(screen.getByText("Fermé · ouvre à 14 h")).toBeTruthy();
    rerender(<OpenNow hours={{ tue: day }} />);
    expect(container.textContent).toBe("");
  });
});
