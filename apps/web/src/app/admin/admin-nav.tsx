"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "@/components/icon";
import { useT } from "@/components/lang-provider";

interface Section {
  href: string;
  label: [string, string];
  icon: IconName;
  /** Shown to the administrator only (the API refuses the others). */
  adminOnly?: true;
}

/** Always in sight, at the top (ADR-093): the day's work and the account. */
export const TOP_LINKS: Section[] = [
  { href: "/admin", label: ["Tableau de bord", "Dashboard"], icon: "home" },
  {
    href: "/admin/moderation",
    label: ["Fiches à examiner", "Listings to review"],
    icon: "store",
  },
  {
    href: "/pro/compte",
    label: ["Mon compte", "My account"],
    icon: "user",
  },
];

/** The other sections, in the side menu. */
export const SIDE_LINKS: Section[] = [
  {
    href: "/admin/fiches",
    label: ["Toutes les fiches", "All listings"],
    icon: "list",
  },
  {
    href: "/admin/signalements",
    label: ["Signalements", "Reports"],
    icon: "flag",
  },
  {
    href: "/admin/evaluation",
    label: ["Évaluation H4", "H4 evaluation"],
    icon: "search",
  },
  {
    href: "/admin/statistiques",
    label: ["Statistiques", "Statistics"],
    icon: "sliders",
  },
  {
    href: "/admin/semaine",
    label: ["Cette semaine", "This week"],
    icon: "sun",
    adminOnly: true,
  },
  {
    href: "/admin/annonces",
    label: ["Notifications", "Notifications"],
    icon: "bell",
    adminOnly: true,
  },
  {
    href: "/admin/catalogue",
    label: ["Catalogue", "Catalogue"],
    icon: "grid",
  },
  {
    href: "/admin/affiche",
    label: ["Affiche", "Poster"],
    icon: "photo",
  },
  {
    href: "/admin/comptes",
    label: ["Comptes", "Accounts"],
    icon: "phone",
    adminOnly: true,
  },
  {
    href: "/admin/equipe",
    label: ["Équipe", "Team"],
    icon: "users",
    adminOnly: true,
  },
];

/** The section a back-office address belongs to. */
export function adminSection(pathname: string): string {
  // The list itself; a listing opened from it stays under the queue.
  if (pathname === "/admin/fiches") return "/admin/fiches";
  if (pathname.startsWith("/admin/fiches")) return "/admin/moderation";
  if (pathname.startsWith("/admin/moderation")) return "/admin/moderation";
  if (pathname.startsWith("/admin/signalements")) return "/admin/signalements";
  if (pathname.startsWith("/admin/evaluation")) return "/admin/evaluation";
  if (pathname.startsWith("/admin/equipe")) return "/admin/equipe";
  if (pathname.startsWith("/admin/comptes")) return "/admin/comptes";
  if (pathname.startsWith("/admin/catalogue")) return "/admin/catalogue";
  if (pathname.startsWith("/admin/affiche")) return "/admin/affiche";
  if (pathname.startsWith("/admin/semaine")) return "/admin/semaine";
  if (pathname.startsWith("/admin/statistiques")) return "/admin/statistiques";
  return "/admin";
}

/** Whether the side menu is reduced to its icons, on this computer only. */
export const SIDE_MENU_KEY = "cornergood-admin-menu";
const SIDE_MENU_EVENT = "cornergood-admin-menu";

function sideMenuReduced(): boolean {
  try {
    return window.localStorage.getItem(SIDE_MENU_KEY) === "reduced";
  } catch {
    return false;
  }
}

function onSideMenuChange(listener: () => void): () => void {
  window.addEventListener(SIDE_MENU_EVENT, listener);
  return () => window.removeEventListener(SIDE_MENU_EVENT, listener);
}

