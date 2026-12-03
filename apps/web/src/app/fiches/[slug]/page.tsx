import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CategoryArt } from "@/components/category-art";
import { ListingIcon } from "@/components/listing-icon";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { API_URL } from "@/lib/api-url";
import {
  callLink,
  directionsLink,
  displayPhone,
  whatsappLink,
} from "@/lib/contact-links";
import { formatDate, type PublicListing } from "@/lib/listings";
import { loadCategories } from "@/lib/reference-data";
import { getUi } from "@/lib/lang";
import { categoryName } from "@/lib/ui-text";
import {
  ListingActions,
  OpenNow,
  ReadMore,
  ServicesHighlights,
  type ListingAction,
} from "./listing-actions";
import { PlaceMapLoader } from "./place-map-loader";
import { ReportForm } from "./report-form";
import { WeekHours } from "./week-hours";

/**
 * The listing as anyone sees it (contract §4.2), the address shared on
 * WhatsApp. Read again at most every 60 seconds, as the API's cache says:
 * a suspended listing disappears quickly (ADR-022).
 */
const loadListing = cache(
  async (slug: string): Promise<PublicListing | null> => {
    const response = await fetch(
      `${API_URL}/listings/${encodeURIComponent(slug)}`,
      { next: { revalidate: 60 } },
    );
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`API answered ${response.status}`);
    return ((await response.json()) as { listing: PublicListing }).listing;
  },
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [listing, ui] = await Promise.all([
    loadListing((await params).slug),
    getUi(),
  ]);
  if (!listing) return { title: ui.listing.notFoundTitle };
  const description = ui.listing.metaDescription(
    categoryName(ui, listing.category),
    listing.location?.commune.name ?? "",
  );
  return {
    title: `${listing.name} · CornerGood`,
    description,
    openGraph: { title: listing.name, description, type: "website" },
  };
}

