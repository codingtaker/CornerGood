"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import { useT } from "@/components/lang-provider";
import { Preferences } from "@/components/preferences";

/**
 * The top of an inner page: a round back button, the title in the middle,
 * on the right the settings (language, theme) or another action. The back
 * button goes to a
 * fixed page, not the browser history, so it works from a shared link too.
 */
export function PageHeader({
  title,
  backHref = "/",
  backLabel,
  action,
}: {
  title: string;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
}) {
  const t = useT();
  return (
    <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
      <Link
        href={backHref}
        aria-label={backLabel ?? t("Retour", "Back")}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-brown"
      >
        <Icon name="arrowLeft" size={20} />
      </Link>
      <p className="truncate text-center font-semibold text-brown">{title}</p>
      <div className="flex justify-end">{action ?? <Preferences />}</div>
    </header>
  );
}

/** A section title with an optional "Tout voir" link on the right. */
export function SectionTitle({
  title,
  moreHref,
  moreLabel,
}: {
  title: string;
  moreHref?: string;
  moreLabel?: string;
}) {
  const t = useT();
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {moreHref && (
        <Link
          href={moreHref}
          className="flex min-h-10 items-center gap-1 text-sm font-medium text-accent"
        >
          {moreLabel ?? t("Tout voir", "See all")}
          <Icon name="arrowRight" size={16} />
        </Link>
      )}
    </div>
  );
}
