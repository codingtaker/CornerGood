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
 * The general poster, for the team: its code leads to /installer. Files drawn
 * once by scripts/make-poster.mjs (ADR-099), in French: it is read in the
 * street, whatever the language of who prints it.
 */
export default async function PosterPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion?suivant=/admin/affiche");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();
  const formats = [
    {
      file: "installer-a4.pdf",
      title: t("Affiche A4", "A4 poster"),
      text: t("Pour un mur ou la rue.", "For a wall or the street."),
    },
    {
      file: "installer-a5.pdf",
      title: t("Affiche A5", "A5 poster"),
      text: t(
        "Pour un comptoir, une vitrine ou à distribuer.",
        "For a counter, a shop window or to hand out.",
      ),
    },
    {
      file: "installer-2a5-sur-a4.pdf",
      title: t("Deux A5 sur une feuille A4", "Two A5 on one A4 sheet"),
      text: t(
        "À imprimer en paysage, puis à couper au milieu.",
        "To print in landscape, then cut in the middle.",
      ),
    },
  ];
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
        <Panel title={t("Choisissez le format", "Choose the format")}>
          <ul className="flex flex-col gap-4">
            {formats.map(({ file, title, text }) => (
              <li
                key={file}
                className="flex flex-col gap-2 border-b border-line pb-4 last:border-0 last:pb-0"
              >
                <p>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted">{text}</span>
                </p>
                <a
                  href={`/affiches/${file}`}
                  download={`cornergood-${file}`}
                  aria-label={t(
                    `Télécharger le PDF : ${title}`,
                    `Download the PDF: ${title}`,
                  )}
                  className="btn-secondary self-start"
                >
                  <Icon name="arrowDown" size={18} />
                  {t("Télécharger le PDF", "Download the PDF")}
                </a>
              </li>
            ))}
          </ul>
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
