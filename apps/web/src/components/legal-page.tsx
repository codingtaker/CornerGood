import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { getUi } from "@/lib/lang";
import { LEGAL_PAGES, legalVersionLabel, type Publisher } from "@/lib/legal";

/**
 * The frame of a legal page: short sections, plain words, the date of the
 * version, and links to the two other pages. The text is in French, the
 * version that applies; an English visitor is told so.
 */
export async function LegalPage({
  title,
  current,
  intro,
  children,
}: {
  title: string;
  current: (typeof LEGAL_PAGES)[number]["key"];
  intro: ReactNode;
  children: ReactNode;
}) {
  const ui = await getUi();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
      <PageHeader title={ui.legal.nav} />
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold text-brown">{title}</h1>
        <p className="text-sm text-muted">
          {ui.legal.updated} {legalVersionLabel()}
        </p>
        {ui.legal.frenchOnly && (
          <p lang="en" className="text-sm text-muted">
            {ui.legal.frenchOnly}
          </p>
        )}
        <div lang="fr" className="text-base">
          {intro}
        </div>
      </div>
      <div lang="fr" className="flex flex-col gap-5">
        {children}
      </div>
      <LegalLinks current={current} />
    </main>
  );
}

/** One numbered part of a legal page. */
export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold text-brown">{title}</h2>
      <div className="flex flex-col gap-2 leading-relaxed [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1">
        {children}
      </div>
    </section>
  );
}

/** Links to the legal pages; the current one is left out. */
export async function LegalLinks({
  current,
}: {
  current?: (typeof LEGAL_PAGES)[number]["key"];
}) {
  const ui = await getUi();
  return (
    <nav aria-label={ui.legal.nav}>
      <ul className="flex flex-wrap justify-center gap-x-3 text-xs">
        {LEGAL_PAGES.filter((page) => page.key !== current).map((page) => (
          <li key={page.key}>
            <Link
              href={page.href}
              className="inline-flex min-h-10 items-center text-muted underline underline-offset-2 hover:text-brown"
            >
              {ui.legal[page.key]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** How to reach the publisher, or a plain note while it is not set. */
export function PublisherContact({ publisher }: { publisher: Publisher }) {
  if (!publisher.email && !publisher.phone) {
    return (
      <p>
        Les coordonnées de contact seront indiquées ici à la mise en ligne du
        service.
      </p>
    );
  }
  return (
    <ul>
      {publisher.email && (
        <li>
          E-mail :{" "}
          <a
            href={`mailto:${publisher.email}`}
            className="text-accent underline"
          >
            {publisher.email}
          </a>
        </li>
      )}
      {publisher.phone && (
        <li>
          Téléphone ou WhatsApp :{" "}
          <a
            href={`tel:${publisher.phone.replace(/[^\d+]/g, "")}`}
            className="text-accent underline"
          >
            {publisher.phone}
          </a>
        </li>
      )}
    </ul>
  );
}
