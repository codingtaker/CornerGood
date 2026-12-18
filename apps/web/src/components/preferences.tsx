"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import {
  applyTheme,
  readTheme,
  THEME_EVENT,
  THEME_KEY,
  type ThemeChoice,
} from "@/lib/theme";
import { LANG_COOKIE, type Lang } from "@/lib/ui-text";

/** A year: the choice is remembered on this phone. */
const ONE_YEAR_S = 365 * 24 * 60 * 60;

function subscribeTheme(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) onChange();
  };
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Saves the language and has the server write the page again in it. */
export function chooseLanguage(lang: Lang): void {
  document.cookie = `${LANG_COOKIE}=${lang}; path=/; max-age=${ONE_YEAR_S}; samesite=lax`;
}

/**
 * "Réglages": a round icon button, beside the bell (ADR-109), that opens a panel with the language (Français,
 * English) and the theme (light, dark, or the phone's), each a large
 * button with its icon and its word. A choice applies at once.
 */
export function Preferences() {
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system");
  const close = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) close.current?.focus();
  }, [open]);

  const languages: { lang: Lang; label: string }[] = [
    // Each language named in itself, so anyone finds theirs.
    { lang: "fr", label: "Français" },
    { lang: "en", label: "English" },
  ];
  const themes: { choice: ThemeChoice; icon: IconName; label: string }[] = [
    { choice: "light", icon: "sun", label: ui.prefs.light },
    { choice: "dark", icon: "moon", label: ui.prefs.dark },
    { choice: "system", icon: "device", label: ui.prefs.system },
  ];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        title={ui.prefs.button}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-brown shadow-soft"
      >
        <Icon name="sliders" size={20} />
        <span className="sr-only">{ui.prefs.button}</span>
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="preferences-title"
            className="flex w-full max-w-md flex-col gap-5 rounded-t-[2rem] bg-surface px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-soft"
          >
            <div className="flex items-center justify-between">
              <h2 id="preferences-title" className="text-lg font-semibold">
                {ui.prefs.title}
              </h2>
              <button
                ref={close}
                type="button"
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center gap-1 rounded-full px-3 font-medium text-brown"
              >
                {ui.prefs.close}
                <Icon name="close" size={20} />
              </button>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 flex items-center gap-2 font-medium">
                <Icon name="globe" size={20} className="text-accent" />
                {ui.prefs.language}
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {languages.map(({ lang, label }) => (
                  <Choice
                    key={lang}
                    label={label}
                    lang={lang}
                    pressed={ui.lang === lang}
                    onClick={() => {
                      if (lang === ui.lang) return;
                      chooseLanguage(lang);
                      // The whole page again, written by the server in it.
                      window.location.reload();
                    }}
                  />
                ))}
              </div>
            </fieldset>

            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 flex items-center gap-2 font-medium">
                <Icon name="sun" size={20} className="text-accent" />
                {ui.prefs.theme}
              </legend>
              <div className="grid grid-cols-3 gap-2">
                {themes.map(({ choice, icon, label }) => (
                  <Choice
                    key={choice}
                    icon={icon}
                    label={label}
                    pressed={theme === choice}
                    onClick={() => applyTheme(choice)}
                  />
                ))}
              </div>
              <p className="text-sm text-muted">{ui.prefs.systemHint}</p>
            </fieldset>
          </div>
        </div>
      )}
    </>
  );
}

function Choice({
  icon,
  label,
  lang,
  pressed,
  onClick,
}: {
  icon?: IconName;
  label: string;
  lang?: Lang;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 text-sm font-medium ${
        pressed
          ? "border-accent bg-accent text-on-accent"
          : "border-line bg-background text-brown"
      }`}
    >
      {icon && <Icon name={icon} size={24} />}
      {label}
    </button>
  );
}
