import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EscalateControl } from "./escalate-control";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("EscalateControl", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    refresh.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const button = () =>
    screen.getByRole("button", { name: "Transmettre à l'administrateur" });

  it("needs a note before handing over", () => {
    render(<EscalateControl listingId="l1" />);
    fireEvent.click(button());
    expect(screen.getByRole("alert").textContent).toMatch(/administrateur/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("hands the listing over with the note", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<EscalateControl listingId="l1" />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Les photos ne montrent pas l'atelier." },
    });
    fireEvent.click(button());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/listings/l1/escalate");
    expect(JSON.parse(init.body as string)).toEqual({
      note: "Les photos ne montrent pas l'atelier.",
    });
  });

  it("shows why the API refused", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Cette fiche a déjà été transmise à l'administrateur.",
        }),
        { status: 409 },
      ),
    );
    render(<EscalateControl listingId="l1" />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "À voir." },
    });
    fireEvent.click(button());
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/déjà été/),
    );
  });
});
