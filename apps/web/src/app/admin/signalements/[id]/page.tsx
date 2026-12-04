import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { formatDate, STATUS_LABELS } from "@/lib/listings";
import {
  REASON_LABELS,
  REPORT_STATUS_LABELS,
  type ReportDetail,
} from "@/lib/reports";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../../access-denied";
import {
  AdminPage,
  Badge,
  Facts,
  LISTING_STATUS_TONES,
  PageHeading,
  Panel,
  REPORT_STATUS_TONES,
  Unavailable,
} from "../../admin-ui";
import { ReportActions } from "./report-actions";

export const metadata: Metadata = { title: "Signalement · CornerGood" };

const BACK = { href: "/admin/signalements", label: "Signalements" };

const VERIFICATION_LABELS: Record<string, string> = {
  UNVERIFIED: "Non vérifiée",
  VERIFIED: "Vérifiée",
  VERIFICATION_PENDING: "Vérification à refaire",
};

/** One report, the listing it is about, and its handling. */
export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suivant=/admin/signalements/${id}`);
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;

  const response = await apiFetch(`/admin/reports/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading back={BACK} title="Signalement" />
        <Unavailable>
          Le signalement est indisponible pour le moment.
        </Unavailable>
      </AdminPage>
    );
  }
  const { report } = (await response.json()) as { report: ReportDetail };
  const closed = report.status === "RESOLVED" || report.status === "DISMISSED";

  return (
    <AdminPage>
      <PageHeading
        back={BACK}
        eyebrow={
          <Badge tone={REPORT_STATUS_TONES[report.status]}>
            {REPORT_STATUS_LABELS[report.status] ?? report.status}
          </Badge>
        }
        title={REASON_LABELS[report.reason] ?? report.reason}
        subtitle={
          <>
            Reçu le {formatDate(report.createdAt)}
            {report.handledBy && ` · suivi par ${report.handledBy}`}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Message du visiteur">
            <blockquote className="rounded-xl border-l-4 border-l-line bg-foreground/[0.03] px-4 py-3 leading-relaxed whitespace-pre-line">
              {report.description}
            </blockquote>
            <Facts
              rows={[
                {
                  label: "Contact",
                  value: report.reporterContact ?? (
                    <span className="text-muted">
                      Aucun : la personne reste anonyme.
                    </span>
                  ),
                },
              ]}
            />
          </Panel>

          <Panel title="Fiche concernée">
            <div className="flex flex-col gap-1">
              <p className="text-lg font-semibold text-brown">
                {report.listing.name}
              </p>
              <div className="flex flex-wrap gap-2">
                <Badge
                  tone={
                    LISTING_STATUS_TONES[report.listing.status] ?? "neutral"
                  }
                >
                  {STATUS_LABELS[report.listing.status] ??
                    report.listing.status}
                </Badge>
                <Badge
                  tone={
                    report.listing.verificationStatus === "VERIFIED"
                      ? "ok"
                      : report.listing.verificationStatus ===
                          "VERIFICATION_PENDING"
                        ? "warn"
                        : "neutral"
                  }
                >
                  {VERIFICATION_LABELS[report.listing.verificationStatus] ??
                    report.listing.verificationStatus}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin/fiches/${report.listing.id}`}
                className="btn-primary"
              >
                <Icon name="store" size={18} />
                Ouvrir la fiche dans le back-office
              </Link>
              {report.listing.status === "PUBLISHED" && (
                <Link
                  href={`/fiches/${report.listing.slug}`}
                  target="_blank"
                  className="btn-secondary"
                >
                  <Icon name="globe" size={18} />
                  Voir la page publique
                </Link>
              )}
            </div>
          </Panel>
        </div>

        {/* On a phone, after the listing; on a computer, on the right. */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
          {closed ? (
            <Panel title="Note de traitement">
              <p className="leading-relaxed whitespace-pre-line">
                {report.resolutionNote}
              </p>
              {report.resolvedAt && (
                <p className="text-sm text-muted">
                  Clos le {formatDate(report.resolvedAt)}
                </p>
              )}
            </Panel>
          ) : (
            <Panel title="Traitement" tone="warn">
              <ReportActions reportId={report.id} status={report.status} />
              <p className="text-sm text-muted">
                Clore un signalement ne modifie pas la fiche : corrigez-la ou
                suspendez-la depuis sa page.
              </p>
            </Panel>
          )}
        </aside>
      </div>
    </AdminPage>
  );
}
