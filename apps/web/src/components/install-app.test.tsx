import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  INSTALL_CLOSED_KEY,
  INSTALL_SCRIPT,
  installCardClosed,
} from "@/lib/install";
import { InstallCard, InstallGuide } from "./install-app";

const ANDROID =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
const COMPUTER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Firefox/140.0";

const phone = (agent: string) =>
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);

// As in <head>, once for the page.
new Function(INSTALL_SCRIPT)();

/** The browser offers the installation, as Chrome does. */
function offer() {
  const event = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    {
      prompt: vi.fn(() => Promise.resolve()),
      userChoice: Promise.resolve({ outcome: "accepted" as const }),
    },
  );
  act(() => void window.dispatchEvent(event));
  return event;
}

beforeEach(() => {
  window.localStorage.clear();
  window.cornergoodInstall = null;
  window.cornergoodInstalled = false;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the install card", () => {
  it("opens the browser's window when it offers one", async () => {
    phone(ANDROID);
    const event = offer(); // before React, as it often happens
    expect(event.defaultPrevented).toBe(true);
    render(<InstallCard />);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Installer l'application" }),
      );
    });
    expect(event.prompt).toHaveBeenCalledOnce();
    // Used once: the browser refuses a second time.
    expect(
      screen.queryByRole("button", { name: "Installer l'application" }),
    ).toBeNull();
  });

  it("goes away once the app is installed", () => {
    phone(ANDROID);
    offer();
    render(<InstallCard />);
    expect(screen.getByRole("region")).toBeTruthy();
    act(() => void window.dispatchEvent(new Event("appinstalled")));
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("sends an iPhone to the explanations", () => {
    phone(IPHONE);
    render(<InstallCard />);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/installer");
  });

  it("stays away from a computer and from the installed app", () => {
    phone(COMPUTER);
    render(<InstallCard />);
    expect(screen.queryByRole("region")).toBeNull();
    cleanup();

    phone(IPHONE);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    render(<InstallCard />);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("is quiet for 30 days once closed", () => {
    phone(IPHONE);
    render(<InstallCard />);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("region")).toBeNull();
    cleanup();
    render(<InstallCard />);
    expect(screen.queryByRole("region")).toBeNull();

    const closedAt = Number(window.localStorage.getItem(INSTALL_CLOSED_KEY));
    const day = 24 * 60 * 60 * 1000;
    expect(installCardClosed(closedAt + 29 * day)).toBe(true);
    expect(installCardClosed(closedAt + 31 * day)).toBe(false);
  });
});

describe("the install page", () => {
  it("shows the gestures of this phone only", () => {
    phone(IPHONE);
    render(<InstallGuide />);
    expect(screen.getByRole("heading").textContent).toBe("Sur un iPhone");
    cleanup();
    phone(ANDROID);
    render(<InstallGuide />);
    expect(screen.getByRole("heading").textContent).toBe(
      "Sur un téléphone Android",
    );
  });

  it("shows both on a computer", () => {
    phone(COMPUTER);
    render(<InstallGuide />);
    expect(screen.getAllByRole("heading")).toHaveLength(2);
  });
});
