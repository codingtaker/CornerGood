import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { getUi } from "@/lib/lang";
import { LINK_FIELDS, linkLabel, presentLinks, shortLink } from "@/lib/links";
import { categoryName, translator, type Translate } from "@/lib/ui-text";
import {
  formatDate,
  LOCATION_LABELS,
  LOCATION_LABELS_EN,
  type CatalogueService,
  type Category,
  type Commune,
  type OwnListing,
  type OwnPhoto,
  withProposed,
} from "@/lib/listings";

/** How long the professional is told that a change was approved. */
const APPROVED_SHOWN_MS = 14 * 24 * 60 * 60 * 1000;

/** Rendered once per request, on the server. */
function recent(iso: string | null): boolean {
  return iso !== null && Date.now() - Date.parse(iso) < APPROVED_SHOWN_MS;
}
import { apiFetch, getCurrentUser } from "@/lib/session";
import { OpeningHoursTable, ServicesList } from "../../../listing-extras";
import { StatusBadge } from "../../status-badge";
import { AvatarPicker } from "./avatar-picker";
import { DetailsForm } from "./details-form";
import { ServicesEditor } from "./services-editor";
import { LocationEditor } from "./location-editor";
import { PhotoSection } from "./photo-section";
import { RevisionNotice } from "./revision-notice";
import { DeleteListing } from "./delete-listing";

export async function generateMetadata(): Promise<Metadata> {
  const ui = await getUi();
  return {
    title: translator(ui.lang)(
      "Ma fiche · CornerGood",
      "My listing · CornerGood",
    ),
  };
}

/** How the position was taken, in words rather than coordinates. */
function positionText(
  location: NonNullable<OwnListing["location"]>,
  t: Translate,
) {
  if (!location.point) return null;
  if (location.source === "MANUAL_PIN")
    return t("Placée à la main sur la carte", "Placed by hand on the map");
  if (location.source === "ADMIN")
    return t("Placée par l'équipe CornerGood", "Placed by the CornerGood team");
  return location.accuracyM !== null
    ? t(
        `Relevée sur place, à ${location.accuracyM} m près`,
        `Taken on the spot, to within ${location.accuracyM} m`,
      )
    : t("Relevée sur place", "Taken on the spot");
}