function SideLinks({
  role,
  current,
  reduced = false,
}: {
  role: string;
  current: string;
  reduced?: boolean;
}) {
  const t = useT();
  return (
    <ul className="flex flex-col gap-1">
      {SIDE_LINKS.filter((link) => !link.adminOnly || role === "ADMIN").map(
        (link) => {
          const active = link.href === current;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                title={reduced ? t(...link.label) : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-lg text-sm font-medium whitespace-nowrap ${
                  reduced ? "justify-center" : "px-3"
                } ${
                  active
                    ? "bg-cream text-accent"
                    : "text-muted hover:bg-foreground/5 hover:text-brown"
                }`}
              >
                <Icon name={link.icon} size={20} className="shrink-0" />
                <span className={reduced ? "sr-only" : undefined}>
                  {t(...link.label)}
                </span>
              </Link>
            </li>
          );
        },
      )}
    </ul>
  );
}

/** The side menu on a phone: a panel over the page, until a choice is made. */
function Drawer({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeHandler = useRef(onClose);
  useEffect(() => {
    closeHandler.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeHandler.current();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 md:hidden print:hidden"
      onClick={(event) => {
        // Outside the panel, or on a link of it.
        const target = event.target as HTMLElement;
        if (target === event.currentTarget || target.closest("a")) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Autres sections", "Other sections")}
        className="flex h-full w-72 max-w-[85vw] flex-col gap-2 overflow-y-auto border-r border-line bg-surface p-3"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={t("Fermer le menu", "Close the menu")}
          className="flex h-11 w-11 items-center justify-center self-end rounded-full text-brown hover:bg-brand/10"
        >
          <Icon name="close" size={22} />
        </button>
        {children}
      </div>
    </div>
  );
}

/**
 * The frame of the back-office (ADR-093): a bar with three links, and a menu
 * on the left for the other sections. On a computer the menu can be reduced
 * to its icons, and stays so; on a phone a button opens it over the page.
 */
export function AdminFrame({
  role,
  brand,
  person,
  children,
}: {
  role: string;
  /** The logo, on the left of the bar. */
  brand: ReactNode;
  /** Who is signed in, and signing out. */
  person: ReactNode;
  children: ReactNode;
}) {
  const current = adminSection(usePathname());
  const t = useT();
  const reduced = useSyncExternalStore(
    onSideMenuChange,
    sideMenuReduced,
    () => false,
  );
  const [open, setOpen] = useState(false);

  function toggleReduced() {
    try {
      window.localStorage.setItem(SIDE_MENU_KEY, reduced ? "open" : "reduced");
    } catch {
      // Blocked storage: the menu stays open.
    }
    window.dispatchEvent(new Event(SIDE_MENU_EVENT));
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface print:hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:h-20 md:flex-nowrap md:py-0">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t("Ouvrir le menu", "Open the menu")}
            aria-haspopup="dialog"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-brown hover:bg-foreground/5 md:hidden"
          >
            <Icon name="menu" size={22} />
          </button>
          {brand}
          <nav
            aria-label="Back-office"
            className="order-last w-full md:order-none md:ml-4 md:w-auto"
          >
            <ul className="grid grid-cols-3 gap-1 md:flex">
              {TOP_LINKS.map((link) => {
                const active = link.href === current;
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-center text-xs font-medium md:flex-row md:gap-2 md:px-3 md:text-sm md:whitespace-nowrap ${
                        active
                          ? "bg-cream text-accent"
                          : "text-muted hover:bg-foreground/5 hover:text-brown"
                      }`}
                    >
                      <Icon name={link.icon} size={18} className="shrink-0" />
                      {t(...link.label)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-3">{person}</div>
        </div>
      </header>
      <div className="flex">
        <aside
          className={`sticky top-20 hidden h-[calc(100dvh-5rem)] shrink-0 flex-col justify-between gap-4 overflow-y-auto border-r border-line bg-surface p-3 md:flex print:hidden ${
            reduced ? "w-[4.5rem]" : "w-60"
          }`}
        >
          <nav aria-label={t("Autres sections", "Other sections")}>
            <SideLinks role={role} current={current} reduced={reduced} />
          </nav>
          <button
            type="button"
            onClick={toggleReduced}
            aria-expanded={!reduced}
            aria-label={
              reduced
                ? t("Agrandir le menu", "Expand the menu")
                : t("Réduire le menu", "Reduce the menu")
            }
            title={
              reduced ? t("Agrandir le menu", "Expand the menu") : undefined
            }
            className={`flex min-h-11 items-center gap-3 rounded-lg text-sm font-medium whitespace-nowrap text-muted hover:bg-foreground/5 hover:text-brown ${
              reduced ? "justify-center" : "px-3"
            }`}
          >
            <Icon
              name={reduced ? "arrowRight" : "arrowLeft"}
              size={20}
              className="shrink-0"
            />
            {!reduced && t("Réduire le menu", "Reduce the menu")}
          </button>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {open && (
        <Drawer onClose={() => setOpen(false)}>
          <nav aria-label={t("Autres sections", "Other sections")}>
            <SideLinks role={role} current={current} />
          </nav>
        </Drawer>
      )}
    </>
  );
}
