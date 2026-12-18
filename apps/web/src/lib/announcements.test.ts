import { afterEach, describe, expect, it } from "vitest";
import {
  hasUnread,
  markSeen,
  readSeen,
  SEEN_KEY,
  type Announcement,
} from "./announcements";

const message = (publishedAt: string): Announcement => ({
  id: publishedAt,
  title: "T",
  body: "B",
  linkUrl: null,
  publishedAt,
});

afterEach(() => window.localStorage.clear());

describe("the bell's dot (ADR-108)", () => {
  it("is on while the newest message came out after the last look", () => {
    const list = [
      message("2026-12-18T10:00:00Z"),
      message("2026-12-10T10:00:00Z"),
    ];
    expect(hasUnread(list, null)).toBe(true);
    expect(hasUnread(list, "2026-12-15T00:00:00Z")).toBe(true);
    expect(hasUnread(list, "2026-12-18T10:00:00Z")).toBe(false);
    expect(hasUnread([], null)).toBe(false);
  });

  it("goes off once the messages are opened, on this phone", () => {
    const list = [message("2026-12-18T10:00:00Z")];
    markSeen(list);
    expect(window.localStorage.getItem(SEEN_KEY)).toBe("2026-12-18T10:00:00Z");
    expect(hasUnread(list, readSeen())).toBe(false);
    expect(
      hasUnread([message("2026-12-19T08:00:00Z"), ...list], readSeen()),
    ).toBe(true);
  });
});
