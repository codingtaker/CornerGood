import Link from "next/link";
import { AutoCarousel } from "@/components/auto-carousel";
import { Icon } from "@/components/icon";
import { translator } from "@/lib/ui-text";
import { weekLabel, type WeeklyPage, type WeeklySlide } from "@/lib/weekly";

const ICONS: Record<WeeklySlide["kind"], "news" | "store" | "users" | "sun"> = {
  news: "news",
  discoveries: "store",
  newcomers: "users",
  intro: "sun",
};

/** One card: the picture full size, the words on a dark veil over it. */
function SlideCard({ slide, first }: { slide: WeeklySlide; first: boolean }) {
  return (
    <Link
      href={slide.href}
      className="relative block aspect-[16/9] overflow-hidden rounded-2xl bg-cream focus-visible:ring-2 focus-visible:ring-accent"
    >
      {slide.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={slide.image}
          alt=""
          loading={first ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-brand to-accent"
        >
          <Icon
            name={ICONS[slide.kind]}
            size={120}
            className="absolute -top-3 -right-3 text-white opacity-20"
          />
        </span>
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 text-white">
        <span className="self-start rounded-full bg-brand px-2.5 py-0.5 text-xs font-semibold text-white uppercase">
          {slide.badge}
        </span>
        <span className="line-clamp-2 text-lg leading-snug font-semibold">
          {slide.title}
        </span>
        {slide.meta && (
          <span className="truncate text-xs text-white/85">{slide.meta}</span>
        )}
      </span>
    </Link>
  );
}

/**
 * « Cette semaine » at the top of the home page (ADR-107): picture cards
 * that slide by themselves, one per news item, then the listings to discover
 * and the newcomers. Left out when the week has nothing.
 */
export function WeeklyCarousel({
  page,
  slides,
  lang,
}: {
  page: WeeklyPage | null;
  slides: WeeklySlide[];
  lang: "fr" | "en";
}) {
  if (!page || slides.length === 0) return null;
  const t = translator(lang);
  return (
    <section aria-labelledby="cette-semaine" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="cette-semaine" className="text-base font-semibold">
          {t("Cette semaine", "This week")}
          <span className="font-normal text-muted">
            {" · "}
            {weekLabel(page.week, lang)}
          </span>
        </h2>
        <Link
          href="/cette-semaine"
          className="shrink-0 text-sm font-medium text-accent"
        >
          {t("Tout voir", "See all")}
        </Link>
      </div>
      <AutoCarousel
        label={t("Cette semaine", "This week")}
        slides={slides.map((slide, index) => (
          <SlideCard key={slide.key} slide={slide} first={index === 0} />
        ))}
      />
    </section>
  );
}
