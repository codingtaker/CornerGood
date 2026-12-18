import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { Announcement } from "@/lib/announcements";
import { getUi } from "@/lib/lang";
import { apiFetch, getCurrentUser } from "@/lib/session";
import { translator } from "@/lib/ui-text";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Unavailable } from "../admin-ui";
import { AnnouncementsEditor } from "./announcements-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t("Notifications · CornerGood", "Notifications · CornerGood"),
  };
}

/** The administrator writes to every user, under the bell (ADR-108). */
export default async function AnnouncementsAdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/annonces");
  if (user.role !== "ADMIN") return <AccessDenied />;
  const ui = await getUi();
  const t = translator(ui.lang);
  const title = t("Notifications", "Notifications");
  const response = await apiFetch("/admin/announcements");
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading title={title} />
        <Unavailable>
          {t(
            "Les notifications sont indisponibles pour le moment.",
            "Notifications are unavailable for now.",
          )}
        </Unavailable>
      </AdminPage>
    );
  }
  const { data } = (await response.json()) as { data: Announcement[] };
  return (
    <AdminPage>
      <PageHeading
        title={title}
        subtitle={t(
          "Un message à tous les utilisateurs : une panne, une mise à jour, une nouveauté. Il s'affiche sous la cloche de l'accueil et de l'espace pro.",
          "A message to every user: an outage, an update, something new. It shows under the bell of the home page and of the pro space.",
        )}
      />
      <AnnouncementsEditor announcements={data} lang={ui.lang} />
    </AdminPage>
  );
}
