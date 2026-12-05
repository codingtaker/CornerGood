import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { displayPhone } from "@/lib/contact-links";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import {
  AdminPage,
  Badge,
  EmptyState,
  PageHeading,
  Panel,
  Unavailable,
} from "../admin-ui";
import { PromoteForm, RemoveModerator } from "./team-actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Équipe · CornerGood", "Team · CornerGood") };
}

interface Member {
  id: string;
  fullName: string;
  phone: string | null;
  role: "ADMIN" | "MODERATOR";
}

/**
 * The moderation team (ADR-010, ADR-076): the administrator names moderators
 * among the signed-up accounts and may take the role back.
 */
export default async function TeamPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/equipe");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();

  // A moderator is in the team but does not manage it (the API says 403).
  if (user.role !== "ADMIN") {
    return (
      <AdminPage>
        <PageHeading title={t("Équipe", "Team")} />
        <p className="notice-error" role="alert">
          {t(
            "La gestion de l'équipe est réservée à l'administrateur.",
            "Managing the team is for the administrator only.",
          )}
        </p>
        <Link href="/admin" className="font-semibold text-accent underline">
          {t("Retour au tableau de bord", "Back to the dashboard")}
        </Link>
      </AdminPage>
    );
  }

  const response = await apiFetch("/admin/team");
  const members = response.ok
    ? ((await response.json()) as { members: Member[] }).members
    : null;
  const moderators = members?.filter((m) => m.role === "MODERATOR") ?? [];
  const admins = members?.filter((m) => m.role === "ADMIN") ?? [];

  return (
    <AdminPage>
      <PageHeading
        title={t("Équipe", "Team")}
        subtitle={t(
          "Les modérateurs examinent les fiches et traitent les signalements.",
          "Moderators review listings and handle reports.",
        )}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <Panel title={t("Modérateurs", "Moderators")}>
          {!members && (
            <Unavailable>
              {t(
                "La liste est indisponible pour le moment.",
                "The list is unavailable for now.",
              )}
            </Unavailable>
          )}
          {members && moderators.length === 0 && (
            <EmptyState title={t("Aucun modérateur", "No moderators")}>
              {t(
                "Nommez une personne avec le formulaire.",
                "Name a person with the form.",
              )}
            </EmptyState>
          )}
          {moderators.length > 0 && (
            <ul className="flex flex-col divide-y divide-line">
              {moderators.map((member) => (
                <li
                  key={member.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium break-words text-brown">
                      {member.fullName}
                    </span>
                    {member.phone && (
                      <span className="text-sm text-muted tabular-nums">
                        {displayPhone(member.phone)}
                      </span>
                    )}
                  </div>
                  <RemoveModerator id={member.id} name={member.fullName} />
                </li>
              ))}
            </ul>
          )}
          {admins.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line pt-3">
              <h3 className="text-sm font-semibold text-muted">
                {t("Administration", "Administration")}
              </h3>
              <ul className="flex flex-col gap-1">
                {admins.map((member) => (
                  <li
                    key={member.id}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span className="text-brown">{member.fullName}</span>
                    <Badge tone="accent">
                      {t("Administrateur", "Administrator")}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title={t("Nommer un modérateur", "Name a moderator")}>
          <p className="text-sm text-muted">
            {t(
              "La personne s'inscrit d'abord sur CornerGood comme professionnel, avec son propre mot de passe. Saisissez ensuite son numéro : le rôle s'applique tout de suite.",
              "The person first signs up on CornerGood as a professional, with their own password. Then enter their number: the role applies at once.",
            )}
          </p>
          <PromoteForm moderatorIds={moderators.map((m) => m.id)} />
        </Panel>
      </div>
    </AdminPage>
  );
}
