import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PharmacyCard } from "@/app/pharmacy-card";
import type { OnDutyRoster } from "@/lib/pharmacies";
import { PharmacyList } from "./pharmacy-list";

const roster: OnDutyRoster = {
  from: "2026-12-21",
  to: "2026-12-27",
  pharmacies: [
    {
      name: "PHARMACIE DENIS",
      city: "AGOE",
      address: "Agoè Kové",
      phones: ["+22893084640", "+22870123585"],
      position: { lat: 6.2477, lng: 1.153 },
    },
    {
      name: "PHARMACIE HEDZRANAWOE",
      city: "LOME",
      address: "Hédzranawoé",
      phones: ["+22822264961"],
      position: null,
    },
    {
      name: "PHARMACIE HORIZON",
      city: "LOME",
      address: "Nyekonakpoè",
      phones: [],
      position: { lat: 6.129, lng: 1.2107 },
    },
  ],
};

function names() {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);
}

function geolocation(value: Partial<Geolocation>) {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T21:00:00Z") });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the on-duty pharmacies", () => {
  it("offers to call and to go there", () => {
    render(<PharmacyList roster={roster} />);
    expect(
      screen
        .getByRole("link", { name: "Appeler PHARMACIE DENIS au 93 08 46 40" })
        .getAttribute("href"),
    ).toBe("tel:+22893084640");
    expect(
      screen
        .getByRole("link", { name: "Itinéraire vers PHARMACIE DENIS" })
        .getAttribute("href"),
    ).toContain("destination=6.2477,1.153");
    // No point: a search on the map, never a wrong way.
    expect(
      screen
        .getByRole("link", {
          name: "Chercher PHARMACIE HEDZRANAWOE sur la carte",
        })
        .getAttribute("href"),
    ).toContain("/maps/search/");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sorts by distance in the phone, without any request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    geolocation({
      getCurrentPosition: (done) =>
        done({
          coords: { latitude: 6.13, longitude: 1.21, accuracy: 10 },
          timestamp: Date.now(),
        } as GeolocationPosition),
    });
    render(<PharmacyList roster={roster} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Les plus proches de moi" }),
    );
    await screen.findByText(/la plus proche d'abord/);
    expect(names()).toEqual([
      "PHARMACIE HORIZON",
      "PHARMACIE DENIS",
      "PHARMACIE HEDZRANAWOE",
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("says why the position is missing, and keeps the list", async () => {
    geolocation({
      getCurrentPosition: (_, fail) =>
        fail?.({ code: 1 } as GeolocationPositionError),
    });
    render(<PharmacyList roster={roster} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Les plus proches de moi" }),
    );
    expect((await screen.findByRole("alert")).textContent).toContain("refusé");
    expect(names()).toHaveLength(3);
  });

  it("narrows the list to a neighbourhood", () => {
    render(<PharmacyList roster={roster} />);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "nyekonakpoe" },
    });
    expect(names()).toEqual(["PHARMACIE HORIZON"]);
    expect(screen.getByRole("status").textContent).toBe("1 pharmacie");
  });

  it("warns when the list is of a past week", () => {
    vi.setSystemTime(new Date("2026-12-28T00:00:00Z"));
    render(<PharmacyList roster={roster} />);
    expect(screen.getByRole("alert").textContent).toContain("terminée");
  });
});

describe("the card of the home page", () => {
  it("leads to the page, with the count and the dates", () => {
    render(<PharmacyCard roster={roster} lang="fr" />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/pharmacies-de-garde");
    expect(within(link).getByText("3 · du 21 au 27 décembre")).toBeTruthy();
  });

  it("is left out without a list for today", () => {
    const { container } = render(<PharmacyCard roster={null} lang="fr" />);
    expect(container.innerHTML).toBe("");
  });
});
