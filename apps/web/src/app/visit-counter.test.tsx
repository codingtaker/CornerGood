import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISIT_WEEK_KEY, weekOf } from "@/lib/usage";
import { VisitCounter } from "./visit-counter";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

describe("the weekly visit (ADR-104)", () => {
  const fetch = vi.fn();
  beforeEach(() => {
    window.localStorage.clear();
    fetch.mockReset().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", fetch);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("is sent once a week from a public page, and remembers only the week", () => {
    pathname = "/recherche";
    render(<VisitCounter />);
    cleanup();
    render(<VisitCounter />);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body as string)).toEqual({
      type: "VISIT",
      returningWeekly: false,
      source: null,
    });
    expect(window.localStorage.getItem(VISIT_WEEK_KEY)).toBe(
      weekOf(new Date()),
    );
    expect(window.localStorage.length).toBe(1);
  });

  it("is never sent from the back-office or the professional space", () => {
    for (pathname of ["/admin", "/admin/statistiques", "/pro/compte"]) {
      render(<VisitCounter />);
      cleanup();
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
