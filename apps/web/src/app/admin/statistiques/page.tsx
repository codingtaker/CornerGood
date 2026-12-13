import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { REASON_LABELS, REASON_LABELS_EN } from "@/lib/reports";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { categoryName, translator } from "@/lib/ui-text";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Panel, Unavailable } from "../admin-ui";
import { BarList, Figure, WeekBars } from "./charts";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Statistiques · CornerGood", "Statistics · CornerGood") };
}

interface Count {
  key: string;
  label: string;
  count: number;
}

interface Statistics {
  period: { key: string; from: string | null; to: string };
  inventory: {
    byStatus: Record<string, number>;
    publishedByCategory: Count[];
    publishedByCommune: Count[];
  };
  growth: { week: string; signups: number; published: number }[];
  moderation: {
    decisions: { approved: number; rejected: number; changesRequested: number };
    medianHours: number | null;
    measured: number;
    reportsByReason: Record<string, number>;
    reportsByStatus: Record<string, number>;
  };
  creation: { assisted: number; byProfessional: number };
}

const PERIODS: { key: string; label: [string, string] }[] = [
  { key: "30", label: ["30 jours", "30 days"] },
  { key: "90", label: ["90 jours", "90 days"] },
  { key: "all", label: ["Depuis le début", "All time"] },
];

/** "n (42 %)" of a total; just n when the total is 0. */
function share(n: number, total: number, lang: string): string {
  if (total === 0) return String(n);
  const percent = Math.round((n / total) * 100);
  return lang === "en" ? `${n} (${percent}%)` : `${n} (${percent} %)`;
}

/**
 * Figures of the back-office (ADR-079): the inventory of today, then for the
 * period chosen the growth, the moderation and the assisted creation. Counts
 * only; the same figures download as a CSV for the dissertation.
 */
