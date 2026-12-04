import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/icon";
import { translator, type Lang } from "@/lib/ui-text";

/*
 * Pieces shared by the back-office pages, so they all read the same way:
 * a wide page, a title with its way back, badges of one meaning per colour,
 * cards with a title, a table that turns into cards on a phone, pages.
 */

/** The page itself: wide on a computer, the usual margins on a phone. */
export function AdminPage({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 md:py-8">
      {children}
    </main>
  );
}

/** Title of a page, with the page it comes from and optional actions. */
export function PageHeading({
  back,
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  back?: { href: string; label: string };
  eyebrow?: ReactNode;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {back && (
        <Link
          href={back.href}
          className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-accent"
        >
          <Icon name="arrowLeft" size={16} />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          {eyebrow && <div className="flex flex-wrap gap-2">{eyebrow}</div>}
          <h1 className="text-2xl font-semibold break-words">{title}</h1>
          {subtitle && <div className="text-muted">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "bg-foreground/5 text-muted",
  accent: "bg-cream text-accent",
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  danger: "bg-danger-bg text-danger",
};

/** A short state: one colour, one meaning. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

/** Colours of the listing states, as the team reads them. */
export const LISTING_STATUS_TONES: Record<string, Tone> = {
  DRAFT: "neutral",
  PENDING: "warn",
  PUBLISHED: "ok",
  REJECTED: "danger",
  SUSPENDED: "danger",
  ARCHIVED: "neutral",
};

/** Colours of the report states. */
export const REPORT_STATUS_TONES: Record<string, Tone> = {
  OPEN: "danger",
  IN_REVIEW: "warn",
  RESOLVED: "ok",
  DISMISSED: "neutral",
};

/** A card with a title; `aside` sits at the right of the title. */
export function Panel({
  title,
  aside,
  tone,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  /** A coloured edge, for what needs a decision. */
  tone?: "warn" | "danger";
  children: ReactNode;
}) {
  const edge =
    tone === "danger"
      ? "border-l-4 border-l-danger"
      : tone === "warn"
        ? "border-l-4 border-l-warn"
        : "";
  return (
    <section className={`card flex flex-col gap-4 md:p-5 ${edge}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** Label and value, side by side on a computer, stacked on a phone. */
export function Facts({
  rows,
}: {
  rows: { label: string; value: ReactNode }[];
}) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[9rem_1fr]">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-sm text-muted">{row.label}</dt>
          <dd className="-mt-2 break-words sm:mt-0">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Nothing to show: said in a calm box, not an empty space. */
export function EmptyState({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-4 py-10 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ok-bg text-ok">
        <Icon name="checkCircle" size={24} />
      </span>
      <p className="font-medium text-brown">{title}</p>
      {children && <p className="text-sm text-muted">{children}</p>}
    </div>
  );
}

/** The API did not answer. */
export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice-error">
      {children}
    </p>
  );
}

/** Splits a list into pages of `size`; `page` starts at 1 and is kept in range. */
export function paginate<T>(items: T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  const start = (current - 1) * size;
  return {
    items: items.slice(start, start + size),
    page: current,
    pages,
    first: items.length === 0 ? 0 : start + 1,
    last: Math.min(start + size, items.length),
    total: items.length,
  };
}

/** "1–10 sur 23", then the previous and next pages as links. */
export function Pagination({
  page,
  pages,
  first,
  last,
  total,
  hrefFor,
  lang = "fr",
}: {
  page: number;
  pages: number;
  first: number;
  last: number;
  total: number;
  hrefFor: (page: number) => string;
  lang?: Lang;
}) {
  if (total === 0) return null;
  const t = translator(lang);
  const link =
    "inline-flex min-h-10 items-center gap-1 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-brown";
  const off = `${link} pointer-events-none opacity-40`;
  return (
    <nav
      aria-label="Pages"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted">
        {first}–{last} {t("sur", "of")} {total}
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={link} rel="prev">
            <Icon name="arrowLeft" size={16} />
            {t("Précédent", "Previous")}
          </Link>
        ) : (
          <span aria-hidden="true" className={off}>
            <Icon name="arrowLeft" size={16} />
            {t("Précédent", "Previous")}
          </span>
        )}
        <span className="px-1 text-sm text-muted">
          {t(`Page ${page} sur ${pages}`, `Page ${page} of ${pages}`)}
        </span>
        {page < pages ? (
          <Link href={hrefFor(page + 1)} className={link} rel="next">
            {t("Suivant", "Next")}
            <Icon name="arrowRight" size={16} />
          </Link>
        ) : (
          <span aria-hidden="true" className={off}>
            {t("Suivant", "Next")}
            <Icon name="arrowRight" size={16} />
          </span>
        )}
      </div>
    </nav>
  );
}
