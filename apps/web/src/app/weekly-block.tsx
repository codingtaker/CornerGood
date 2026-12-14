import Link from "next/link";
import { Icon } from "@/components/icon";
import { translator } from "@/lib/ui-text";
import { hasContent, weekLabel, type WeeklyPage } from "@/lib/weekly";

/**
 * « Cette semaine » at the top of the home page (ADR-106): one light line of
 * text, no image, toward the page. Nothing when the week has nothing.
 */
export function WeeklyBlock({
  page,
  lang,
}: {
  page: WeeklyPage | null;
  lang: "fr" | "en";
}) {
  if (!page || !hasContent(page)) return null;
  const t = translator(lang);
  const parts: string[] = [];
  const discoveries = page.edition?.discoveries.length ?? 0;
  const news = page.edition?.news.length ?? 0;
  if (discoveries > 0) {
    parts.push(t(`${discoveries} à découvrir`, `${discoveries} to discover`));
  }
  if (news > 0) {
    parts.push(
      t(
        `${news} actualité${news > 1 ? "s" : ""}`,
        `${news} news item${news > 1 ? "s" : ""}`,
      ),
    );
  }
  if (page.newcomers.length > 0) {
    const n = page.newcomers.length;
    parts.push(
      t(
        `${n} nouveau${n > 1 ? "x" : ""} venu${n > 1 ? "s" : ""}`,
        `${n} newcomer${n > 1 ? "s" : ""}`,
      ),
    );
  }
  return (
    <Link
      href="/cette-semaine"
      className="card flex items-center gap-3 border-accent/40 py-3"
    >
      <Icon name="sun" size={22} className="shrink-0 text-accent" />
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold text-brown">
          {t("Cette semaine", "This week")}
          <span className="font-normal text-muted">
            {" · "}
            {weekLabel(page.week, lang)}
          </span>
        </span>
        <span className="text-sm text-muted">{parts.join(" · ")}</span>
      </span>
      <Icon name="route" size={18} className="ml-auto shrink-0 text-muted" />
    </Link>
  );
}
