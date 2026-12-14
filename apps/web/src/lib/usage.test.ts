import { afterEach, describe, expect, it, vi } from "vitest";
import { sendUsage, visitSource, visitToSend, weekOf } from "./usage";

describe("the anonymous measure of use, on the phone (ADR-104)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("names a week by its Monday, in Lomé time", () => {
    expect(weekOf(new Date("2026-12-13T23:59:00Z"))).toBe("2026-12-07"); // Sunday
    expect(weekOf(new Date("2026-12-14T00:00:00Z"))).toBe("2026-12-14"); // Monday
    expect(weekOf(new Date("2027-01-01T12:00:00Z"))).toBe("2026-12-28");
  });

  it("sends one visit a week, coming back only from the week just before", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    expect(visitToSend("2026-12-14", now, "", "")).toBeNull();
    expect(visitToSend("2026-12-07", now, "", "")).toEqual({
      week: "2026-12-14",
      event: { type: "VISIT", returningWeekly: true, source: null },
    });
    expect(visitToSend("2026-11-30", now, "", "")?.event).toMatchObject({
      returningWeekly: false,
    });
    expect(visitToSend(null, now, "", "")?.event).toMatchObject({
      returningWeekly: false,
    });
  });

  it("keeps where the visit comes from as a kind, never the address", () => {
    expect(visitSource("?src=qr", "")).toBe("QR");
    expect(visitSource("?src=partage", "")).toBe("SHARE");
    expect(visitSource("?src=whatsapp", "")).toBeNull();
    expect(visitSource("", "https://www.google.tg/")).toBe("SEARCH_ENGINE");
    expect(visitSource("", "https://www.bing.com/search?q=x")).toBe(
      "SEARCH_ENGINE",
    );
    expect(visitSource("", "https://notgoogle.example.org/")).toBeNull();
    expect(visitSource("?src=autre", "pas une adresse")).toBeNull();
  });

  it("sends the event as JSON to the API, without waiting", () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", fetch);
    sendUsage({ type: "CONTACT_CLICK", listing: "atelier", channel: "PHONE" });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/events",
      expect.objectContaining({
        method: "POST",
        keepalive: true,
        body: JSON.stringify({
          type: "CONTACT_CLICK",
          listing: "atelier",
          channel: "PHONE",
        }),
      }),
    );
  });
});
