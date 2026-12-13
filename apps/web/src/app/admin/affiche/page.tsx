import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { getT } from "@/lib/lang";
import { ADMIN_ROLES, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../access-denied";
import { AdminPage, PageHeading, Panel } from "../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Affiche · CornerGood", "Poster · CornerGood") };
}

/**
 * The general poster, for the team: its code leads to /installer. A file drawn
 * once by scripts/make-poster.mjs (ADR-099), in French: it is read in the
 * street, whatever the language of who prints it.
 */
export default async function PosterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/equipe/connexion?suivant=/admin/affiche");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();
  return (
    <AdminPage>
      <PageHeading
        back={{ href: "/admin", label: t("Tableau de bord", "Dashboard") }}
        title={t("Affiche à imprimer", "Poster to print")}
        subtitle={t(
          "À coller en ville : le QR code mène à la page d'installation.",
          "To put up in town: the QR code leads to the install page.",
        )}
      />
      <div className="grid gap-4 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/affiches/installer.jpg"
          alt={t(
            "Aperçu de l'affiche : un téléphone avec CornerGood et le QR code vers cornergoodtg.com/installer",
            "Preview of the poster: a phone showing CornerGood and the QR code to cornergoodtg.com/installer",
          )}
          width={794}
          height={1122}
          className="h-auto w-full rounded-2xl border border-line"
        />
        <Panel title={t("Affiche A5", "A5 poster")}>
          <p className="text-muted">
            {t(
              "Pour un comptoir, une vitrine ou à distribuer.",
              "For a counter, a shop window or to hand out.",
            )}
          </p>
          <a
            href="/affiches/installer-a5.pdf"
            download="cornergood-installer-a5.pdf"
            className="btn-primary"
          >
            <Icon name="arrowDown" size={18} />
            {t("Télécharger le PDF", "Download the PDF")}
          </a>
          <p className="text-sm text-muted">
            {t(
              "Imprimez en « Taille réelle » (100 %). Scannez une première affiche avec votre téléphone avant d'imprimer les autres.",
              "Print at “Actual size” (100%). Scan a first poster with your phone before printing the others.",
            )}
          </p>
        </Panel>
      </div>
    </AdminPage>
  );
}
