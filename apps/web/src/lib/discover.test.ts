import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api-url", () => ({ API_URL: "http://api.test/api/v1" }));

const { loadDiscover } = await import("./discover");

afterEach(() => vi.unstubAllGlobals());

describe("loadDiscover", () => {
  it("asks the server for six activities, kept a minute (ADR-088)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ data: [{ slug: "a" }], meta: {} })),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await loadDiscover()).toEqual([{ slug: "a" }]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.test/api/v1/search?entityType=BUSINESS&limit=6",
      // Not counted as a visitor's search (ADR-105).
      { next: { revalidate: 60 }, headers: { "X-CornerGood-Usage": "skip" } },
    );
  });

  it("gives null when the API fails or cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("", { status: 503 })),
    );
    expect(await loadDiscover()).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("down")));
    expect(await loadDiscover()).toBeNull();
  });
});
