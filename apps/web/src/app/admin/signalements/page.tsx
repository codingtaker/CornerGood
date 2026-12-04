import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { formatDate } from "@/lib/listings";
import {
  REASON_LABELS,
  REPORT_STATUS_LABELS,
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

export const metadata: Metadata = { title: "Signalements · CornerGood" };

const PAGE_SIZE = 10;

const FILTERS = [
  { status: "", label: "Tous" },
  { status: "OPEN", label: "À traiter" },
  { status: "IN_REVIEW", label: "Pris en charge" },
  { status: "RESOLVED", label: "Résolus" },
  { status: "DISMISSED", label: "Classés" },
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
  if (!user) redirect("/connexion?suivant=/admin/signalements");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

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
        title="Signalements"
        subtitle="Les erreurs signalées par les visiteurs sur les fiches publiées."
      />

      <nav
        aria-label="Filtrer par état"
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
                  {f.label}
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
          Les signalements sont indisponibles pour le moment.
        </Unavailable>
      )}
      {reports && view.total === 0 && (
        <EmptyState title="Aucun signalement ici.">
          {filter.status === "OPEN"
            ? "Tout est traité : rien n'attend l'équipe."
            : "Changez de filtre pour voir les autres."}
        </EmptyState>
      )}

      {view.total > 0 && (
        <>
          {/* Computer: a table. */}
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Signalements, {filter.label.toLowerCase()}
              </caption>
              <thead className="border-b border-line bg-foreground/[0.03] text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Reçu le
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Fiche
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Motif
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    État
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Suivi par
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
                      {formatDate(report.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-brown">
                      {report.listing.name}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      {REASON_LABELS[report.reason] ?? report.reason}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={REPORT_STATUS_TONES[report.status]}>
                        {REPORT_STATUS_LABELS[report.status] ?? report.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {report.handledBy ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/signalements/${report.id}`}
                        aria-label={`Ouvrir le signalement sur ${report.listing.name}`}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 font-medium text-accent hover:bg-cream"
                      >
                        Ouvrir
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
                      {REPORT_STATUS_LABELS[report.status] ?? report.status}
                    </Badge>
                    <span className="text-xs text-muted">
                      {formatDate(report.createdAt)}
                    </span>
                  </span>
                  <span className="font-semibold text-brown">
                    {report.listing.name}
                  </span>
                  <span className="text-sm">
                    {REASON_LABELS[report.reason] ?? report.reason}
                  </span>
                  {report.handledBy && (
                    <span className="text-sm text-muted">
                      Suivi par {report.handledBy}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ol>

          <Pagination
            {...view}
            hrefFor={(next) => hrefOf(filter.status, next)}
          />
        </>
      )}
    </AdminPage>
  );
}
