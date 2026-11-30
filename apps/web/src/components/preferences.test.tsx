import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANG_COOKIE } from "@/lib/ui-text";
import { LangProvider } from "./lang-provider";
import { Preferences } from "./preferences";

const reload = vi.fn();

beforeEach(() => {
  reload.mockReset();
  vi.stubGlobal("location", { ...window.location, reload });
  document.cookie = `${LANG_COOKIE}=; max-age=0; path=/`;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

function open(lang: "fr" | "en" = "fr") {
  render(
    <LangProvider lang={lang}>
      <Preferences />
    </LangProvider>,
  );
  fireEvent.click(
    screen.getByRole("button", {
      name: lang === "fr" ? /Réglages/ : /Settings/,
    }),
  );
  return screen.getByRole("dialog");
}

describe("preferences", () => {
  it("offers both languages, each named in itself, the current one pressed", () => {
    open("fr");
    expect(
      screen
        .getByRole("button", { name: "Français" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "English" }).getAttribute("lang"),
    ).toBe("en");
  });

  it("saves English and has the page written again in it", () => {
    open("fr");
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(document.cookie).toContain(`${LANG_COOKIE}=en`);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the language is already the one in use", () => {
    open("fr");
    fireEvent.click(screen.getByRole("button", { name: "Français" }));
    expect(reload).not.toHaveBeenCalled();
  });

  it("switches the theme at once and shows which one is on", () => {
    open("fr");
    const system = screen.getByRole("button", { name: "Système" });
    expect(system.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Sombre" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(
      screen
        .getByRole("button", { name: "Sombre" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(system);
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("speaks the visitor's language", () => {
    open("en");
    expect(screen.getByRole("button", { name: "Dark" })).toBeTruthy();
    expect(screen.getByText("Follows the phone's setting.")).toBeTruthy();
  });

  it("closes with its button or Escape", () => {
    const dialog = open("fr");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Réglages/ }));
    fireEvent.click(screen.getByRole("button", { name: /Fermer/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
