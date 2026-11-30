import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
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
  backLabel = "Retour",
  action,
}: {
  title: string;
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
}) {
  return (
    <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
      <Link
        href={backHref}
        aria-label={backLabel}
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface text-brown shadow-soft"
      >
        <Icon name="arrowLeft" size={22} />
      </Link>
      <p className="truncate text-center text-lg font-bold text-brown">
        {title}
      </p>
      <div className="flex justify-end">{action ?? <Preferences />}</div>
    </header>
  );
}

/** A section title with an optional "Tout voir" link on the right. */
export function SectionTitle({
  title,
  moreHref,
  moreLabel = "Tout voir",
}: {
  title: string;
  moreHref?: string;
  moreLabel?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-xl font-bold">{title}</h2>
      {moreHref && (
        <Link
          href={moreHref}
          className="flex min-h-10 items-center gap-1 text-sm font-semibold text-accent"
        >
          {moreLabel}
          <Icon name="arrowRight" size={16} />
        </Link>
      )}
    </div>
  );
}
