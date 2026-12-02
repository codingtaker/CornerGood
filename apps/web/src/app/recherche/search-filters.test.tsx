import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchFilters } from "./search-filters";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

describe("filters", () => {
  beforeEach(() => push.mockReset());
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("turns open-now on and off, from the first page", () => {
    const { rerender } = render(
      <SearchFilters criteria={{ q: "pain", page: 3 }} />,
    );
    const open = screen.getByRole("button", { name: /Ouvert maintenant/ });
    expect(open.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(open);
    expect(push).toHaveBeenLastCalledWith("/recherche?q=pain&open=now");
    rerender(<SearchFilters criteria={{ q: "pain", open: true }} />);
    expect(open.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(open);
    expect(push).toHaveBeenLastCalledWith("/recherche?q=pain");
  });

  it("sorts by distance with the position it has, or asks for one", async () => {
    const { rerender } = render(
      <SearchFilters criteria={{ q: "pain", lat: 6.131, lng: 1.223 }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Le plus proche/ }));
    expect(push).toHaveBeenLastCalledWith(
      "/recherche?q=pain&lat=6.131&lng=1.223&sort=distance",
    );

    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: 6.2, longitude: 1.2, accuracy: 10 },
            timestamp: Date.now(),
          } as GeolocationPosition),
      },
    });
    rerender(<SearchFilters criteria={{ q: "pain" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Le plus proche/ }));
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/recherche?q=pain&lat=6.2&lng=1.2&sort=distance",
      ),
    );
  });

  it("rounds the position it was given before searching nearest first", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: 6.131234, longitude: 1.222876, accuracy: 12 },
            timestamp: Date.now(),
          } as GeolocationPosition),
      },
    });
    render(<SearchFilters criteria={{ category: "reparation" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Le plus proche/ }));
    await waitFor(() =>
      expect(push).toHaveBeenLastCalledWith(
        "/recherche?category=reparation&lat=6.131&lng=1.223&sort=distance",
      ),
    );
  });

  it("says why the position is missing, and searches nothing", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (
          _ok: PositionCallback,
          fail: PositionErrorCallback,
        ) => fail({ code: 1 } as GeolocationPositionError),
      },
    });
    render(<SearchFilters criteria={{ q: "pain" }} />);
    fireEvent.click(screen.getByRole("button", { name: /Le plus proche/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("refusé");
    expect(push).not.toHaveBeenCalled();
  });
});
