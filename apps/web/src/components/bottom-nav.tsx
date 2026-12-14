"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Icon, type IconName } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import { isWeekEnd } from "@/lib/weekly";

type Section = "home" | "explore" | "map" | "profile";

const ITEMS: { section: Section; href: string; icon: IconName }[] = [
  { section: "home", href: "/", icon: "home" },
  { section: "explore", href: "/recherche", icon: "compass" },
  { section: "map", href: "/recherche?vue=carte", icon: "map" },
  // Visitors need no account; the profile is the professionals' space.
  { section: "profile", href: "/pro", icon: "user" },
];

/** The day changes no more than the page; nothing to listen to. */
const noChange = () => () => {};

/** Which item a page belongs to. */
export function currentSection(
  pathname: string,
  view: string | null,
): Section | null {
  if (pathname === "/") return "home";
  if (pathname === "/recherche") return view === "carte" ? "map" : "explore";
  if (pathname.startsWith("/fiches/")) return "explore";
  if (pathname.startsWith("/pro") || ACCOUNT_PAGES.includes(pathname))
    return "profile";
  return null;
}

/** Sign-in and account pages: the "Profil" section. */
const ACCOUNT_PAGES = [
  "/connexion",
  "/inscription",
  "/mot-de-passe-oublie",
  "/compte-supprime",
];

/** Where the bar is left out: the back-office, used on a computer. */
export function showsBottomNav(pathname: string): boolean {
  return !pathname.startsWith("/admin");
}

/**
 * Four items in a bar at the bottom of the screen, each an icon with its
 * word; the current one in a soft orange pill. Always in reach of the thumb.
 */
export function BottomNav() {
  const ui = useUi();
  const pathname = usePathname();
  const view = useSearchParams().get("vue");
  const current = currentSection(pathname, view);
  // Friday to Sunday, a dot on « Accueil »: « Cette semaine » is at the
  // top of the home page (ADR-106). Read in the browser, at the day of use.
  const weekEnd = useSyncExternalStore(
    noChange,
    () => isWeekEnd(new Date()),
    () => false,
  );
  if (!showsBottomNav(pathname)) return null;
  return (
    <>
      {/* Room under the page, so the bar never hides its end. */}
      <div aria-hidden="true" className="h-24 print:hidden" />
      <nav
        aria-label={ui.nav.label}
        className="fixed inset-x-0 bottom-0 z-40 px-3 print:hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <ul className="mx-auto flex max-w-md items-center gap-1 rounded-2xl border border-line bg-surface p-1.5 shadow-[0_4px_16px_-6px_rgb(84_43_28/0.25)]">
          {ITEMS.map((item) => {
            const active = item.section === current;
            return (
              <li
                key={item.section}
                className={active ? "flex-[1.6]" : "flex-1"}
              >
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center justify-center rounded-xl text-[0.6875rem] font-medium ${
                    active
                      ? "gap-1.5 bg-brand/15 px-3 text-xs text-accent"
                      : "flex-col gap-0.5 text-muted"
                  }`}
                >
                  <span className="relative">
                    <Icon name={item.icon} size={22} />
                    {item.section === "home" && weekEnd && (
                      <span
                        data-testid="semaine"
                        className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-accent ring-2 ring-surface"
                      />
                    )}
                  </span>
                  {ui.nav[item.section]}
                  {item.section === "home" && weekEnd && (
                    <span className="sr-only">
                      {ui.lang === "en"
                        ? " (this week's page is out)"
                        : " (la page de la semaine est sortie)"}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
