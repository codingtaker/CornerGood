import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountStatusControl } from "./account-status-control";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();
const confirm = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  refresh.mockReset();
  confirm.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("confirm", confirm);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sent = () => {
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  return { url, body: JSON.parse(init.body as string) as unknown };
};

describe("AccountStatusControl", () => {
  it("wants a reason before deactivating", () => {
    render(
      <AccountStatusControl accountId="u1" active publishedListings={2} />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Désactiver le compte" }),
    );
    expect(screen.getByRole("alert").textContent).toMatch(/motif/);
    expect(confirm).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deactivates once confirmed, saying how many listings are suspended", async () => {
    confirm.mockReturnValue(true);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(
      <AccountStatusControl accountId="u1" active publishedListings={2} />,
    );
    fireEvent.change(screen.getByLabelText("Motif de la désactivation"), {
      target: { value: "Fausses fiches." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Désactiver le compte" }),
    );
    expect(confirm.mock.calls[0][0]).toMatch(/2 fiche\(s\) publiée\(s\)/);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/accounts/u1/deactivate",
      body: { reason: "Fausses fiches." },
    });
  });

  it("does nothing when the confirmation is refused", () => {
    confirm.mockReturnValue(false);
    render(
      <AccountStatusControl accountId="u1" active publishedListings={0} />,
    );
    fireEvent.change(screen.getByLabelText("Motif de la désactivation"), {
      target: { value: "Fausses fiches." },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Désactiver le compte" }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reactivates without a reason", async () => {
    confirm.mockReturnValue(true);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(
      <AccountStatusControl
        accountId="u1"
        active={false}
        publishedListings={0}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Réactiver le compte" }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(sent()).toEqual({
      url: "/api/v1/admin/accounts/u1/reactivate",
      body: {},
    });
  });

  it("shows the API's refusal", async () => {
    confirm.mockReturnValue(true);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ message: "Ce compte est déjà actif." }), {
        status: 409,
      }),
    );
    render(
      <AccountStatusControl
        accountId="u1"
        active={false}
        publishedListings={0}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Réactiver le compte" }),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Ce compte est déjà actif.",
    );
  });
});
