import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { LINK_FIELDS, presentLinks, shortLink } from "@/lib/links";
import {
  LOCATION_LABELS,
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

export const metadata: Metadata = { title: "Ma fiche · CornerGood" };

/** How the position was taken, in words rather than coordinates. */
function positionText(location: NonNullable<OwnListing["location"]>) {
  if (!location.point) return null;
  if (location.source === "MANUAL_PIN") return "Placée à la main sur la carte";
  if (location.source === "ADMIN") return "Placée par l'équipe CornerGood";
  return location.accuracyM !== null
    ? `Relevée sur place, à ${location.accuracyM} m près`
    : "Relevée sur place";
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

  const response = await apiFetch(`/pro/listings/${encodeURIComponent(id)}`);
  if (response.status === 404) notFound();
  if (!response.ok) {
    return (
      <main className="mx-auto max-w-md px-4 py-8">
        <p role="alert">La fiche est indisponible pour le moment.</p>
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
  // A published listing is changed on demand; the change waits for the
  // administrator (ADR-008), and the editors show it while it waits.
  // A request to delete it waits: nothing else can change meanwhile.
  const deletionPending =
    listing.revision?.status === "PENDING" &&
    listing.revision.proposed.deletion === true;
  const editing = published && !deletionPending && modifier !== undefined;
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
  const position = location ? positionText(location) : null;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 py-4">
      <PageHeader
        title="Ma fiche"
        backHref="/pro"
        backLabel="Retour à mon espace pro"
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
            {listing.category.name}
          </p>
          <StatusBadge status={listing.status} />
          {listing.avatar === "image" &&
            listing.iconImage?.status === "PENDING" && (
              <p className="text-xs text-muted">
                Icône en attente de validation : le public voit le dessin de
                votre catégorie en attendant.
              </p>
            )}
          {listing.avatar === "image" &&
            listing.iconImage?.status === "REJECTED" && (
              <p className="text-xs text-danger">
                Icône refusée
                {listing.iconImage.rejectionReason &&
                  ` : ${listing.iconImage.rejectionReason}`}
                . Choisissez-en une autre.
              </p>
            )}
        </div>
      </section>

      {published && listing.revision && (
        <RevisionNotice
          listingId={listing.id}
          revision={listing.revision}
          showApproved={recent(listing.revision.decidedAt)}
        />
      )}

      {published && !editing && (
        <div className="flex flex-col gap-2">
          {!deletionPending && (
            <Link href={`${editHref}?modifier=1`} className="btn-primary">
              <Icon name="pencil" size={18} />
              Modifier ma fiche
            </Link>
          )}
          <Link href={`/fiches/${listing.slug}`} className="btn-secondary">
            <Icon name="share" size={18} />
            Voir la page publique
          </Link>
        </div>
      )}

      {editing && (
        <div className="flex flex-col gap-2 rounded-xl bg-cream px-3 py-2 text-sm text-brown">
          <p>
            Modifiez ce qui doit changer, puis envoyez. L&apos;équipe CornerGood
            vérifie avant que ce soit public ; en attendant, votre fiche reste
            visible telle qu&apos;elle est. Les photos s&apos;ajoutent et se
            retirent directement, dans la partie Photos.
          </p>
          <Link
            href={editHref}
            className="self-start font-medium text-accent underline"
          >
            Terminer
          </Link>
        </div>
      )}

      {listing.status === "PENDING" && (
        <p role="status" className="notice-success">
          Votre fiche est envoyée. Elle sera publiée une fois vérifiée ; vous
          verrez la décision ici.
        </p>
      )}

      {listing.rejection && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger"
        >
          <p className="font-semibold">
            {listing.status === "REJECTED"
              ? "Votre fiche n'a pas été publiée. Motif :"
              : "Motif du refus, à corriger avant de renvoyer :"}
          </p>
          <p className="whitespace-pre-line">{listing.rejection.reason}</p>
          {listing.status === "REJECTED" && (
            <p>
              Corrigez la fiche ci-dessous, puis renvoyez-la pour validation.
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
            published={published}
            locationType={location?.type ?? null}
          />
        </div>
      ) : (
        <p role="alert" className="notice-error">
          Les photos sont indisponibles pour le moment.
        </p>
      )}

      {location && (
        <section className="card flex flex-col">
          <h2 className="mb-1 font-semibold">Emplacement</h2>
          <InfoRow icon="store" label="Lieu">
            {LOCATION_LABELS[location.type]}
          </InfoRow>
          <InfoRow icon="pin" label="Commune">
            {location.commune.name}
          </InfoRow>
          {position && (
            <InfoRow icon="locate" label="Position">
              {position}
              {location.visibility === "APPROXIMATE" && (
                <span className="block text-xs text-muted">
                  Visible par vous seul : le public voit un secteur
                  d&apos;environ 500 m.
                </span>
              )}
            </InfoRow>
          )}
          {location.addressHint && (
            <InfoRow icon="flag" label="Repère">
              {location.addressHint}
            </InfoRow>
          )}
          {location.servedCommunes.length > 0 && (
            <InfoRow icon="route" label="Intervient à">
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
            published={published}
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
              published={published}
            />
          </div>
          <div className="card">
            <DetailsForm
              listing={shown}
              categories={categories}
              published={published}
            />
          </div>
        </>
      ) : (
        <>
          <section className="card flex flex-col">
            <h2 className="mb-1 font-semibold">Informations</h2>
            {listing.description && (
              <p className="mb-1 whitespace-pre-line text-sm">
                {listing.description}
              </p>
            )}
            {listing.phone && (
              <InfoRow icon="phone" label="Téléphone">
                {listing.phone}
              </InfoRow>
            )}
            {listing.whatsapp && (
              <InfoRow icon="whatsapp" label="WhatsApp">
                {listing.whatsapp}
              </InfoRow>
            )}
            {listing.email && (
              <InfoRow icon="mail" label="E-mail">
                {listing.email}
              </InfoRow>
            )}
            {presentLinks(listing.links).map(({ kind, url }) => (
              <InfoRow
                key={kind}
                icon={LINK_FIELDS[kind].icon}
                label={LINK_FIELDS[kind].label}
              >
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent underline"
                >
                  {shortLink(kind, url)}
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
              <OpeningHoursTable hours={listing.openingHours} />
            </section>
          )}
        </>
      )}

      {(editable || published) && !deletionPending && (
        <DeleteListing
          listingId={listing.id}
          published={published}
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
