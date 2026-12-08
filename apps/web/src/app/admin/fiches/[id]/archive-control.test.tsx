import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArchiveControl } from "./archive-control";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

describe("ArchiveControl", () => {
  const fetchMock = vi.fn();
  const confirmMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    confirmMock.mockReset();
    refresh.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", confirmMock);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const button = () =>
    screen.getByRole("button", { name: "Archiver la fiche" });
  const write = (value: string) =>
    fireEvent.change(screen.getByRole("textbox"), { target: { value } });

  it("needs a reason before asking anything", () => {
    render(<ArchiveControl listingId="l1" />);
    fireEvent.click(button());
    expect(screen.getByRole("alert").textContent).toMatch(/motif/);
    expect(confirmMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says it cannot be undone, and does nothing if not confirmed", () => {
    confirmMock.mockReturnValue(false);
    render(<ArchiveControl listingId="l1" />);
    write("Activité fermée.");
    fireEvent.click(button());
    expect(confirmMock.mock.calls[0][0]).toMatch(/pas réversible/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("archives with the reason once confirmed", async () => {
    confirmMock.mockReturnValue(true);
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    render(<ArchiveControl listingId="l1" />);
    write("Activité fermée.");
    fireEvent.click(button());
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/listings/l1/archive");
    expect(JSON.parse(init.body as string)).toEqual({
      reason: "Activité fermée.",
    });
  });
});
