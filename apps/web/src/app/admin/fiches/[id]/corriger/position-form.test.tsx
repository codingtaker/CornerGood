import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PositionForm } from "./position-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
// jsdom has no WebGL: the map is replaced by a button that moves the pin.
vi.mock("next/dynamic", () => ({
  default: () =>
    function FakeMap({
      point,
      onMoved,
    }: {
      point: { lat: number; lng: number };
      onMoved: (point: { lat: number; lng: number }) => void;
    }) {
      return (
        <button
          type="button"
          onClick={() => onMoved({ lat: 6.2001, lng: 1.2002 })}
        >
          Épingle à {point.lat}
        </button>
      );
    },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

function open(response = Response.json({ listing: {} })) {
  const fetch = vi.fn((url: string, init: RequestInit) => {
    void url;
    void init;
    return Promise.resolve(response);
  });
  vi.stubGlobal("fetch", fetch);
  render(
    <PositionForm
      listingId="f1"
      point={{ lat: 6.157164, lng: 1.233149 }}
      addressHint="Nukafu"
    />,
  );
  return fetch;
}
const coordinates = () =>
  screen.getByLabelText<HTMLInputElement>(/Coordonnées/);
const type = (text: string) =>
  fireEvent.change(coordinates(), { target: { value: text } });
const save = () => fireEvent.click(screen.getByText("Publier la position"));

describe("the position of a listing, corrected by the team", () => {
  it("takes pasted coordinates, shows the move, and sends them", async () => {
    const fetch = open();
    type("6.157323/1.233431");
    expect(screen.getByText("Épingle à 6.157323")).toBeTruthy();
    expect(screen.getByText("Déplacée de 40 m.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Pourquoi/), {
      target: { value: "Relevée sur place." },
    });
    save();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin/fiches/f1"));
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("/api/v1/admin/listings/f1/position");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      lat: 6.157323,
      lng: 1.233431,
      addressHint: "Nukafu",
      reason: "Relevée sur place.",
    });
  });

  it("follows the pin moved on the map", () => {
    open();
    fireEvent.click(screen.getByText(/Épingle/));
    expect(coordinates().value).toBe("6.2001, 1.2002");
  });

  it("sends nothing it cannot read, and says what is expected", () => {
    const fetch = open();
    type("Nukafu");
    save();
    expect(screen.getByText(/Écrivez la latitude/)).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows why the API refuses", async () => {
    open(
      Response.json(
        {
          message: "Vérifiez les champs indiqués.",
          fields: { point: "Cette position est hors du Grand Lomé." },
        },
        { status: 400 },
      ),
    );
    type("1.233431, 6.157323");
    save();
    expect(
      await screen.findByText("Cette position est hors du Grand Lomé."),
    ).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    // Corrected: the refusal of the last place goes away.
    type("6.157323, 1.233431");
    expect(screen.queryByText(/hors du Grand Lomé/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
