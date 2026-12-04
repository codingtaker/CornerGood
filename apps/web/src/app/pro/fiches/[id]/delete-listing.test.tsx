import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteListing } from "./delete-listing";

const refresh = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace }),
}));

describe("DeleteListing", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    refresh.mockReset();
    replace.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const open = () =>
    fireEvent.click(
      screen.getByRole("button", { name: "Supprimer cette fiche" }),
    );

  it("asks first, and keeps the listing when the answer is no", () => {
    render(<DeleteListing listingId="l1" published={false} />);
    open();
    expect(screen.getByText(/supprimées définitivement/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Non, garder ma fiche" }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Supprimer cette fiche" }),
    ).toBeTruthy();
  });

  it("deletes a draft and goes back to the list", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ listing: null }), { status: 200 }),
    );
    render(<DeleteListing listingId="l1" published={false} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Oui, supprimer" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/pro?supprimee=1"),
    );
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/pro/listings/l1/deletion", {
      method: "POST",
    });
  });

  it("asks for the deletion of a published listing, which stays", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ listing: { id: "l1" } }), { status: 200 }),
    );
    render(<DeleteListing listingId="l1" published={true} hasPendingChange />);
    open();
    expect(screen.getByText(/reste visible par le public/)).toBeTruthy();
    expect(
      screen.getByText(/modifications en attente seront annulées/),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Oui, demander la suppression" }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows a refusal of the API", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          message: "Votre fiche est en cours de vérification.",
        }),
        { status: 409 },
      ),
    );
    render(<DeleteListing listingId="l1" published={false} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Oui, supprimer" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Votre fiche est en cours de vérification.",
    );
  });
});
