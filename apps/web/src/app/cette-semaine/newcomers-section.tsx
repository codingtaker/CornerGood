import { AutoCarousel } from "@/components/auto-carousel";
import { CompactCard } from "@/components/compact-card";
import type { SearchResult } from "@/lib/search";
import { translator } from "@/lib/ui-text";

/**
 * The newcomers of the week (ADR-107): the ten last published in the past
 * seven days, as the API sends them, newest first, in a carousel that slides
 * by itself, small cards two and a half in view (ADR-112). A busy week of
 * fifty newcomers stays one row high.
 */
export function NewcomersSection({
  newcomers,
  lang,
}: {
  newcomers: SearchResult[];
  lang: "fr" | "en";
}) {
  const t = translator(lang);
  return (
    <section
      className="flex scroll-mt-4 flex-col gap-3"
      aria-labelledby="nouveaux-venus"
    >
      <h2 id="nouveaux-venus" className="scroll-mt-4 text-lg font-semibold">
        {t("Nouveaux venus", "Newcomers")}
      </h2>
      <p className="text-sm text-muted">
        {t(
          "Les derniers publiés sur CornerGood ces 7 derniers jours.",
          "The latest published on CornerGood in the last 7 days.",
        )}
      </p>
      <AutoCarousel
        label={t("Nouveaux venus", "Newcomers")}
        slides={newcomers.map((card) => (
          <CompactCard key={card.slug} result={card} />
        ))}
        itemWidth="w-[42%]"
      />
    </section>
  );
}
