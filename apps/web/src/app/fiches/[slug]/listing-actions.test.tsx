import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ContactLink,
  ListingActions,
  OpenNow,
  READ_MORE_AFTER,
  ReadMore,
  SERVICES_SHOWN,
  ServicesHighlights,
  sharedLinkUrl,
  TodayHours,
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
        listing="atelier-test"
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
    render(<ListingActions actions={[action]} listing="atelier-test" />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Partager" })),
    );
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Atelier Afi",
        url: sharedLinkUrl(window.location.href),
      }),
    );

    cleanup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      ...navigator,
      share: undefined,
      clipboard: { writeText },
    });
    render(<ListingActions actions={[action]} listing="atelier-test" />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Partager" })),
    );
    expect(writeText).toHaveBeenCalledWith(sharedLinkUrl(window.location.href));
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

describe("the contacts counted (ADR-104)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("counts a tap on a contact, and not on the other actions", () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", fetch);
    render(
      <ListingActions
        listing="atelier-test"
        actions={[
          { icon: "phone", label: "Appeler", href: "#a", contact: "PHONE" },
          { icon: "pin", label: "Où ?", href: "#ou" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("link", { name: "Appeler" }));
    fireEvent.click(screen.getByRole("link", { name: "Où ?" }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({
      type: "CONTACT_CLICK",
      listing: "atelier-test",
      channel: "PHONE",
    });
  });

  it("counts the website, not the other links", () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", fetch);
    render(
      <>
        <ContactLink listing="atelier-test" channel="WEBSITE" href="#site">
          Site
        </ContactLink>
        <ContactLink listing="atelier-test" href="#facebook">
          Facebook
        </ContactLink>
      </>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Facebook" }));
    fireEvent.click(screen.getByRole("link", { name: "Site" }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toMatchObject({
      channel: "WEBSITE",
    });
  });
});

describe("the shared link (ADR-105)", () => {
  it("is the listing's own address, marked as shared", () => {
    expect(
      sharedLinkUrl("https://cornergoodtg.com/fiches/atelier?src=qr#ou"),
    ).toBe("https://cornergoodtg.com/fiches/atelier?src=partage");
  });
});

describe("the listing's top (ADR-111)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("puts the actions on one row of round buttons, call filled", () => {
    render(
      <ListingActions
        listing="atelier-test"
        actions={[
          {
            icon: "phone",
            label: "Appeler",
            href: "tel:+22890000001",
            primary: true,
          },
          { icon: "whatsapp", label: "WhatsApp", href: "https://wa.me/1" },
          { icon: "route", label: "Itinéraire", href: "https://maps/1" },
          {
            icon: "share",
            label: "Partager",
            share: { title: "A", text: "A" },
          },
        ]}
      />,
    );
    const row = screen.getByRole("list");
    expect(row.style.gridTemplateColumns).toBe("repeat(4, minmax(0, 1fr))");
    const round = (name: string) =>
      screen.getByRole(name === "Partager" ? "button" : "link", { name })
        .firstElementChild as HTMLElement;
    expect(round("Appeler").className).toContain("bg-accent");
    expect(round("Appeler").className).toContain("rounded-full");
    expect(round("WhatsApp").className).toContain("bg-cream");
    expect(round("Partager").className).toContain("rounded-full");
  });

  it("says today's hours, closed, or nothing when today is not given", () => {
    vi.useFakeTimers({ now: new Date("2026-11-30T10:00:00Z") }); // a Monday
    const { container, rerender } = render(
      <TodayHours
        hours={{
          mon: [
            ["08:00", "12:00"],
            ["14:00", "18:00"],
          ],
        }}
      />,
    );
    expect(container.textContent).toBe("Aujourd'hui : 8 h – 12 h, 14 h – 18 h");
    rerender(<TodayHours hours={{ mon: [] }} />);
    expect(container.textContent).toBe("Aujourd'hui : Fermé");
    rerender(<TodayHours hours={{ tue: [["08:00", "18:00"]] }} />);
    expect(container.textContent).toBe("");
  });
});
