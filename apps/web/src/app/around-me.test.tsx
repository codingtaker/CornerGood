import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AroundMe } from "./around-me";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const communes = [
  { id: "k1", slug: "golfe-1", name: "Golfe 1", prefecture: "Golfe" },
];

function stubGeolocation(answer: "ok" | "refused") {
  vi.stubGlobal("navigator", {
    ...navigator,
    geolocation: {
      getCurrentPosition: (
        ok: PositionCallback,
        fail: PositionErrorCallback,
      ) =>
        answer === "ok"
          ? ok({
              coords: { latitude: 6.13123, longitude: 1.22281, accuracy: 20 },
              timestamp: Date.now(),
            } as GeolocationPosition)
          : fail({ code: 1 } as GeolocationPositionError),
    },
  });
}

describe("around me", () => {
  beforeEach(() => push.mockReset());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("asks the position, then shows the nearest first", async () => {
    stubGeolocation("ok");
    render(<AroundMe communes={communes} />);
    fireEvent.click(screen.getByRole("button", { name: /Autour de moi/ }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        "/recherche?lat=6.131&lng=1.223&sort=distance",
      ),
    );
  });

  it("explains a refusal, and offers the communes instead", async () => {
    stubGeolocation("refused");
    render(<AroundMe communes={communes} />);
    fireEvent.click(screen.getByRole("button", { name: /Autour de moi/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("refusé");
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "golfe-1" },
    });
    expect(push).toHaveBeenCalledWith("/recherche?commune=golfe-1");
  });
});
