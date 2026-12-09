import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Poster } from "@/components/poster";
import { getT } from "@/lib/lang";
import { siteUrl } from "@/lib/seo";
import { ADMIN_ROLES, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading } from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Affiche · CornerGood", "Poster · CornerGood") };
}

/** The general poster, for the team: its code leads to /installer. */
export default async function PosterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/affiche");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();
  return (
    <AdminPage>
      <div className="print:hidden">
        <PageHeading
          back={{ href: "/admin", label: t("Tableau de bord", "Dashboard") }}
          title={t("Affiche à imprimer", "Poster to print")}
          subtitle={t(
            "À coller en ville : le QR code mène à la page d'installation.",
            "To put up in town: the QR code leads to the install page.",
          )}
        />
      </div>
      <Poster
        title="Trouvez les activités et services autour de vous"
        text="Scannez avec l'appareil photo de votre téléphone et installez l'application. C'est gratuit."
        url={`${siteUrl()}/installer`}
      />
    </AdminPage>
  );
}
