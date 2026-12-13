import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getUi } from "@/lib/lang";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { categoryName, translator } from "@/lib/ui-text";
import { AccessDenied } from "../../access-denied";
import { AdminPage, PageHeading, Panel, Unavailable } from "../../admin-ui";
import { BarList, Figure, WeekBars } from "../charts";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Usage du site · CornerGood", "Site use · CornerGood") };
}

interface Count {
  key: string;
  label: string;
  count: number;
}

interface WordCount {
  query: string;
  count: number;
}

export interface UsageStatistics {
  enabled: boolean;
  weeks: number;
  from: string;
  totals: {
    searches: number;
    zeroResults: number;
    contacts: number;
    visits: number;
    returningVisits: number;
  };
  weekly: {
    week: string;
    searches: number;
    zeroResults: number;
    contacts: number;
    visits: number;
    returningVisits: number;
  }[];
  topQueries: WordCount[];
  zeroResultQueries: WordCount[];
  contactsByChannel: Record<string, number>;
  contactsByCategory: Count[];
  contactsByCommune: Count[];
  visitsBySource: Record<string, number>;
}

const WEEKS: { key: string; label: [string, string] }[] = [
  { key: "4", label: ["4 semaines", "4 weeks"] },
  { key: "12", label: ["12 semaines", "12 weeks"] },
  { key: "52", label: ["Un an", "One year"] },
];

/** "n (42 %)" of a total; just n when the total is 0. */
function share(n: number, total: number, lang: string): string {
  if (total === 0) return String(n);
  const percent = Math.round((n / total) * 100);
  return lang === "en" ? `${n} (${percent}%)` : `${n} (${percent} %)`;
}

/**
 * The anonymous measure of use (ADR-104): what is searched, what finds
 * nothing, which contacts are tapped, who comes back. Totals only, never a
 * single search with its day.
 */
