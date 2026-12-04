import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnRevision } from "@/lib/listings";
import { RevisionNotice } from "./revision-notice";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const revision = (over: Partial<OwnRevision>): OwnRevision => ({
  id: "r1",
  status: "PENDING",
  createdAt: "2026-12-01T10:00:00.000Z",
  decidedAt: null,
  rejectionReason: null,
  proposed: { services: [], location: undefined },
  ...over,
});

describe("RevisionNotice", () => {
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

  it("tells what waits, and withdraws it", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<RevisionNotice listingId="l1" revision={revision({})} />);
    expect(screen.getByRole("status").textContent).toMatch(
      /Vous avez modifié les services/,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Annuler mes modifications" }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/pro/listings/l1/revision/cancel",
    );
  });

  it("gives the reason of a refusal", () => {
    render(
      <RevisionNotice
        listingId="l1"
        revision={revision({
          status: "REJECTED",
          rejectionReason: "Numéro injoignable.",
        })}
      />,
    );
    expect(screen.getByRole("status").textContent).toMatch(
      /pas été acceptées.*Numéro injoignable/,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("tells an approval for a while only", () => {
    const approved = revision({
      status: "APPROVED",
      decidedAt: "2026-12-02T10:00:00.000Z",
    });
    const { rerender } = render(
      <RevisionNotice listingId="l1" revision={approved} />,
    );
    expect(screen.getByRole("status").textContent).toMatch(/validées/);
    rerender(
      <RevisionNotice
        listingId="l1"
        revision={approved}
        showApproved={false}
      />,
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("tells that a deletion waits, and withdraws the request", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(
      <RevisionNotice
        listingId="l1"
        revision={revision({ proposed: { deletion: true } })}
      />,
    );
    expect(screen.getByRole("status").textContent).toMatch(
      /Demande de suppression en attente/,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Annuler ma demande, garder ma fiche",
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/pro/listings/l1/revision/cancel",
    );
  });

  it("gives the reason a deletion was refused", () => {
    render(
      <RevisionNotice
        listingId="l1"
        revision={revision({
          status: "REJECTED",
          rejectionReason: "Des clients vous cherchent encore.",
          proposed: { deletion: true },
        })}
      />,
    );
    const text = screen.getByRole("status").textContent;
    expect(text).toMatch(/demande de suppression n.a pas été acceptée/);
    expect(text).toMatch(/Des clients vous cherchent encore./);
  });
});
