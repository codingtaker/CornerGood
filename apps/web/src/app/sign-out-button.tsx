"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";

/**
 * Signs out. As a « row », it is the last line of the pro space's account
 * menu, in red, away from the bell it used to sit beside (ADR-113).
 */
export function SignOutButton({ row = false }: { row?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const t = useT();

  async function signOut() {
    setPending(true);
    await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/connexion");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className={
        row
          ? "flex min-h-12 w-full items-center gap-3 px-4 text-left font-medium text-danger"
          : "btn-secondary"
      }
    >
      {row && <Icon name="logout" size={20} />}
      {t("Se déconnecter", "Sign out")}
    </button>
  );
}
