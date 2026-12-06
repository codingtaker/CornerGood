import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VerificationControl } from "./verification-control";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("VerificationControl", () => {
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

  const sent = () => {
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    return { url, body: JSON.parse(init.body as string) as unknown };
  };

  it("asks how the listing was checked first", () => {
    render(<VerificationControl listingId="l1" unverified={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Marquer vérifiée" }));
    expect(screen.getByRole("alert").textContent).toMatch(/comment/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("marks it verified after a visit, the note optional", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<VerificationControl listingId="l1" unverified={false} />);
    fireEvent.click(screen.getByLabelText("Visite sur place"));
    fireEvent.click(screen.getByRole("button", { name: "Marquer vérifiée" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/listings/l1/verify",
      body: { method: "VISIT", note: "" },
    });
  });

  it("needs a note to say it could not be confirmed", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<VerificationControl listingId="l1" unverified={false} />);
    fireEvent.click(screen.getByLabelText("Appel téléphonique"));
    fireEvent.click(screen.getByRole("button", { name: "Non confirmée" }));
    expect(screen.getByRole("alert").textContent).toMatch(/confirmé/);
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Le numéro ne répond plus." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Non confirmée" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/listings/l1/unverify",
      body: { method: "PHONE", note: "Le numéro ne répond plus." },
    });
  });

  it("offers only to confirm a listing already not verified", () => {
    render(<VerificationControl listingId="l1" unverified />);
    expect(
      screen.getByRole("button", { name: "Marquer vérifiée" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Non confirmée" })).toBeNull();
  });
});
