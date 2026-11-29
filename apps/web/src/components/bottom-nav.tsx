"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { ui } from "@/lib/ui-text";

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
 * Four large items at the bottom of the screen, each an icon with its word;
 * the current one in orange. Always in reach of the thumb.
 */
export function BottomNav() {
  const pathname = usePathname();
  const view = useSearchParams().get("vue");
  const current = currentSection(pathname, view);
  return (
    <nav
      aria-label={ui.nav.label}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-foreground/10 bg-white pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map((item) => {
          const active = item.section === current;
          return (
            <li key={item.section}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  active ? "text-accent" : "text-brown/70"
                }`}
              >
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand/15" : ""}`}
                >
                  <Icon name={item.icon} size={24} />
                </span>
                {ui.nav[item.section]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
