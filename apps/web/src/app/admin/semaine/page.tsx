import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUi } from "@/lib/lang";
import { apiFetch, getCurrentUser } from "@/lib/session";
import { translator } from "@/lib/ui-text";
import type { WeeklyEdition } from "@/lib/weekly";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Unavailable } from "../admin-ui";
import { WeeklyEditor } from "./weekly-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Cette semaine · CornerGood", "This week · CornerGood") };
}

/** A Monday, "YYYY-MM-DD", moved by a number of weeks. */
function shift(monday: string, weeks: number): string {
  const date = new Date(`${monday}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

/**
 * The administrator writes « Cette semaine » (ADR-106): up to five published
 * listings to discover and five news items, each with its source. Nothing
 * shows to visitors until it is published.
 */
export default async function WeeklyAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/semaine");
  if (user.role !== "ADMIN") return <AccessDenied />;
  const t = translator((await getUi()).lang);
  const title = t("Cette semaine", "This week");

  let week = (await searchParams).semaine ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) {
    const current = await apiFetch("/admin/weekly");
    week = current.ok
      ? ((await current.json()) as { weekStart: string }).weekStart
      : "";
  }
  const response = week
    ? await apiFetch(`/admin/weekly/${encodeURIComponent(week)}`)
    : null;
  if (!response?.ok) {
    return (
      <AdminPage>
        <PageHeading title={title} />
        <Unavailable>
          {t(
            "La page de la semaine est indisponible pour le moment.",
            "The page of the week is unavailable for now.",
          )}
        </Unavailable>
      </AdminPage>
    );
  }
  const { edition } = (await response.json()) as { edition: WeeklyEdition };

  return (
    <AdminPage>
      <PageHeading
        title={title}
        subtitle={t(
          "Des fiches publiées à découvrir et des actualités avec leur source. Les visiteurs ne voient la semaine qu'une fois publiée ; les nouveaux venus s'ajoutent tout seuls.",
          "Published listings to discover and news with their source. Visitors see the week only once published; newcomers are added by themselves.",
        )}
      />
      <WeeklyEditor
        key={edition.weekStart}
        edition={edition}
        previous={shift(edition.weekStart, -1)}
        next={shift(edition.weekStart, 1)}
      />
    </AdminPage>
  );
}
