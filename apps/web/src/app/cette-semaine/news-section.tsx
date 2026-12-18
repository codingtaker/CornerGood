import Link from "next/link";
import { Icon } from "@/components/icon";
import { translator } from "@/lib/ui-text";
import { newsHref, newsPhotoUrl, type WeeklyNews } from "@/lib/weekly";

/** How many news items the carousel « À la une » shows; the rest are listed. */
export const FEATURED = 3;

/** The photo of a news item, or a warm block with a newspaper when it has none. */
export function NewsCover({
  news,
  className,
  iconSize = 40,
}: {
  news: WeeklyNews;
  className: string;
  iconSize?: number;
}) {
  if (news.photoId) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={newsPhotoUrl(news.photoId)}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${className} bg-cream object-cover`}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`${className} flex items-center justify-center bg-deep text-on-deep`}
    >
      <Icon name="news" size={iconSize} className="opacity-60" />
    </div>
  );
}

/**
 * The news of the week (ADR-107), laid out like a news site: the first ones
 * in a carousel of large cards, the others in a list with a thumbnail. Each
 * opens its own page; a carousel scrolls with the finger, no script.
 */
export function NewsSection({
  news,
  lang,
}: {
  news: WeeklyNews[];
  lang: "fr" | "en";
}) {
  const t = translator(lang);
  const featured = news.slice(0, FEATURED);
  const others = news.slice(FEATURED);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="actualites">
      <h2 id="actualites" className="text-lg font-semibold">
        {t("Actualités", "News")}
      </h2>
      <ul
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none]"
        aria-label={t("À la une", "Top stories")}
      >
        {featured.map((item, index) => (
          <li
            key={index}
            className={`shrink-0 snap-start ${featured.length > 1 ? "w-[85%]" : "w-full"}`}
          >
            <Link
              href={newsHref(index + 1)}
              className="relative block overflow-hidden rounded-2xl"
            >
              <NewsCover news={item} className="aspect-[4/3] w-full" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 text-white">
                <span className="self-start rounded-full bg-brand px-2 py-0.5 text-xs font-semibold uppercase">
                  {index === 0
                    ? t("À la une", "Top story")
                    : (item.section ?? t("Actualité", "News"))}
                </span>
                <span className="text-lg leading-snug font-semibold">
                  {item.title}
                </span>
                <span className="text-xs text-white/85">
                  {item.sourceLabel}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {others.length > 0 && (
        <>
          <h3 className="mt-2 font-semibold text-brown">
            {t("Plus d'actualités", "More news")}
          </h3>
          <ul className="flex flex-col divide-y divide-line">
            {others.map((item, index) => (
              <li key={index}>
                <Link
                  href={newsHref(FEATURED + index + 1)}
                  className="flex items-center gap-3 py-3"
                >
                  <NewsCover
                    news={item}
                    className="h-16 w-16 shrink-0 rounded-xl"
                    iconSize={24}
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    {item.section && (
                      <span className="text-xs font-semibold text-accent uppercase">
                        {item.section}
                      </span>
                    )}
                    <span className="leading-snug font-semibold">
                      {item.title}
                    </span>
                    <span className="text-xs text-muted">
                      {item.sourceLabel}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
