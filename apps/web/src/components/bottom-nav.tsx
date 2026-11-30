"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { useUi } from "@/components/lang-provider";

type Section = "home" | "explore" | "map" | "profile";

const ITEMS: { section: Section; href: string; icon: IconName }[] = [
  { section: "home", href: "/", icon: "home" },
  { section: "explore", href: "/recherche", icon: "compass" },
  { section: "map", href: "/recherche?vue=carte", icon: "map" },
  // Visitors need no account; the profile is the professionals' space.
  { section: "profile", href: "/pro", icon: "user" },
];

/** Which item a page belongs to. */
export function currentSection(
  pathname: string,
  view: string | null,
): Section | null {
  if (pathname === "/") return "home";
  if (pathname === "/recherche") return view === "carte" ? "map" : "explore";
  if (pathname.startsWith("/fiches/")) return "explore";
  if (pathname.startsWith("/pro") || pathname === "/connexion")
    return "profile";
  return null;
}

/**
 * Four large items in a floating bar at the bottom of the screen, each an
 * icon with its word; the current one in an orange pill. Always in reach of
 * the thumb.
 */
export function BottomNav() {
  const ui = useUi();
  const pathname = usePathname();
  const view = useSearchParams().get("vue");
  const current = currentSection(pathname, view);
  return (
    <nav
      aria-label={ui.nav.label}
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <ul className="mx-auto flex max-w-md items-center gap-1 rounded-[1.75rem] bg-surface p-2 shadow-[0_8px_30px_-8px_rgb(84_43_28/0.3)]">
        {ITEMS.map((item) => {
          const active = item.section === current;
          return (
            <li key={item.section} className={active ? "flex-[1.6]" : "flex-1"}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center rounded-2xl text-xs font-semibold ${
                  active
                    ? "gap-2 bg-brand/15 px-3 text-sm text-accent"
                    : "flex-col gap-0.5 text-muted"
                }`}
              >
                <Icon name={item.icon} size={24} />
                {ui.nav[item.section]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
