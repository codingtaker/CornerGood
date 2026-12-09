"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import { useT } from "@/components/lang-provider";

const LINKS: {
  href: string;
  label: [string, string];
  icon: IconName;
  /** Shown to the administrator only (the API refuses the others). */
  adminOnly?: true;
}[] = [
  { href: "/admin", label: ["Tableau de bord", "Dashboard"], icon: "home" },
  {
    href: "/admin/moderation",
    label: ["Fiches à examiner", "Listings to review"],
    icon: "store",
  },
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
  // Read by the whole team; the administrator changes it (ADR-083).
  {
    href: "/admin/catalogue",
    label: ["Catalogue", "Catalogue"],
    icon: "list",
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
    icon: "user",
    adminOnly: true,
  },
  // Its own address, where the team's alerts arrive (ADR-082).
  {
    href: "/pro/compte",
    label: ["Mon compte", "My account"],
    icon: "mail",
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
  if (pathname.startsWith("/admin/statistiques")) return "/admin/statistiques";
  return "/admin";
}

/** The back-office menu; the current section is marked. */
export function AdminNav({ role }: { role: string }) {
  const current = adminSection(usePathname());
  const t = useT();
  return (
    <nav aria-label="Back-office" className="no-scrollbar overflow-x-auto">
      <ul className="flex gap-1">
        {LINKS.filter((link) => !link.adminOnly || role === "ADMIN").map(
          (link) => {
            const active = link.href === current;
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap ${
                    active
                      ? "bg-cream text-accent"
                      : "text-muted hover:bg-foreground/5 hover:text-brown"
                  }`}
                >
                  <Icon name={link.icon} size={18} />
                  {t(...link.label)}
                </Link>
              </li>
            );
          },
        )}
      </ul>
    </nav>
  );
}
