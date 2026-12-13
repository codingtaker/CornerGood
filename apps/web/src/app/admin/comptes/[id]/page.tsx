import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { displayPhone } from "@/lib/contact-links";
import { getUi } from "@/lib/lang";
import { formatDate, STATUS_LABELS, STATUS_LABELS_EN } from "@/lib/listings";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { translator } from "@/lib/ui-text";
import { AccessDenied } from "../../access-denied";
import { AdminOnly } from "../../admin-only";
import {
  AdminPage,
  Badge,
  Facts,
  LISTING_STATUS_TONES,
  PageHeading,
  Panel,
  Unavailable,
} from "../../admin-ui";
import { AccountStatusControl } from "./account-status-control";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return { title: t("Compte · CornerGood", "Account · CornerGood") };
}

interface AccountDetail {
  id: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  termsAcceptedAt: string | null;
  listings: number;
  listingsByStatus: Record<string, number>;
  history: {
    id: string;
    action: "DEACTIVATE" | "REACTIVATE";
    reason: string | null;
    actor: { name: string };
    at: string;
  }[];
}

const STATUS_ORDER = [
  "PENDING",
  "PUBLISHED",
  "SUSPENDED",
  "REJECTED",
  "ARCHIVED",
];

/** One professional account (ADR-078): facts, listings, history, decision. */
export default async function AccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/equipe/connexion?suivant=/admin/comptes/${id}`);
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const { lang } = await getUi();
  const t = translator(lang);
  const back = { href: "/admin/comptes", label: t("Comptes", "Accounts") };
  if (user.role !== "ADMIN") {
    return (
      <AdminOnly
        title={t("Compte", "Account")}
        text={t(
          "La gestion des comptes est réservée à l'administrateur.",
          "Managing accounts is for the administrator only.",
        )}
      />
    );
  }

  const response = await apiFetch(`/admin/accounts/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading back={back} title={t("Compte", "Account")} />
        <Unavailable>
          {t(
            "Le compte est indisponible pour le moment.",
            "The account is unavailable for now.",
          )}
        </Unavailable>
      </AdminPage>
    );
  }
  const { account } = (await response.json()) as { account: AccountDetail };
  const statusLabels = t(STATUS_LABELS, STATUS_LABELS_EN);
  const published = account.listingsByStatus.PUBLISHED ?? 0;

  return (
    <AdminPage>
      <PageHeading
        back={back}
        eyebrow={
          account.isActive ? (
            <Badge tone="ok">{t("Actif", "Active")}</Badge>
          ) : (
            <Badge tone="danger">{t("Désactivé", "Deactivated")}</Badge>
          )
        }
        title={account.fullName}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-6">
          <Panel title={t("Le compte", "The account")}>
            <Facts
              rows={[
                {
                  label: t("Numéro", "Number"),
                  value: account.phone ? displayPhone(account.phone) : "—",
                },
                {
                  label: t("Inscription", "Signed up"),
                  value: formatDate(account.createdAt, lang),
                },
                {
                  label: t("Dernière connexion", "Last sign-in"),
                  value: account.lastLoginAt
                    ? formatDate(account.lastLoginAt, lang)
                    : t("Jamais", "Never"),
                },
                {
                  label: t("Conditions acceptées", "Terms accepted"),
                  value: account.termsAcceptedAt
                    ? formatDate(account.termsAcceptedAt, lang)
                    : "—",
                },
              ]}
            />
          </Panel>

          <Panel
            title={t("Ses fiches", "Their listings")}
            aside={
              account.listings > 0 && (
                <Link
                  href={`/admin/fiches?proprietaire=${account.id}`}
                  className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-accent"
                >
                  {t("Voir les fiches", "See the listings")}
                  <Icon name="arrowRight" size={16} />
                </Link>
              )
            }
          >
            {account.listings === 0 ? (
              <p className="text-muted">
                {t(
                  "Aucune fiche envoyée en validation (les brouillons ne sont pas comptés).",
                  "No listing sent for approval (drafts are not counted).",
                )}
              </p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {STATUS_ORDER.filter(
                  (status) => account.listingsByStatus[status],
                ).map((status) => (
                  <li key={status}>
                    <Badge tone={LISTING_STATUS_TONES[status]}>
                      {statusLabels[status]} ·{" "}
                      {account.listingsByStatus[status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t("Historique", "History")}>
            {account.history.length === 0 ? (
              <p className="text-muted">
                {t(
                  "Ce compte n'a jamais été désactivé.",
                  "This account has never been deactivated.",
                )}
              </p>
            ) : (
              <ol className="flex flex-col gap-3">
                {account.history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-1 border-l-2 border-line pl-3"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={entry.action === "DEACTIVATE" ? "danger" : "ok"}
                      >
                        {entry.action === "DEACTIVATE"
                          ? t("Désactivé", "Deactivated")
                          : t("Réactivé", "Reactivated")}
                      </Badge>
                      <span className="text-sm text-muted">
                        {formatDate(entry.at, lang)} · {entry.actor.name}
                      </span>
                    </span>
                    {entry.reason && (
                      <p className="break-words">{entry.reason}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <Panel
          title={
            account.isActive
              ? t("Désactiver le compte", "Deactivate the account")
              : t("Réactiver le compte", "Reactivate the account")
          }
          tone={account.isActive ? "danger" : undefined}
        >
          <AccountStatusControl
            accountId={account.id}
            active={account.isActive}
            publishedListings={published}
          />
        </Panel>
      </div>
    </AdminPage>
  );
}
