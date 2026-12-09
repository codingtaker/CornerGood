import Link from "next/link";
import type { ReactNode } from "react";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { AdminNav } from "./admin-nav";

const ROLE_LABELS: Record<string, [string, string]> = {
  ADMIN: ["Administrateur", "Administrator"],
  MODERATOR: ["Modérateur", "Moderator"],
};

/**
 * The frame of the back-office, used on a computer as well as a phone: a bar
 * with the menu and the person signed in, then a wide page. Each page checks
 * the session itself; the bar only shows to the team.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  const t = await getT();
  const staff = user && ADMIN_ROLES.includes(user.role) ? user : null;
  return (
    <div className="min-h-dvh">
      {staff && (
        <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur print:hidden">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/admin" className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/logo.webp"
                alt="CornerGood"
                width={480}
                height={346}
                className="logo-plate h-auto w-12"
              />
              <span className="text-sm font-semibold text-brown">
                Back-office
              </span>
            </Link>
            <div className="order-last w-full md:order-none md:w-auto md:min-w-0 md:flex-1">
              <AdminNav role={staff.role} />
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span className="hidden text-right leading-tight sm:block">
                <span className="block text-sm font-medium text-brown">
                  {staff.fullName}
                </span>
                <span className="block text-xs text-muted">
                  {ROLE_LABELS[staff.role]
                    ? t(...ROLE_LABELS[staff.role])
                    : staff.role}
                </span>
              </span>
              <SignOutButton />
            </div>
          </div>
        </header>
      )}
      {children}
    </div>
  );
}