export default async function StatisticsPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/statistiques");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const ui = await getUi();
  const { lang } = ui;
  const t = translator(lang);
  const reasons = t(REASON_LABELS, REASON_LABELS_EN) as Record<string, string>;

  const { periode } = await searchParams;
  const period = PERIODS.find((p) => p.key === periode) ?? PERIODS[0];
  const response = await apiFetch(`/admin/statistics?period=${period.key}`);
  const stats = response.ok ? ((await response.json()) as Statistics) : null;

  const formatWeek = (week: string) =>
    new Date(`${week}T00:00:00Z`).toLocaleDateString(
      lang === "en" ? "en-GB" : "fr-FR",
      { day: "2-digit", month: "short", timeZone: "UTC" },
    );
  const weekProps = {
    formatWeek,
    tableLabel: t("Voir les chiffres", "See the figures"),
    weekLabel: t("Semaine du", "Week of"),
  };

  return (
    <AdminPage>
      <PageHeading
        title={t("Statistiques", "Statistics")}
        subtitle={t(
          "Des nombres seulement, aucune donnée personnelle. L'inventaire montre l'état d'aujourd'hui ; le reste suit la période choisie.",
          "Counts only, no personal data. The inventory shows today's state; the rest follows the period chosen.",
        )}
        actions={
          <>
            <Link href="/admin/statistiques/usage" className="btn-secondary">
              {t("Usage du site", "Site use")}
            </Link>
            <a
              href={`/api/v1/admin/statistics/export?period=${period.key}`}
              download
              className="btn-secondary"
            >
              <Icon name="list" size={18} />
              {t("Télécharger (CSV)", "Download (CSV)")}
            </a>
          </>
        }
      />

      <nav aria-label={t("Période", "Period")}>
        <ul className="flex flex-wrap gap-2">
          {PERIODS.map((p) => {
            const active = p === period;
            return (
              <li key={p.key}>
                <Link
                  href={`/admin/statistiques?periode=${p.key}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium ${
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface text-brown hover:border-accent"
                  }`}
                >
                  {t(...p.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {!stats && (
        <Unavailable>
          {t(
            "Les statistiques sont indisponibles pour le moment.",
            "The statistics are unavailable for now.",
          )}
        </Unavailable>
      )}
      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Figure
              label={t("Fiches publiées", "Published listings")}
              value={stats.inventory.byStatus.PUBLISHED ?? 0}
              note={t("aujourd'hui", "today")}
            />
            <Figure
              label={t("En attente de validation", "Awaiting approval")}
              value={stats.inventory.byStatus.PENDING ?? 0}
              note={t("aujourd'hui", "today")}
            />
            <Figure
              label={t("Inscriptions", "Sign-ups")}
              value={stats.growth.reduce((sum, w) => sum + w.signups, 0)}
              note={t(...period.label)}
            />
            <Figure
              label={t("Délai médian de décision", "Median decision time")}
              value={
                stats.moderation.medianHours === null
                  ? "—"
                  : `${stats.moderation.medianHours.toLocaleString(
                      lang === "en" ? "en-GB" : "fr-FR",
                    )} h`
              }
              note={t(
                `sur ${stats.moderation.measured} décision(s)`,
                `over ${stats.moderation.measured} decision(s)`,
              )}
            />
          </div>

          <Panel title={t("Croissance par semaine", "Growth by week")}>
            <div className="grid gap-6 md:grid-cols-2">
              <WeekBars
                title={t(
                  "Inscriptions de professionnels",
                  "Professional sign-ups",
                )}
                weeks={stats.growth.map((w) => ({
                  week: w.week,
                  value: w.signups,
                }))}
                {...weekProps}
              />
              <WeekBars
                title={t("Fiches publiées", "Listings published")}
                weeks={stats.growth.map((w) => ({
                  week: w.week,
                  value: w.published,
                }))}
                {...weekProps}
              />
            </div>
          </Panel>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel
              title={t(
                "Fiches publiées par catégorie",
                "Published listings by category",
              )}
            >
              {stats.inventory.publishedByCategory.length === 0 ? (
                <p className="text-muted">
                  {t("Aucune fiche publiée.", "No published listing.")}
                </p>
              ) : (
                <BarList
                  caption={t("Par catégorie", "By category")}
                  rows={stats.inventory.publishedByCategory.map((c) => ({
                    ...c,
                    label: categoryName(ui, { slug: c.key, name: c.label }),
                  }))}
                />
              )}
            </Panel>
            <Panel
              title={t(
                "Fiches publiées par commune",
                "Published listings by commune",
              )}
            >
              {stats.inventory.publishedByCommune.length === 0 ? (
                <p className="text-muted">
                  {t("Aucune fiche publiée.", "No published listing.")}
                </p>
              ) : (
                <BarList
                  caption={t("Par commune", "By commune")}
                  rows={stats.inventory.publishedByCommune.map((c) => ({
                    ...c,
                    label: c.label || t("Sans commune", "No commune"),
                  }))}
                />
              )}
            </Panel>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title={t("Modération", "Moderation")}>
              {(() => {
                const d = stats.moderation.decisions;
                const total = d.approved + d.rejected + d.changesRequested;
                return (
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                    <dt>{t("Fiches publiées", "Listings published")}</dt>
                    <dd className="text-right tabular-nums">
                      {share(d.approved, total, lang)}
                    </dd>
                    <dt>
                      {t("Corrections demandées", "Corrections requested")}
                    </dt>
                    <dd className="text-right tabular-nums">
                      {share(d.changesRequested, total, lang)}
                    </dd>
                    <dt>{t("Fiches refusées", "Listings refused")}</dt>
                    <dd className="text-right tabular-nums">
                      {share(d.rejected, total, lang)}
                    </dd>
                    <dt className="font-medium">
                      {t("Décisions", "Decisions")}
                    </dt>
                    <dd className="text-right font-medium tabular-nums">
                      {total}
                    </dd>
                  </dl>
                );
              })()}
              <h3 className="text-sm font-semibold text-muted">
                {t("Signalements par motif", "Reports by reason")}
              </h3>
              {Object.keys(stats.moderation.reportsByReason).length === 0 ? (
                <p className="text-sm text-muted">
                  {t("Aucun signalement.", "No report.")}
                </p>
              ) : (
                <BarList
                  caption={t("Signalements par motif", "Reports by reason")}
                  rows={Object.entries(stats.moderation.reportsByReason)
                    .sort((a, b) => b[1] - a[1])
                    .map(([key, count]) => ({
                      key,
                      label: reasons[key] ?? key,
                      count,
                    }))}
                />
              )}
            </Panel>

            <Panel
              title={t("Création des fiches (H3)", "Listing creation (H3)")}
            >
              {(() => {
                const c = stats.creation;
                const total = c.assisted + c.byProfessional;
                return (
                  <>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                      <dt>
                        {t("Par le professionnel", "By the professional")}
                      </dt>
                      <dd className="text-right tabular-nums">
                        {share(c.byProfessional, total, lang)}
                      </dd>
                      <dt>
                        {t(
                          "Assistée (acteur sans compte)",
                          "Assisted (actor without an account)",
                        )}
                      </dt>
                      <dd className="text-right tabular-nums">
                        {share(c.assisted, total, lang)}
                      </dd>
                    </dl>
                    <p className="text-xs text-muted">
                      {t(
                        "Fiches créées pendant la période et envoyées au moins une fois en validation.",
                        "Listings created during the period and sent at least once for approval.",
                      )}
                    </p>
                  </>
                );
              })()}
            </Panel>
          </div>
        </>
      )}
    </AdminPage>
  );
}