export default async function PublicListingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const listing = await loadListing((await params).slug);
  if (!listing) notFound();
  const ui = await getUi();
  // The parent of a subcategory, for its drawing (ADR-065).
  const categories = await loadCategories();
  const own = categories.find((c) => c.slug === listing.category.slug);
  const parentSlug =
    categories.find((c) => own?.parentId && c.id === own.parentId)?.slug ??
    null;

  const { location } = listing;
  const photo = (id: string) =>
    `/api/v1/listings/${encodeURIComponent(listing.slug)}/photos/${id}`;
  const [cover, ...others] = listing.photos;

  // One button per thing the listing allows, call first. Hours and photos
  // follow just below, without a button of their own.
  const exactPoint =
    location?.position && !location.approximate ? location.position : null;
  const actions: ListingAction[] = [
    ...(listing.phone
      ? [
          {
            icon: "phone" as const,
            label: ui.listing.call,
            href: callLink(listing.phone),
            primary: true,
          },
        ]
      : []),
    ...(listing.whatsapp
      ? [
          {
            icon: "whatsapp" as const,
            label: ui.listing.whatsapp,
            href: whatsappLink(listing.whatsapp, listing.name),
            external: true,
          },
        ]
      : []),
    ...(exactPoint
      ? [
          {
            icon: "route" as const,
            label: ui.listing.directions,
            href: directionsLink(exactPoint),
            external: true,
          },
        ]
      : location
        ? [{ icon: "pin" as const, label: ui.listing.location, href: "#ou" }]
        : []),
    {
      icon: "share" as const,
      label: ui.listing.share,
      share: {
        title: listing.name,
        text: ui.listing.shareText(
          listing.name,
          categoryName(ui, listing.category),
        ),
      },
    },
  ];

  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
        <PageHeader
          title=""
          backHref="/recherche"
          backLabel={ui.listing.back}
        />

        {cover ? (
          // Approved photos only; cached briefly, no next/image optimisation.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            id="photos"
            src={photo(cover.id)}
            alt={ui.listing.photo(listing.name)}
            className="aspect-[16/10] w-full scroll-mt-4 rounded-2xl bg-line object-cover"
          />
        ) : (
          // No photo: the drawing of its category, light on a slow network.
          <div className="flex aspect-[5/2] w-full items-center justify-center rounded-2xl border border-line bg-cream">
            <CategoryArt
              slug={listing.category.slug}
              parentSlug={parentSlug}
              size={80}
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <ListingIcon
              avatar={listing.avatar}
              category={{ slug: listing.category.slug, parentSlug }}
              photoUrl={cover ? photo(cover.id) : null}
              imageUrl={listing.iconImageId ? photo(listing.iconImageId) : null}
              size={44}
            />
            <h1 className="min-w-0 flex-1 text-xl leading-snug font-semibold">
              {listing.name}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-muted">
            <span className="flex items-center gap-1.5">
              <CategoryArt
                slug={listing.category.slug}
                parentSlug={parentSlug}
                size={20}
              />
              {categoryName(ui, listing.category)}
              {listing.entityType === "COMMUNITY" &&
                ` · ${ui.listing.community}`}
            </span>
            <OpenNow hours={listing.openingHours} />
          </div>
          {listing.verificationStatus === "VERIFIED" && (
            <p className="flex items-center gap-1 text-sm font-medium text-ok">
              <Icon name="check" size={16} />
              {ui.listing.verified}
            </p>
          )}
        </div>

        <ListingActions actions={actions} />

        {listing.description && <ReadMore text={listing.description} />}

        {(location || listing.phone || listing.whatsapp || listing.email) && (
          <ul className="card flex flex-col divide-y divide-line py-1 text-sm">
            {location && (
              // Without a map (a mobile activity), "Où ?" leads here.
              <li
                id={location.position ? undefined : "ou"}
                className="flex scroll-mt-4 items-start gap-3 py-2.5"
              >
                <Icon
                  name="pin"
                  size={18}
                  className="mt-0.5 shrink-0 text-accent"
                />
                <span className="flex flex-col">
                  <span className="font-medium text-brown">
                    {location.type === "MOBILE"
                      ? location.servedCommunes.map((c) => c.name).join(", ")
                      : location.commune.name}
                  </span>
                  <span className="text-muted">
                    {location.type === "FIXED" &&
                      (location.addressHint || ui.listing.area)}
                    {location.type === "HOME_BASED" && ui.listing.homeBased}
                    {location.type === "MOBILE" && ui.listing.mobile}
                  </span>
                </span>
              </li>
            )}
            {listing.phone && (
              <li className="flex items-center gap-3 py-2.5">
                <Icon name="phone" size={18} className="shrink-0 text-accent" />
                {displayPhone(listing.phone)}
              </li>
            )}
            {listing.whatsapp && (
              <li className="flex items-center gap-3 py-2.5">
                <Icon
                  name="whatsapp"
                  size={18}
                  className="shrink-0 text-accent"
                />
                {displayPhone(listing.whatsapp)}
              </li>
            )}
            {listing.email && (
              <li className="flex items-center gap-3 py-2.5">
                <Icon name="mail" size={18} className="shrink-0 text-accent" />
                <a
                  href={`mailto:${listing.email}`}
                  className="truncate text-accent underline"
                >
                  {listing.email}
                </a>
              </li>
            )}
          </ul>
        )}

        {location?.position && (
          <section id="ou" className="flex scroll-mt-4 flex-col gap-3">
            <h2 className="text-base font-semibold">{ui.listing.mapTitle}</h2>
            <div className="overflow-hidden rounded-2xl border border-line">
              <PlaceMapLoader
                point={location.position}
                approximate={location.approximate}
                label={
                  location.approximate
                    ? ui.listing.sectorOf(listing.name)
                    : ui.listing.placeOf(listing.name)
                }
              />
            </div>
          </section>
        )}

        {listing.services.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">
              {ui.listing.servicesTitle}
            </h2>
            <div className="card">
              <ServicesHighlights services={listing.services} />
            </div>
          </section>
        )}

        {listing.openingHours && (
          <section id="horaires" className="flex scroll-mt-4 flex-col gap-3">
            <h2 className="text-base font-semibold">{ui.listing.hoursTitle}</h2>
            <div className="card px-2 py-1">
              <WeekHours hours={listing.openingHours} />
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-base font-semibold">
              {ui.listing.photosTitle}
            </h2>
            <ul className="-mx-4 flex snap-x snap-mandatory gap-2 no-scrollbar overflow-x-auto px-4 pb-2">
              {others.map((other, index) => (
                <li key={other.id} className="w-[80%] shrink-0 snap-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo(other.id)}
                    alt={ui.listing.photoN(index + 2, listing.name)}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-xl bg-line object-cover"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-xs text-muted">
          {ui.listing.updated(
            formatDate(listing.updatedAt, ui.lang === "en" ? "en-GB" : "fr-FR"),
          )}
        </p>
        <ReportForm slug={listing.slug} />
      </main>
    </>
  );
}
