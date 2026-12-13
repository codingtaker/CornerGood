import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Unavailable } from "../admin-ui";
import { CatalogueEditor, type CatalogueCategory } from "./catalogue-editor";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Catalogue · CornerGood", "Catalogue · CornerGood") };
}

/**
 * The categories, subcategories and services (UC12, ADR-083). The whole team
 * reads them with their listing counts; only the administrator changes them.
 */
export default async function CataloguePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/catalogue");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();
  const admin = user.role === "ADMIN";

  const response = await apiFetch("/admin/catalogue");
  const categories = response.ok
    ? ((await response.json()) as { categories: CatalogueCategory[] })
        .categories
    : null;

  return (
    <AdminPage>
      <PageHeading
        title={t("Catalogue", "Catalogue")}
        subtitle={
          admin
            ? t(
                "Ajoutez, renommez, ordonnez ou désactivez les catégories et les services. Rien n'est supprimé, et une entrée encore utilisée par des fiches publiées, suspendues ou en attente ne peut pas être désactivée. Le site peut mettre jusqu'à une heure à afficher un changement.",
                "Add, rename, reorder or switch off categories and services. Nothing is deleted, and an entry still used by published, suspended or pending listings cannot be switched off. The site may take up to an hour to show a change.",
              )
            : t(
                "Les catégories et les services du site. Seul l'administrateur les modifie.",
                "The site's categories and services. Only the administrator changes them.",
              )
        }
      />
      {categories ? (
        <CatalogueEditor initial={categories} admin={admin} />
      ) : (
        <Unavailable>
          {t(
            "Le catalogue est indisponible pour le moment.",
            "The catalogue is unavailable for now.",
          )}
        </Unavailable>
      )}
    </AdminPage>
  );
}
