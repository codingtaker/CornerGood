import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, getCurrentUser } from "@/lib/session";
import { SignOutButton } from "../sign-out-button";
import { AdminFrame } from "./admin-nav";

const ROLE_LABELS: Record<string, [string, string]> = {
  ADMIN: ["Administrateur", "Administrator"],
  MODERATOR: ["Modérateur", "Moderator"],
};

/**
 * The frame of the back-office, used on a computer as well as a phone. Each
 * page checks the session itself; the menus only show to the team.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  const t = await getT();
  const staff = user && ADMIN_ROLES.includes(user.role) ? user : null;
  if (!staff) return <div className="min-h-dvh">{children}</div>;
  // The secret phrase first (ADR-100); the API refuses the rest until then.
  if (staff.phrasePending) redirect("/phrase-secrete");
  return (
    <div className="min-h-dvh">
      <AdminFrame
        role={staff.role}
        brand={
          <Link href="/admin" className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logo.webp"
              alt="CornerGood"
              width={480}
              height={346}
              className="logo-plate h-auto w-12"
            />
            <span className="hidden text-sm font-semibold text-brown sm:block">
              Back-office
            </span>
          </Link>
        }
        person={
          <>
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
          </>
        }
      >
        {children}
      </AdminFrame>
    </div>
  );
}
