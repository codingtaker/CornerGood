import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Poster } from "@/components/poster";
import { getT } from "@/lib/lang";
import { listingUrl } from "@/lib/listing-seo";
import type { OwnListing } from "@/lib/listings";
import { siteUrl } from "@/lib/seo";
import { apiFetch, getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Mon affiche · CornerGood", "My poster · CornerGood") };
}

/**
 * The poster of one listing, for its owner to put up at their place. Only
 * once published: before, the address answers "not found", and may still
 * change with the name. After, it stays the same for good.
 */
export default async function ListingPosterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suivant=/pro/fiches/${id}/affiche`);
  const t = await getT();
  const response = await apiFetch(`/pro/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  const listing = response.ok
    ? ((await response.json()) as { listing: OwnListing }).listing
    : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6 print:max-w-none print:p-0">
      <div className="print:hidden">
        <PageHeader
          title={t("Mon affiche", "My poster")}
          backHref={`/pro/fiches/${encodeURIComponent(id)}`}
        />
      </div>
      {!listing ? (
        <p className="notice-error" role="alert">
          {t(
            "L'affiche est indisponible pour le moment. Réessayez plus tard.",
            "The poster is unavailable for now. Try again later.",
          )}
        </p>
      ) : listing.status !== "PUBLISHED" ? (
        <p className="card" role="status">
          {t(
            "L'affiche sera disponible quand votre fiche sera publiée.",
            "The poster will be available once your listing is published.",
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
    </main>
  );
}
