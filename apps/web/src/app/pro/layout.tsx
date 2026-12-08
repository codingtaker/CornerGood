import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

/**
 * The professional space waits for the consent (ADR-089): an account created
 * by the team, or one that accepted an older version of the conditions,
 * accepts them first. The API refuses the professional's changes until then.
 * Without a session, each page sends to the sign-in itself.
 */
export default async function ProLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (user?.termsPending) redirect("/accepter-les-conditions");
  return children;
}
