import Link from "next/link";
import { AutoCarousel } from "@/components/auto-carousel";
import { Icon } from "@/components/icon";
import { translator } from "@/lib/ui-text";
import { newsHref, newsPhotoUrl, type WeeklyNews } from "@/lib/weekly";

/** The photo of a news item, or the orange of the brand with a newspaper. */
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
      className={`${className} flex items-center justify-center bg-gradient-to-br from-brand to-accent text-white`}
    >
      <Icon name="news" size={iconSize} className="opacity-60" />
    </div>
  );
}

/**
 * The news of the week (ADR-107), laid out like a news site: all of them
 * in a carousel of large cards that slides by itself (five at most, the limit
 * of a week), each opening its own page.
 */
export function NewsSection({
  news,
  lang,
}: {
  news: WeeklyNews[];
  lang: "fr" | "en";
}) {
  const t = translator(lang);

  return (
    <section
      className="flex scroll-mt-4 flex-col gap-3"
      aria-labelledby="actualites"
    >
      <h2 id="actualites" className="scroll-mt-4 text-lg font-semibold">
        {t("Actualités", "News")}
      </h2>
      <AutoCarousel
        label={t("À la une", "Top stories")}
        slides={news.map((item, index) => (
          <Link
            key={index}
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
              <span className="text-xs text-white/85">{item.sourceLabel}</span>
            </span>
          </Link>
        ))}
      />
    </section>
  );
}
