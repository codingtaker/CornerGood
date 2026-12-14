import type { Metadata } from "next";
import { connection } from "next/server";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { ResultCard } from "@/components/result-card";
import { getUi } from "@/lib/lang";
import { siteUrl } from "@/lib/seo";
import { translator } from "@/lib/ui-text";
import { hasContent, weekLabel, whatsappShare } from "@/lib/weekly";
import { loadWeekly } from "@/lib/weekly-server";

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
 * « Cette semaine » (ADR-106): the discoveries and news the administrator
 * published for the week, then the listings published in the last 7 days.
 * Text first, light on a slow network; an unpublished week never shows.
 */
export default async function WeeklyPageView() {
  await connection();
  const ui = await getUi();
  const t = translator(ui.lang);
  const page = await loadWeekly();
  const edition = page?.edition ?? null;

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
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted">
              {weekLabel(page.week, ui.lang)}
            </p>
            {edition?.intro && (
              <p className="text-lg leading-snug text-brown">{edition.intro}</p>
            )}
            <a
              href={whatsappShare(`${siteUrl()}/cette-semaine`, ui.lang)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary self-start"
            >
              <Icon name="whatsapp" size={18} />
              {t("Partager sur WhatsApp", "Share on WhatsApp")}
            </a>
          </div>

          {!hasContent(page) && (
            <p className="card text-sm" role="status">
              {t(
                "Rien de neuf pour l'instant cette semaine. Revenez vendredi !",
                "Nothing new this week yet. Come back on Friday!",
              )}
            </p>
          )}

          {edition && edition.discoveries.length > 0 && (
            <section
              className="flex flex-col gap-3"
              aria-labelledby="a-decouvrir"
            >
              <h2 id="a-decouvrir" className="text-lg font-semibold">
                {t("À découvrir cette semaine", "To discover this week")}
              </h2>
              <ul className="flex flex-col gap-3">
                {edition.discoveries.map((card) => (
                  <li key={card.slug} className="flex flex-col gap-1">
                    <ResultCard result={card} />
                    {card.note && (
                      <p className="px-1 text-sm text-muted">{card.note}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {edition && edition.news.length > 0 && (
            <section
              className="flex flex-col gap-3"
              aria-labelledby="actualites"
            >
              <h2 id="actualites" className="text-lg font-semibold">
                {t("Actualités", "News")}
              </h2>
              <ul className="flex flex-col gap-3">
                {edition.news.map((item) => (
                  <li key={item.title} className="card flex flex-col gap-1">
                    <h3 className="font-semibold text-brown">{item.title}</h3>
                    {item.body && <p className="text-sm">{item.body}</p>}
                    <p className="text-xs text-muted">
                      {t("Source : ", "Source: ")}
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-accent underline"
                      >
                        {item.sourceLabel}
                      </a>
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {page.newcomers.length > 0 && (
            <section
              className="flex flex-col gap-3"
              aria-labelledby="nouveaux-venus"
            >
              <h2 id="nouveaux-venus" className="text-lg font-semibold">
                {t("Nouveaux venus", "Newcomers")}
              </h2>
              <p className="text-sm text-muted">
                {t(
                  "Publiés sur CornerGood ces 7 derniers jours.",
                  "Published on CornerGood in the last 7 days.",
                )}
              </p>
              <ul className="flex flex-col gap-3">
                {page.newcomers.map((card) => (
                  <li key={card.slug}>
                    <ResultCard result={card} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
