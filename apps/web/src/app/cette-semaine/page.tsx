import type { Metadata } from "next";
import { connection } from "next/server";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { CompactCard } from "@/components/compact-card";
import { getUi } from "@/lib/lang";
import { siteUrl } from "@/lib/seo";
import { translator } from "@/lib/ui-text";
import { hasContent, weekLabel, weekParts, whatsappShare } from "@/lib/weekly";
import { loadWeekly } from "@/lib/weekly-server";
import { NewcomersSection } from "./newcomers-section";
import { NewsSection } from "./news-section";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  const title = t("Cette semaine · CornerGood", "This week · CornerGood");
  const description = t(
    "Les acteurs à découvrir, les nouveaux venus et les actualités de la semaine dans le Grand Lomé.",
    "The actors to discover, the newcomers and the news of the week in Grand Lomé.",
  );
  return {
    title,
    description,
    alternates: { canonical: `${siteUrl()}/cette-semaine` },
    openGraph: { title, description, type: "website" },
  };
}

/**
 * « Cette semaine » (ADR-106), laid out as a short magazine (ADR-112): a
 * cover (dates, introduction, one pill per part), the news first, then the
 * discoveries and the newcomers as small cards, and the WhatsApp share at
 * the end, once read. An unpublished week never shows.
 */
export default async function WeeklyPageView() {
  await connection();
  const ui = await getUi();
  const t = translator(ui.lang);
  const page = await loadWeekly();
  const edition = page?.edition ?? null;
  const parts = page ? weekParts(page, ui.lang) : [];

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 pt-4 pb-6">
      <PageHeader title={t("Cette semaine", "This week")} backHref="/" />
      {!page ? (
        <p className="notice-error" role="alert">
          {t(
            "La page de la semaine est indisponible pour le moment.",
            "The page of the week is unavailable for now.",
          )}
        </p>
      ) : (
        <>
          {/* The cover: when, what, and a pill per part (ADR-112). */}
          <section
            aria-labelledby="couverture"
            className="flex flex-col gap-2 rounded-2xl bg-cream p-4"
          >
            <p className="text-sm font-medium text-accent">
              {weekLabel(page.week, ui.lang)}
            </p>
            <h1
              id="couverture"
              className="text-2xl leading-tight font-semibold text-brown"
            >
              {t("Cette semaine à Lomé", "This week in Lomé")}
            </h1>
            {edition?.intro && (
              <p className="text-justify leading-snug text-brown hyphens-auto">
                {edition.intro}
              </p>
            )}
            {parts.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1">
                {parts.map((part) => (
                  <li key={part.href}>
                    <a
                      href={part.href}
                      className="flex min-h-9 items-center rounded-full bg-surface px-3 text-sm font-medium text-brown shadow-soft"
                    >
                      {part.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!hasContent(page) && (
            <p className="card text-sm" role="status">
              {t(
                "Rien de neuf pour l'instant cette semaine. Revenez vendredi !",
                "Nothing new this week yet. Come back on Friday!",
              )}
            </p>
          )}

          {/* What changes most from one week to the next comes first. */}
          {edition && edition.news.length > 0 && (
            <NewsSection news={edition.news} lang={ui.lang} />
          )}

          {edition && edition.discoveries.length > 0 && (
            <section
              className="flex scroll-mt-4 flex-col gap-3"
              aria-labelledby="a-decouvrir"
            >
              <h2
                id="a-decouvrir"
                className="scroll-mt-4 text-lg font-semibold"
              >
                {t("À découvrir cette semaine", "To discover this week")}
              </h2>
              <ul className="-mx-4 flex snap-x snap-mandatory gap-3 no-scrollbar overflow-x-auto scroll-px-4 px-4 pb-2">
                {edition.discoveries.map((card) => (
                  <li key={card.slug} className="w-[42%] shrink-0 snap-start">
                    <CompactCard result={card} note={card.note} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {page.newcomers.length > 0 && (
            <NewcomersSection newcomers={page.newcomers} lang={ui.lang} />
          )}

          {/* Shared once read: the moment one wants to (ADR-112). */}
          {hasContent(page) && (
            <a
              href={whatsappShare(`${siteUrl()}/cette-semaine`, ui.lang)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-ok/40 bg-ok-bg px-4 font-semibold text-ok"
            >
              <Icon name="whatsapp" size={20} />
              {t(
                "Partager la semaine sur WhatsApp",
                "Share the week on WhatsApp",
              )}
            </a>
          )}
        </>
      )}
    </main>
  );
}
