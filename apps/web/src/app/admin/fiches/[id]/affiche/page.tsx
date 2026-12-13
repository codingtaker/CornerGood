import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Poster } from "@/components/poster";
import { getT } from "@/lib/lang";
import { listingUrl } from "@/lib/listing-seo";
import { siteUrl } from "@/lib/seo";
import { ADMIN_ROLES, apiFetch, getCurrentUser } from "@/lib/session";
import { AccessDenied } from "../../../access-denied";
import { AdminPage, PageHeading } from "../../../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("Autocollant · CornerGood", "Sticker · CornerGood"),
  };
}

/**
 * The sticker of one listing, printed by the team for an actor's shop front
 * (ADR-105), above all for an actor without an account who cannot print
 * their own. Its QR code opens the listing with ?src=qr.
 */
export default async function ListingStickerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  if (!ADMIN_ROLES.includes(user.role)) return <AccessDenied />;
  const t = await getT();
  const response = await apiFetch(`/admin/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  const listing = response.ok
    ? (
        (await response.json()) as {
          listing: { name: string; slug: string; status: string };
        }
      ).listing
    : null;

  return (
    <AdminPage>
      <div className="print:hidden">
        <PageHeading
          back={{
            href: `/admin/fiches/${encodeURIComponent(id)}`,
            label: t("La fiche", "The listing"),
          }}
          title={t("Autocollant à imprimer", "Sticker to print")}
          subtitle={t(
            "À coller sur la devanture de l'acteur : le code ouvre sa fiche.",
            "To stick on the actor's shop front: the code opens their listing.",
          )}
        />
      </div>
      {!listing ? (
        <p className="notice-error" role="alert">
          {t(
            "L'autocollant est indisponible pour le moment.",
            "The sticker is unavailable for now.",
          )}
        </p>
      ) : listing.status !== "PUBLISHED" ? (
        <p className="card" role="status">
          {t(
            "L'autocollant sera disponible quand la fiche sera publiée.",
            "The sticker will be available once the listing is published.",
          )}
        </p>
      ) : (
        <Poster
          title={listing.name}
          text="Scannez pour voir notre fiche et nous contacter."
          url={`${listingUrl(siteUrl(), listing.slug)}?src=qr`}
          address={listingUrl(siteUrl(), listing.slug)}
        />
      )}
    </AdminPage>
  );
}
