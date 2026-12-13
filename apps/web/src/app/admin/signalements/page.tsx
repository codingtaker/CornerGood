import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { formatDate } from "@/lib/listings";
import { translator } from "@/lib/ui-text";
import {
  REASON_LABELS,
  REASON_LABELS_EN,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_LABELS_EN,
  type ReportSummary,
} from "@/lib/reports";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import {
  AdminPage,
  Badge,
  EmptyState,
  PageHeading,
  Pagination,
  paginate,
  REPORT_STATUS_TONES,
  Unavailable,
} from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Signalements · CornerGood", "Reports · CornerGood") };
}

const PAGE_SIZE = 10;

const FILTERS: { status: string; label: [string, string] }[] = [
  { status: "", label: ["Tous", "All"] },
  { status: "OPEN", label: ["À traiter", "To handle"] },
  { status: "IN_REVIEW", label: ["Pris en charge", "Being handled"] },
  { status: "RESOLVED", label: ["Résolus", "Resolved"] },
  { status: "DISMISSED", label: ["Classés", "Dismissed"] },
];

/** The address of a filter and a page; page 1 and "Tous" stay implicit. */
function hrefOf(status: string, page = 1): string {
  const query = new URLSearchParams();
  if (status) query.set("statut", status);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/admin/signalements${text ? `?${text}` : ""}`;
}

/**
 * Reports of visitors (contract §6.5): one request for all of them, then
 * counted by state for the tabs, filtered, and shown by pages of ten, the
 * order of the API kept (to handle first, oldest first).
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ statut?: string; page?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/signalements");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const { lang } = await getUi();
  const t = translator(lang);
  const reasons = t(REASON_LABELS, REASON_LABELS_EN);
  const states = t(REPORT_STATUS_LABELS, REPORT_STATUS_LABELS_EN);

  const { statut = "", page = "1" } = await searchParams;
  const filter = FILTERS.find((f) => f.status === statut) ?? FILTERS[0];
  const response = await apiFetch("/admin/reports");
  const reports = response.ok
    ? ((await response.json()) as { reports: ReportSummary[] }).reports
    : null;
  const count = (status: string) =>
    (reports ?? []).filter((r) => !status || r.status === status).length;
  const view = paginate(
    (reports ?? []).filter((r) => !filter.status || r.status === filter.status),
    Number(page),
    PAGE_SIZE,
  );

  return (
    <AdminPage>
      <PageHeading
        title={t("Signalements", "Reports")}
        subtitle={t(
          "Les erreurs signalées par les visiteurs sur les fiches publiées.",
          "The mistakes reported by visitors on published listings.",
        )}
      />

      <nav
        aria-label={t("Filtrer par état", "Filter by state")}
        className="no-scrollbar -mx-4 overflow-x-auto px-4"
      >
        <ul className="flex gap-2">
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <li key={f.status}>
                <Link
                  href={hrefOf(f.status)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap ${
                    active
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-surface text-brown hover:border-accent"
                  }`}
                >
                  {t(...f.label)}
                  {reports && (
                    <span
                      className={`rounded-full px-1.5 text-xs ${
                        active ? "bg-white/25" : "bg-foreground/5 text-muted"
                      }`}
                    >
                      {count(f.status)}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {reports === null && (
        <Unavailable>
          {t(
            "Les signalements sont indisponibles pour le moment.",
            "The reports are unavailable for now.",
          )}
        </Unavailable>
      )}
      {reports && view.total === 0 && (
        <EmptyState title={t("Aucun signalement ici.", "No report here.")}>
          {filter.status === "OPEN"
            ? t(
                "Tout est traité : rien n'attend l'équipe.",
                "Everything is handled: nothing awaits the team.",
              )
            : t(
                "Changez de filtre pour voir les autres.",
                "Change the filter to see the others.",
              )}
        </EmptyState>
      )}

      {view.total > 0 && (
        <>
          {/* Computer: a table. */}
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                {t("Signalements", "Reports")},{" "}
                {t(...filter.label).toLowerCase()}
              </caption>
              <thead className="border-b border-line bg-foreground/[0.03] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Reçu le", "Received on")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Fiche", "Listing")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Motif", "Reason")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("État", "State")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Suivi par", "Handled by")}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {view.items.map((report) => (
                  <tr key={report.id} className="hover:bg-foreground/[0.03]">
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(report.createdAt, lang)}
                    </td>
                    <td className="px-4 py-3 font-medium text-brown">
                      {report.listing.name}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      {reasons[report.reason] ?? report.reason}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={REPORT_STATUS_TONES[report.status]}>
                        {states[report.status] ?? report.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {report.handledBy ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/signalements/${report.id}`}
                        aria-label={t(
                          `Ouvrir le signalement sur ${report.listing.name}`,
                          `Open the report on ${report.listing.name}`,
                        )}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-accent hover:bg-cream"
                      >
                        {t("Ouvrir", "Open")}
                        <Icon name="arrowRight" size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: one card per report. */}
          <ol className="flex flex-col gap-3 md:hidden">
            {view.items.map((report) => (
              <li key={report.id}>
                <Link
                  href={`/admin/signalements/${report.id}`}
                  className="card flex flex-col gap-2 focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span className="flex items-center justify-between gap-2">
                    <Badge tone={REPORT_STATUS_TONES[report.status]}>
                      {states[report.status] ?? report.status}
                    </Badge>
                    <span className="text-xs text-muted">
                      {formatDate(report.createdAt, lang)}
                    </span>
                  </span>
                  <span className="font-semibold text-brown">
                    {report.listing.name}
                  </span>
                  <span className="text-sm">
                    {reasons[report.reason] ?? report.reason}
                  </span>
                  {report.handledBy && (
                    <span className="text-sm text-muted">
                      {t("Suivi par", "Handled by")} {report.handledBy}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(next) => hrefOf(filter.status, next)}
            lang={lang}
          />
        </>
      )}
    </AdminPage>
  );
}
