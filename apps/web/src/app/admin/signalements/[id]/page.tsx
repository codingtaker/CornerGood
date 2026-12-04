import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getUi } from "@/lib/lang";
import { formatDate, STATUS_LABELS, STATUS_LABELS_EN } from "@/lib/listings";
import { translator } from "@/lib/ui-text";
import {
  REASON_LABELS,
  REASON_LABELS_EN,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_LABELS_EN,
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

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Signalement · CornerGood", "Report · CornerGood") };
}

const VERIFICATION_LABELS: Record<string, [string, string]> = {
  UNVERIFIED: ["Non vérifiée", "Not verified"],
  VERIFIED: ["Vérifiée", "Verified"],
  VERIFICATION_PENDING: ["Vérification à refaire", "To verify again"],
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
  const { lang } = await getUi();
  const t = translator(lang);
  const BACK = {
    href: "/admin/signalements",
    label: t("Signalements", "Reports"),
  };

  const response = await apiFetch(`/admin/reports/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading back={BACK} title={t("Signalement", "Report")} />
        <Unavailable>
          {t(
            "Le signalement est indisponible pour le moment.",
            "The report is unavailable for now.",
          )}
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
            {t(REPORT_STATUS_LABELS, REPORT_STATUS_LABELS_EN)[report.status] ??
              report.status}
          </Badge>
        }
        title={
          t(REASON_LABELS, REASON_LABELS_EN)[report.reason] ?? report.reason
        }
        subtitle={
          <>
            {t("Reçu le", "Received on")} {formatDate(report.createdAt, lang)}
            {report.handledBy &&
              t(
                ` · suivi par ${report.handledBy}`,
                ` · handled by ${report.handledBy}`,
              )}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title={t("Message du visiteur", "The visitor's message")}>
            <blockquote className="rounded-xl border-l-4 border-l-line bg-foreground/[0.03] px-4 py-3 leading-relaxed whitespace-pre-line">
              {report.description}
            </blockquote>
            <Facts
              rows={[
                {
                  label: t("Contact", "Contact"),
                  value: report.reporterContact ?? (
                    <span className="text-muted">
                      {t(
                        "Aucun : la personne reste anonyme.",
                        "None: the person stays anonymous.",
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </Panel>

          <Panel title={t("Fiche concernée", "Listing concerned")}>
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
                  {t(STATUS_LABELS, STATUS_LABELS_EN)[report.listing.status] ??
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
                  {VERIFICATION_LABELS[report.listing.verificationStatus]
                    ? t(
                        ...VERIFICATION_LABELS[
                          report.listing.verificationStatus
                        ],
                      )
                    : report.listing.verificationStatus}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin/fiches/${report.listing.id}`}
                className="btn-primary"
              >
                <Icon name="store" size={18} />
                {t(
                  "Ouvrir la fiche dans le back-office",
                  "Open the listing in the back-office",
                )}
              </Link>
              {report.listing.status === "PUBLISHED" && (
                <Link
                  href={`/fiches/${report.listing.slug}`}
                  target="_blank"
                  className="btn-secondary"
                >
                  <Icon name="globe" size={18} />
                  {t("Voir la page publique", "See the public page")}
                </Link>
              )}
            </div>
          </Panel>
        </div>

        {/* On a phone, after the listing; on a computer, on the right. */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-24">
          {closed ? (
            <Panel title={t("Note de traitement", "Handling note")}>
              <p className="leading-relaxed whitespace-pre-line">
                {report.resolutionNote}
              </p>
              {report.resolvedAt && (
                <p className="text-sm text-muted">
                  {t("Clos le", "Closed on")}{" "}
                  {formatDate(report.resolvedAt, lang)}
                </p>
              )}
            </Panel>
          ) : (
            <Panel title={t("Traitement", "Handling")} tone="warn">
              <ReportActions reportId={report.id} status={report.status} />
              <p className="text-sm text-muted">
                {t(
                  "Clore un signalement ne modifie pas la fiche : corrigez-la ou suspendez-la depuis sa page.",
                  "Closing a report does not change the listing: correct or suspend it from its page.",
                )}
              </p>
            </Panel>
          )}
        </aside>
      </div>
    </AdminPage>
  );
}
