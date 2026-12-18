import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { siteUrl } from "@/lib/seo";
import { translator } from "@/lib/ui-text";
import {
  newsHref,
  newsPhotoUrl,
  type WeeklyNews,
  type WeeklyPage,
} from "@/lib/weekly";
import { loadWeekly } from "@/lib/weekly-server";
import { NewsCover } from "../../news-section";

type Params = { params: Promise<{ position: string }> };

/** The news item at a position of the published week, or null. */
function pick(
  page: WeeklyPage | null,
  position: string,
): { news: WeeklyNews; index: number; all: WeeklyNews[] } | null {
  if (!/^[1-9]$/.test(position)) return null;
  const all = page?.edition?.news ?? [];
  const index = Number(position) - 1;
  const news = all[index];
  return news ? { news, index, all } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { position } = await params;
  const t = translator((await getUi()).lang);
  const found = pick(await loadWeekly(), position);
  if (!found)
    return { title: t("Actualité · CornerGood", "News · CornerGood") };
  const { news } = found;
  const title = `${news.title} · CornerGood`;
  return {
    title,
    description: news.body ?? undefined,
    alternates: { canonical: `${siteUrl()}${newsHref(found.index + 1)}` },
    openGraph: {
      title,
      description: news.body ?? undefined,
      type: "article",
      images: news.photoId
        ? [`${siteUrl()}${newsPhotoUrl(news.photoId)}`]
        : undefined,
    },
  };
}

/**
 * One news item of « Cette semaine » (ADR-107), like an article of a news
 * site: its photo, its section, its title, a few lines, and always the way
 * to its source. The text is justified, cut by syllables in French.
 */
export default async function NewsItemPage({ params }: Params) {
  await connection();
  const { position } = await params;
  const ui = await getUi();
  const t = translator(ui.lang);
  const page = await loadWeekly();
  const found = pick(page, position);
  if (!found) notFound();
  const { news, index, all } = found;
  const published = page?.edition?.publishedAt;
  const date = published
    ? new Date(published).toLocaleDateString(
        ui.lang === "en" ? "en-GB" : "fr-FR",
        { day: "numeric", month: "long", timeZone: "UTC" },
      )
    : null;
  const others = all
    .map((item, i) => ({ item, i }))
    .filter(({ i }) => i !== index);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col pb-6">
      <div className="relative">
        <NewsCover news={news} className="aspect-[4/3] w-full" iconSize={64} />
        <Link
          href="/cette-semaine#actualites"
          aria-label={t("Retour à la semaine", "Back to the week")}
          className="absolute top-4 left-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-brown shadow"
        >
          <Icon name="arrowLeft" size={20} />
        </Link>
      </div>

      <article className="relative -mt-6 flex flex-col gap-3 rounded-t-3xl bg-surface px-5 pt-6 pb-2">
        {news.section && (
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
            {news.section}
          </p>
        )}
        <h1 className="text-2xl leading-tight font-bold text-brown">
          {news.title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span className="inline-flex items-center gap-1">
            <Icon name="news" size={16} />
            {news.sourceLabel}
          </span>
          {date && (
            <span className="inline-flex items-center gap-1">
              <Icon name="clock" size={16} />
              {date}
            </span>
          )}
        </p>
        {news.body && (
          <p className="text-justify leading-relaxed hyphens-auto">
            {news.body}
          </p>
        )}
        <a
          href={news.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="btn-primary mt-1 justify-center"
        >
          {t(
            `Lire l'article sur ${news.sourceLabel}`,
            `Read the article on ${news.sourceLabel}`,
          )}
        </a>
      </article>

      {others.length > 0 && (
        <section
          className="flex flex-col gap-1 px-5 pt-4"
          aria-labelledby="a-lire-aussi"
        >
          <h2 id="a-lire-aussi" className="font-semibold text-brown">
            {t("À lire aussi", "Read also")}
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            {others.map(({ item, i }) => (
              <li key={i}>
                <Link
                  href={newsHref(i + 1)}
                  className="flex items-center gap-3 py-3"
                >
                  <NewsCover
                    news={item}
                    className="h-14 w-14 shrink-0 rounded-xl"
                    iconSize={22}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    {item.section && (
                      <span className="text-xs font-semibold text-accent uppercase">
                        {item.section}
                      </span>
                    )}
                    <span className="text-sm leading-snug font-semibold">
                      {item.title}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