export default async function OwnListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modifier?: string }>;
}) {
  const { id } = await params;
  const { modifier } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/connexion?suivant=/pro/fiches/${id}`);
  const ui = await getUi();
  const t = translator(ui.lang);

  const response = await apiFetch(`/pro/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <main className="mx-auto max-w-md px-4 py-8">
        <p role="alert">
          {t(
            "La fiche est indisponible pour le moment.",
            "The listing is unavailable for now.",
          )}
        </p>
      </main>
    );
  }
  const { listing } = (await response.json()) as { listing: OwnListing };
  const photosResponse = await apiFetch(`/pro/listings/${listing.id}/media`);
  const photos = photosResponse.ok
    ? ((await photosResponse.json()) as { photos: OwnPhoto[] }).photos
    : null;
  const location = listing.location;
  const editable = listing.status === "DRAFT" || listing.status === "REJECTED";
  const published = listing.status === "PUBLISHED";
  const suspended = listing.status === "SUSPENDED";
  // A published listing is changed on demand; the change waits for the
  // administrator (ADR-008), and the editors show it while it waits. A
  // suspended one (ADR-071) is corrected the same way, off the site.
  const live = published || suspended;
  // A request to delete it waits: nothing else can change meanwhile.
  const deletionPending =
    listing.revision?.status === "PENDING" &&
    listing.revision.proposed.deletion === true;
  const editing = live && !deletionPending && modifier !== undefined;
  const editors = editable || editing;
  const shown = editing ? withProposed(listing) : listing;
  const editHref = `/pro/fiches/${listing.id}`;

  const [categoriesResponse, communesResponse] = editors
    ? await Promise.all([
        apiFetch(`/categories?entityType=${listing.entityType}`),
        apiFetch("/communes"),
      ])
    : [null, null];
  const { categories } = categoriesResponse?.ok
    ? ((await categoriesResponse.json()) as { categories: Category[] })
    : { categories: [] };
  const { communes } = communesResponse?.ok
    ? ((await communesResponse.json()) as { communes: Commune[] })
    : { communes: [] };
  // The catalogue of the listing's category, to tick its services.
  const categorySlug = categories.find((c) => c.id === shown.category.id)?.slug;
  const servicesResponse =
    editors && categorySlug
      ? await apiFetch(`/services?category=${encodeURIComponent(categorySlug)}`)
      : null;
  const { services: catalogue } = servicesResponse?.ok
    ? ((await servicesResponse.json()) as { services: CatalogueService[] })
    : { services: [] };
  const position = location ? positionText(location, t) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-4">
      <PageHeader
        title={t("Ma fiche", "My listing")}
        backHref="/pro"
        backLabel={t("Retour à mon espace pro", "Back to my pro space")}
      />

      <section className="card flex items-center gap-3">
        <AvatarPicker
          listingId={listing.id}
          avatar={listing.avatar}
          category={listing.category}
          photoUrl={
            listing.coverPhotoId
              ? `/api/v1/pro/listings/${listing.id}/media/${listing.coverPhotoId}`
              : null
          }
          image={
            listing.iconImage && {
              ...listing.iconImage,
              url: `/api/v1/pro/listings/${listing.id}/media/${listing.iconImage.id}`,
            }
          }
        />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <h1 className="w-full truncate text-lg font-semibold">
            {listing.name}
          </h1>
          <p className="w-full truncate text-sm text-muted">
            {categoryName(ui, listing.category)}
          </p>
          <StatusBadge status={listing.status} lang={ui.lang} />
          {listing.avatar === "image" &&
            listing.iconImage?.status === "PENDING" && (
              <p className="text-xs text-muted">
                {t(
                  "Icône en attente de validation : le public voit le dessin de votre catégorie en attendant.",
                  "Icon awaiting approval: meanwhile the public sees your category's drawing.",
                )}
              </p>
            )}
          {listing.avatar === "image" &&
            listing.iconImage?.status === "REJECTED" && (
              <p className="text-xs text-danger">
                {t("Icône refusée", "Icon refused")}
                {listing.iconImage.rejectionReason &&
                  t(" : ", ": ") + listing.iconImage.rejectionReason}
                {t(". Choisissez-en une autre.", ". Choose another one.")}
              </p>
            )}
        </div>
      </section>

      {suspended && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          <p className="font-semibold">
            {t(
              "Votre fiche est suspendue par l'équipe CornerGood. Motif :",
              "Your listing is suspended by the CornerGood team. Reason:",
            )}
          </p>
          {listing.suspension && (
            <p className="whitespace-pre-line">{listing.suspension.reason}</p>
          )}
          <p>
            {t(
              "Le public ne la voit plus. Corrigez ce qui est demandé avec « Modifier ma fiche » : l'équipe vérifiera, puis la remettra en ligne.",
              "The public no longer sees it. Correct what is asked with “Edit my listing”: the team will check, then put it back online.",
            )}
          </p>
        </div>
      )}

      {live && listing.revision && (
        <RevisionNotice
          listingId={listing.id}
          revision={listing.revision}
          showApproved={recent(listing.revision.decidedAt)}
          suspended={suspended}
        />
      )}

      {live && !editing && (
        <div className="flex flex-col gap-2">
          {!deletionPending && (
            <Link href={`${editHref}?modifier=1`} className="btn-primary">
              <Icon name="pencil" size={18} />
              {t("Modifier ma fiche", "Edit my listing")}
            </Link>
          )}
          {published && (
            <Link href={`/fiches/${listing.slug}`} className="btn-secondary">
              <Icon name="share" size={18} />
              {t("Voir la page publique", "See the public page")}
            </Link>
          )}
          {published && (
            <Link href={`${editHref}/affiche`} className="btn-secondary">
              <Icon name="photo" size={18} />
              {t("Mon affiche avec QR code", "My poster with a QR code")}
            </Link>
          )}
        </div>
      )}

      {editing && (
        <div className="flex flex-col gap-2 rounded-xl bg-cream px-3 py-2 text-sm text-brown">
          <p>
            {suspended
              ? t(
                  "Modifiez ce qui doit être corrigé, puis envoyez. L'équipe CornerGood vérifie, puis remet votre fiche en ligne. Les photos s'ajoutent et se retirent directement, dans la partie Photos.",
                  "Change what needs correcting, then send. The CornerGood team checks, then puts your listing back online. Photos are added and removed directly, in the Photos part.",
                )
              : t(
                  "Modifiez ce qui doit changer, puis envoyez. L'équipe CornerGood vérifie avant que ce soit public ; en attendant, votre fiche reste visible telle qu'elle est. Les photos s'ajoutent et se retirent directement, dans la partie Photos.",
                  "Change what needs changing, then send. The CornerGood team checks before it is public; meanwhile, your listing stays visible as it is. Photos are added and removed directly, in the Photos part.",
                )}
          </p>
          <Link
            href={editHref}
            className="self-start font-medium text-accent underline"
          >
            {t("Terminer", "Done")}
          </Link>
        </div>
      )}

      {listing.status === "PENDING" && (
        <p role="status" className="notice-success">
          {t(
            "Votre fiche est envoyée. Elle sera publiée une fois vérifiée ; vous verrez la décision ici.",
            "Your listing is sent. It will be published once checked; you will see the decision here.",
          )}
        </p>
      )}

      {listing.assisted && (
        <p
          role="status"
          className="flex gap-2 rounded-xl bg-foreground/5 px-3 py-2.5 text-sm"
        >
          <Icon name="user" size={18} className="mt-0.5 shrink-0 text-muted" />
          {t(
            "Fiche créée pour un acteur sans compte, avec son accord. Vous la complétez et la mettez à jour pour lui.",
            "Listing created for an actor without an account, with their consent. You complete and update it for them.",
          )}
        </p>
      )}

      {listing.changeRequest && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-warn-bg px-3 py-2 text-sm text-warn"
        >
          <p className="font-semibold">
            {t(
              "L'équipe CornerGood vous demande quelques corrections :",
              "The CornerGood team asks you for a few corrections:",
            )}
          </p>
          <p className="whitespace-pre-line">{listing.changeRequest.reason}</p>
          <p>
            {t(
              "Corrigez la fiche ci-dessous, puis renvoyez-la pour validation.",
              "Correct the listing below, then send it again for approval.",
            )}
          </p>
        </div>
      )}

      {listing.teamEdit && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-foreground/5 px-3 py-2 text-sm"
        >
          <p className="font-semibold">
            {t(
              `L'équipe CornerGood a corrigé votre fiche le ${formatDate(listing.teamEdit.at, ui.lang)} :`,
              `The CornerGood team corrected your listing on ${formatDate(listing.teamEdit.at, ui.lang)}:`,
            )}
          </p>
          <p className="whitespace-pre-line">{listing.teamEdit.reason}</p>
        </div>
      )}

      {listing.rejection && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          <p className="font-semibold">
            {listing.status === "REJECTED"
              ? t(
                  "Votre fiche n'a pas été publiée. Motif :",
                  "Your listing was not published. Reason:",
                )
              : t(
                  "Motif du refus, à corriger avant de renvoyer :",
                  "Reason for the refusal, to correct before sending again:",
                )}
          </p>
          <p className="whitespace-pre-line">{listing.rejection.reason}</p>
          {listing.status === "REJECTED" && (
            <p>
              {t(
                "Corrigez la fiche ci-dessous, puis renvoyez-la pour validation.",
                "Correct the listing below, then send it again for approval.",
              )}
            </p>
          )}
        </div>
      )}

      {photos ? (
        <div className="card">
          <PhotoSection
            listingId={listing.id}
            initialPhotos={photos}
            editable={editors}
            published={live}
            locationType={location?.type ?? null}
          />
        </div>
      ) : (
        <p role="alert" className="notice-error">
          {t(
            "Les photos sont indisponibles pour le moment.",
            "The photos are unavailable for now.",
          )}
        </p>
      )}

      {location && (
        <section className="card flex flex-col">
          <h2 className="mb-1 font-semibold">{t("Emplacement", "Location")}</h2>
          <InfoRow icon="store" label={t("Lieu", "Place")}>
            {t(LOCATION_LABELS, LOCATION_LABELS_EN)[location.type]}
          </InfoRow>
          <InfoRow icon="pin" label={t("Commune", "Commune")}>
            {location.commune.name}
          </InfoRow>
          {position && (
            <InfoRow icon="locate" label={t("Position", "Position")}>
              {position}
              {location.visibility === "APPROXIMATE" && (
                <span className="block text-xs text-muted">
                  {t(
                    "Visible par vous seul : le public voit un secteur d'environ 500 m.",
                    "Visible to you only: the public sees an area of about 500 m.",
                  )}
                </span>
              )}
            </InfoRow>
          )}
          {location.addressHint && (
            <InfoRow icon="flag" label={t("Repère", "Landmark")}>
              {location.addressHint}
            </InfoRow>
          )}
          {location.servedCommunes.length > 0 && (
            <InfoRow icon="route" label={t("Intervient à", "Works in")}>
              {location.servedCommunes.map((c) => c.name).join(", ")}
            </InfoRow>
          )}
        </section>
      )}
      {editors && shown.location && communes.length > 0 && (
        <div className="card">
          <LocationEditor
            listingId={listing.id}
            location={shown.location}
            communes={communes}
            published={live}
          />
        </div>
      )}

      {editors ? (
        <>
          <div className="card">
            <ServicesEditor
              listingId={listing.id}
              catalogue={catalogue}
              initial={shown.services}
              published={live}
            />
          </div>
          <div className="card">
            <DetailsForm
              listing={shown}
              categories={categories}
              published={live}
            />
          </div>
        </>
      ) : (
        <>
          <section className="card flex flex-col">
            <h2 className="mb-1 font-semibold">
              {t("Informations", "Details")}
            </h2>
            {listing.description && (
              <p className="mb-1 whitespace-pre-line text-sm">
                {listing.description}
              </p>
            )}
            {listing.phone && (
              <InfoRow icon="phone" label={t("Téléphone", "Phone")}>
                {listing.phone}
              </InfoRow>
            )}
            {listing.whatsapp && (
              <InfoRow icon="whatsapp" label="WhatsApp">
                {listing.whatsapp}
              </InfoRow>
            )}
            {listing.email && (
              <InfoRow icon="mail" label={t("E-mail", "Email")}>
                {listing.email}
              </InfoRow>
            )}
            {presentLinks(listing.links).map(({ kind, url }) => (
              <InfoRow
                key={kind}
                icon={LINK_FIELDS[kind].icon}
                label={linkLabel(kind, ui.lang)}
              >
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline"
                >
                  {shortLink(kind, url, ui.lang)}
                </a>
              </InfoRow>
            ))}
          </section>
          {listing.services.length > 0 && (
            <section className="card">
              <ServicesList services={listing.services} />
            </section>
          )}
          {listing.openingHours && (
            <section className="card">
              <OpeningHoursTable
                hours={listing.openingHours}
                days={ui.days}
                closed={ui.closedDay}
                caption={ui.hoursCaption}
                time={ui.time}
              />
            </section>
          )}
        </>
      )}

      {(editable || live) && !deletionPending && (
        <DeleteListing
          listingId={listing.id}
          published={published}
          suspended={suspended}
          hasPendingChange={listing.revision?.status === "PENDING"}
        />
      )}
    </main>
  );
}

/** One line of a card: an icon, a small label, the value under it. */
function InfoRow({
  icon,
  label,
  children,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-1.5">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-accent">
        <Icon name={icon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted">{label}</p>
        <div className="break-words text-sm text-brown">{children}</div>
      </div>
    </div>
  );
}
