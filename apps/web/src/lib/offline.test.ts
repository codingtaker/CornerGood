import { afterEach, describe, expect, it, vi } from "vitest";
import { askCopyDate, savedAtLabel, startServiceWorker } from "./offline";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("savedAtLabel", () => {
  it("gives the day and time in Lomé", () => {
    expect(savedAtLabel("2026-11-28T14:05:00Z")).toBe("le 28/11 à 14:05");
    expect(savedAtLabel("2026-01-03T00:00:00+01:00")).toBe("le 02/01 à 23:00");
  });

  it("gives nothing for a missing or unreadable date", () => {
    expect(savedAtLabel(null)).toBeNull();
    expect(savedAtLabel("")).toBeNull();
    expect(savedAtLabel("hier")).toBeNull();
  });
});

function stubWorker(worker: Partial<ServiceWorkerContainer>) {
  vi.stubGlobal("navigator", { ...navigator, serviceWorker: worker });
}

describe("askCopyDate", () => {
  it("is null without a worker in control", async () => {
    stubWorker({ controller: null });
    expect(await askCopyDate("/")).toBeNull();
  });

  it("asks the worker about this address and returns its answer", async () => {
    const postMessage = vi.fn((_: unknown, ports: MessagePort[]) =>
      ports[0].postMessage({ savedAt: "2026-11-28T14:05:00.000Z" }),
    );
    stubWorker({ controller: { postMessage } as unknown as ServiceWorker });
    expect(await askCopyDate("/fiches/atelier-afi")).toBe(
      "2026-11-28T14:05:00.000Z",
    );
    expect(postMessage.mock.calls[0][0]).toEqual({
      type: "copy-date",
      path: "/fiches/atelier-afi",
    });
  });
});

describe("startServiceWorker", () => {
  it("registers /sw.js for the whole site in production", async () => {
    const register = vi.fn().mockResolvedValue({});
    const active = { postMessage: vi.fn() };
    stubWorker({
      register,
      ready: Promise.resolve({
        active,
      } as unknown as ServiceWorkerRegistration),
    });
    await startServiceWorker(true);
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(active.postMessage.mock.calls[0][0].type).toBe("cache-static");
  });

  it("removes any worker in development instead", async () => {
    const register = vi.fn();
    const unregister = vi.fn().mockResolvedValue(true);
    stubWorker({
      register,
      getRegistrations: vi.fn().mockResolvedValue([{ unregister }]),
    });
    await startServiceWorker(false);
    expect(register).not.toHaveBeenCalled();
    expect(unregister).toHaveBeenCalled();
  });
});
