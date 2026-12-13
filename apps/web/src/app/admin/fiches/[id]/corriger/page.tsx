import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getUi } from "@/lib/lang";
import type { Category, ModerationListing } from "@/lib/listings";
import { apiFetch, getCurrentUser } from "@/lib/session";
import { translator } from "@/lib/ui-text";
import { DetailsForm } from "../../../../pro/fiches/[id]/details-form";
import { PositionForm } from "./position-form";
import { AccessDenied } from "../../../access-denied";
import { AdminPage, PageHeading, Panel, Unavailable } from "../../../admin-ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = translator((await getUi()).lang);
  return {
    title: t(
      "Corriger une fiche · CornerGood",
      "Correct a listing · CornerGood",
    ),
  };
}

/**
 * The administrator corrects a published or suspended listing at once
 * (ADR-073), after a report for instance. The API checks everything again.
 */
export default async function CorrectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/equipe/connexion?suivant=/admin/fiches/${id}/corriger`);
  if (user.role !== "ADMIN") return <AccessDenied />;
  const t = translator((await getUi()).lang);
  const back = {
    href: `/admin/fiches/${id}`,
    label: t("Retour à la fiche", "Back to the listing"),
  };
  const title = t("Corriger la fiche", "Correct the listing");

  const response = await apiFetch(`/admin/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <AdminPage>
        <PageHeading back={back} title={title} />
        <Unavailable>
          {t(
            "La fiche est indisponible pour le moment.",
            "The listing is unavailable for now.",
          )}
        </Unavailable>
      </AdminPage>
    );
  }
  const { listing } = (await response.json()) as {
    listing: ModerationListing;
  };
  const live = listing.status === "PUBLISHED" || listing.status === "SUSPENDED";
  const waiting = listing.revision?.status === "PENDING";

  if (!live || waiting) {
    return (
      <AdminPage>
        <PageHeading back={back} title={title} subtitle={listing.name} />
        <Unavailable>
          {waiting
            ? t(
                "Le professionnel attend une décision sur cette fiche : validez ou refusez sa demande avant de la corriger.",
                "The professional is waiting for a decision on this listing: approve or refuse their request before correcting it.",
              )
            : t(
                "Seule une fiche publiée ou suspendue se corrige ici : les autres sont entre les mains de leur professionnel.",
                "Only a published or suspended listing is corrected here: the others are in their professional’s hands.",
              )}
        </Unavailable>
      </AdminPage>
    );
  }

  const categoriesResponse = await apiFetch(
    `/categories?entityType=${listing.entityType}`,
  );
  const { categories } = categoriesResponse.ok
    ? ((await categoriesResponse.json()) as { categories: Category[] })
    : { categories: [] };

  return (
    <AdminPage>
      <PageHeading back={back} title={title} subtitle={listing.name} />
      <div className="flex max-w-2xl flex-col gap-4">
        <Panel>
          <p className="text-sm text-muted">
            {t(
              "La correction est publique dès l'enregistrement, sans validation. L'adresse de la fiche ne change pas. La position se corrige plus bas. Les services et les photos restent ceux du professionnel.",
              "The correction is public as soon as it is saved, without approval. The listing's address does not change. The position is corrected below. Services and photos stay the professional's.",
            )}
          </p>
          <DetailsForm listing={listing} categories={categories} team />
        </Panel>
        {/* A home or a mobile activity says itself where it is (ADR-098). */}
        {listing.location?.type === "FIXED" && listing.location.point && (
          <div id="position" className="scroll-mt-36">
            <Panel title={t("Position", "Position")}>
              <p className="text-sm text-muted">
                {t(
                  "Publique dès l'enregistrement, à part des informations ci-dessus. La commune suit la position.",
                  "Public as soon as it is saved, apart from the details above. The commune follows the position.",
                )}
              </p>
              <PositionForm
                listingId={listing.id}
                point={listing.location.point}
                addressHint={listing.location.addressHint}
              />
            </Panel>
          </div>
        )}
      </div>
    </AdminPage>
  );
}
