import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { markSeen, SEEN_KEY, type Announcement } from "@/lib/announcements";
import { NotificationBell } from "./notification-bell";

const news: Announcement = {
  id: "a1",
  title: "Maintenance ce soir",
  body: "De 22 h à 23 h.",
  linkUrl: null,
  publishedAt: "2026-12-18T10:00:00Z",
};
const answer = (data: Announcement[]) =>
  Promise.resolve(new Response(JSON.stringify({ data }), { status: 200 }));

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the notification bell (ADR-108)", () => {
  it("leads to the notifications, with a dot while a message is new", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => answer([news])),
    );
    render(<NotificationBell />);
    const link = screen.getByRole("link", { name: /Notifications/ });
    expect(link.getAttribute("href")).toBe("/notifications");
    expect(await screen.findByTestId("non-lu")).toBeTruthy();
    expect(link.textContent).toContain("(nouvelles)");
    act(() => markSeen([news]));
    expect(screen.queryByTestId("non-lu")).toBeNull();
  });

  it("has no dot once the newest message is read, nor without network", async () => {
    window.localStorage.setItem(SEEN_KEY, news.publishedAt);
    const fetchMock = vi.fn(() => answer([news]));
    vi.stubGlobal("fetch", fetchMock);
    render(<NotificationBell />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/announcements");
    expect(screen.queryByTestId("non-lu")).toBeNull();
    cleanup();

    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("offline"))),
    );
    window.localStorage.clear();
    render(<NotificationBell />);
    await act(async () => {});
    expect(screen.queryByTestId("non-lu")).toBeNull();
  });
});
