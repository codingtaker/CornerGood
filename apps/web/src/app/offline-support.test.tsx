import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineSupport } from "./offline-support";

vi.mock("next/navigation", () => ({
  usePathname: () => "/fiches/atelier-afi",
  useSearchParams: () => new URLSearchParams(),
}));

const askCopyDate = vi.fn();
vi.mock("@/lib/offline", async (original) => ({
  ...(await original<typeof import("@/lib/offline")>()),
  askCopyDate: (path: string) => askCopyDate(path),
  startServiceWorker: vi.fn().mockResolvedValue(undefined),
}));

describe("OfflineSupport", () => {
  afterEach(() => {
    cleanup();
    askCopyDate.mockReset();
  });

  it("shows the date of a page that came from the offline copy", async () => {
    askCopyDate.mockResolvedValue("2026-11-28T14:05:00.000Z");
    render(<OfflineSupport />);
    expect((await screen.findByRole("status")).textContent).toBe(
      "Hors ligne : page enregistrée le 28/11 à 14:05. Elle a pu changer depuis.",
    );
    expect(askCopyDate).toHaveBeenCalledWith("/fiches/atelier-afi");
  });

  it("shows nothing for a page from the network", async () => {
    askCopyDate.mockResolvedValue(null);
    render(<OfflineSupport />);
    await vi.waitFor(() => expect(askCopyDate).toHaveBeenCalled());
    expect(screen.queryByRole("status")).toBeNull();
  });
});