export default async function UsagePage({
  searchParams,
}: {
  searchParams: Promise<{ semaines?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/statistiques/usage");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const ui = await getUi();
  const { lang } = ui;
  const t = translator(lang);

  const { semaines } = await searchParams;
  const weeks = WEEKS.find((w) => w.key === semaines) ?? WEEKS[1];
  const response = await apiFetch(`/admin/statistics/usage?weeks=${weeks.key}`);
  const stats = response.ok
    ? ((await response.json()) as UsageStatistics)
    : null;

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
  const channels: [string, [string, string]][] = [
    ["PHONE", ["Appeler", "Call"]],
    ["WHATSAPP", ["WhatsApp", "WhatsApp"]],
    ["DIRECTIONS", ["Itinéraire", "Directions"]],
    ["WEBSITE", ["Site web", "Website"]],
  ];
  const sources: [string, [string, string]][] = [
    ["QR", ["Code QR (affiche)", "QR code (poster)"]],
    ["SHARE", ["Lien partagé (bouton Partager)", "Shared link (Share button)"]],
    ["SEARCH_ENGINE", ["Moteur de recherche", "Search engine"]],
    ["OTHER", ["Autre ou direct", "Other or direct"]],
  ];
  const words = (rows: WordCount[], empty: string) =>
    rows.length === 0 ? (
      <p className="text-muted">{empty}</p>
    ) : (
      <BarList
        caption={t("Mots cherchés", "Words searched")}
        rows={rows.map((row) => ({
          key: row.query,
          label: row.query,
          count: row.count,
        }))}
      />
    );

  return (
    <AdminPage>
      <PageHeading
        title={t("Usage du site", "Site use")}
        subtitle={t(
          "Mesure anonyme : personne n'est suivi. Des totaux seulement ; les mots cherchés sont gardés 90 jours, puis seulement leurs totaux par semaine. Les chiffres (#) des recherches sont masqués.",
          "Anonymous measure: nobody is tracked. Totals only; the words searched are kept 90 days, then only their weekly totals. Digits (#) in searches are masked.",
        )}
        actions={
          <Link href="/admin/statistiques" className="btn-secondary">
            {t("Autres statistiques", "Other statistics")}
          </Link>
        }
      />

      <nav aria-label={t("Durée", "Length")}>
        <ul className="flex flex-wrap gap-2">
          {WEEKS.map((w) => {
            const active = w === weeks;
            return (
              <li key={w.key}>
                <Link
                  href={`/admin/statistiques/usage?semaines=${w.key}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-medium ${
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface text-brown hover:border-accent"
                  }`}
                >
                  {t(...w.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {!stats && (
        <Unavailable>
          {t(
            "Les chiffres d'usage sont indisponibles pour le moment.",
            "The figures of use are unavailable for now.",
          )}
        </Unavailable>
      )}
      {stats && !stats.enabled && (
        <p role="status" className="card p-4 text-sm">
          {t(
            "La mesure est éteinte sur ce serveur (USAGE_TRACKING=off) : rien n'est enregistré. Elle s'allume une fois la déclaration à l'IPDCP à jour.",
            "The measure is off on this server (USAGE_TRACKING=off): nothing is recorded. It is turned on once the IPDCP declaration is up to date.",
          )}
        </p>
      )}
      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Figure
              label={t("Recherches", "Searches")}
              value={stats.totals.searches}
              note={t(...weeks.label)}
            />
            <Figure
              label={t("Sans résultat", "With no result")}
              value={share(
                stats.totals.zeroResults,
                stats.totals.searches,
                lang,
              )}
              note={t("des recherches", "of the searches")}
            />
            <Figure
              label={t("Contacts touchés", "Contacts tapped")}
              value={stats.totals.contacts}
              note={t(
                "appel, WhatsApp, itinéraire, site",
                "call, WhatsApp, directions, site",
              )}
            />
            <Figure
              label={t("Visiteurs revenus", "Returning visitors")}
              value={share(
                stats.totals.returningVisits,
                stats.totals.visits,
                lang,
              )}
              note={t(
                "venus aussi la semaine d'avant",
                "also came the week before",
              )}
            />
          </div>

          <Panel title={t("Par semaine", "By week")}>
            <div className="grid gap-6 md:grid-cols-3">
              <WeekBars
                title={t("Recherches", "Searches")}
                weeks={stats.weekly.map((w) => ({
                  week: w.week,
                  value: w.searches,
                }))}
                {...weekProps}
              />
              <WeekBars
                title={t("Contacts touchés", "Contacts tapped")}
                weeks={stats.weekly.map((w) => ({
                  week: w.week,
                  value: w.contacts,
                }))}
                {...weekProps}
              />
              <WeekBars
                title={t("Visiteurs de la semaine", "Visitors of the week")}
                weeks={stats.weekly.map((w) => ({
                  week: w.week,
                  value: w.visits,
                }))}
                {...weekProps}
              />
            </div>
          </Panel>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title={t("Mots les plus cherchés", "Most searched words")}>
              {words(stats.topQueries, t("Aucune recherche.", "No search."))}
            </Panel>
            <Panel
              title={t("Recherches sans résultat", "Searches with no result")}
            >
              <p className="text-xs text-muted">
                {t(
                  "Les acteurs à recruter en priorité sur le terrain.",
                  "The actors to recruit first in the field.",
                )}
              </p>
              {words(
                stats.zeroResultQueries,
                t(
                  "Aucune recherche sans résultat.",
                  "No search with no result.",
                ),
              )}
            </Panel>
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-3">
            <Panel title={t("Contacts par moyen", "Contacts by way")}>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                {channels.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt>{t(...label)}</dt>
                    <dd className="text-right tabular-nums">
                      {share(
                        stats.contactsByChannel[key] ?? 0,
                        stats.totals.contacts,
                        lang,
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <Panel title={t("Contacts par catégorie", "Contacts by category")}>
              {stats.contactsByCategory.length === 0 ? (
                <p className="text-muted">
                  {t("Aucun contact.", "No contact.")}
                </p>
              ) : (
                <BarList
                  caption={t("Par catégorie", "By category")}
                  rows={stats.contactsByCategory.map((c) => ({
                    ...c,
                    label: categoryName(ui, { slug: c.key, name: c.label }),
                  }))}
                />
              )}
            </Panel>
            <Panel title={t("Contacts par commune", "Contacts by commune")}>
              {stats.contactsByCommune.length === 0 ? (
                <p className="text-muted">
                  {t("Aucun contact.", "No contact.")}
                </p>
              ) : (
                <BarList
                  caption={t("Par commune", "By commune")}
                  rows={stats.contactsByCommune.map((c) => ({
                    ...c,
                    label: c.label || t("Sans commune", "No commune"),
                  }))}
                />
              )}
            </Panel>
          </div>

          <Panel
            title={t("D'où viennent les visiteurs", "Where visitors come from")}
          >
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm sm:max-w-md">
              {sources.map(([key, label]) => (
                <div key={key} className="contents">
                  <dt>{t(...label)}</dt>
                  <dd className="text-right tabular-nums">
                    {share(
                      stats.visitsBySource[key] ?? 0,
                      stats.totals.visits,
                      lang,
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted">
              {t(
                "Une visite par téléphone et par semaine : la première de la semaine.",
                "One visit per phone and per week: the first of the week.",
              )}
            </p>
          </Panel>
        </>
      )}
    </AdminPage>
  );
}
