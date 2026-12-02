import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { CategoryArt } from "@/components/category-art";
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
import { OpeningHoursTable } from "../../listing-extras";
import { ReportForm } from "./report-form";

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

  // One square per thing the listing allows, call first.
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
    ...(location
      ? [{ icon: "pin" as const, label: ui.listing.location, href: "#ou" }]
      : []),
    ...(listing.openingHours
      ? [{ icon: "clock" as const, label: ui.listing.hours, href: "#horaires" }]
      : []),
    ...(listing.photos.length > 0
      ? [{ icon: "photo" as const, label: ui.listing.photos, href: "#photos" }]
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
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-5 pb-32">
        <PageHeader
          title=""
          backHref="/recherche"
          backLabel={ui.listing.back}
        />

        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">{ui.listing.welcome}</p>
          <h1 className="text-2xl leading-tight font-semibold">
            {listing.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-medium">
            <span className="flex items-center gap-1.5">
              <CategoryArt
                slug={listing.category.slug}
                parentSlug={parentSlug}
                size={26}
              />
              {categoryName(ui, listing.category)}
              {listing.entityType === "COMMUNITY" &&
                ` · ${ui.listing.community}`}
            </span>
            <OpenNow hours={listing.openingHours} />
          </div>
          {listing.verificationStatus === "VERIFIED" && (
            <p className="flex items-center gap-1 text-sm font-semibold text-ok">
              <Icon name="check" size={16} />
              {ui.listing.verified}
            </p>
          )}
        </div>

        {cover ? (
          // Approved photos only; cached briefly, no next/image optimisation.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            id="photos"
            src={photo(cover.id)}
            alt={ui.listing.photo(listing.name)}
            className="aspect-[4/3] w-full scroll-mt-4 rounded-2xl bg-line object-cover shadow-soft"
          />
        ) : (
          // No photo: the drawing of its category, light on a slow network.
          <div className="flex aspect-[16/9] w-full items-center justify-center rounded-2xl bg-cream">
            <CategoryArt
              slug={listing.category.slug}
              parentSlug={parentSlug}
              size={120}
            />
          </div>
        )}

        <ListingActions actions={actions} />

        {location && (
          // Without a map (a mobile activity), "Où ?" leads here.
          <div
            id={location.position ? undefined : "ou"}
            className="flex scroll-mt-4 flex-col gap-1"
          >
            <p className="text-sm text-muted">{ui.listing.locatedIn}</p>
            <p className="text-lg font-semibold text-brown">
              {location.type === "MOBILE"
                ? location.servedCommunes.map((c) => c.name).join(", ")
                : location.commune.name}
            </p>
            <p className="flex items-start gap-1.5">
              <Icon
                name="pin"
                size={20}
                className="mt-0.5 shrink-0 text-accent"
              />
              {location.type === "FIXED" &&
                (location.addressHint || ui.listing.area)}
              {location.type === "HOME_BASED" && ui.listing.homeBased}
              {location.type === "MOBILE" && ui.listing.mobile}
            </p>
          </div>
        )}

        {listing.description && <ReadMore text={listing.description} />}

        {(listing.phone || listing.whatsapp || listing.email) && (
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {listing.phone && (
              <span className="flex items-center gap-1">
                <Icon name="phone" size={16} className="text-accent" />
                {displayPhone(listing.phone)}
              </span>
            )}
            {listing.whatsapp && (
              <span className="flex items-center gap-1">
                <Icon name="whatsapp" size={16} className="text-accent" />
                {displayPhone(listing.whatsapp)}
              </span>
            )}
            {listing.email && (
              <a
                href={`mailto:${listing.email}`}
                className="flex items-center gap-1 text-accent underline"
              >
                <Icon name="mail" size={16} />
                {listing.email}
              </a>
            )}
          </p>
        )}

        {location?.position && (
          <section id="ou" className="flex scroll-mt-4 flex-col gap-3">
            <h2 className="text-lg font-semibold">{ui.listing.mapTitle}</h2>
            <div className="overflow-hidden rounded-2xl shadow-soft">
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
            {!location.approximate && (
              <a
                href={directionsLink(location.position)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary self-start text-accent"
              >
                <Icon name="route" size={20} />
                {ui.listing.directions}
              </a>
            )}
          </section>
        )}

        {listing.services.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">
              {ui.listing.servicesTitle}
            </h2>
            <div className="card">
              <ServicesHighlights services={listing.services} />
            </div>
          </section>
        )}

        {listing.openingHours && (
          <section id="horaires" className="flex scroll-mt-4 flex-col gap-3">
            <h2 className="text-lg font-semibold">{ui.listing.hoursTitle}</h2>
            <div className="card">
              <OpeningHoursTable
                hours={listing.openingHours}
                days={ui.days}
                closed={ui.closedDay}
                caption={ui.hoursCaption}
                time={ui.time}
              />
            </div>
          </section>
        )}

        {others.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">{ui.listing.photosTitle}</h2>
            <ul className="-mx-4 flex snap-x snap-mandatory gap-3 no-scrollbar overflow-x-auto px-4 pb-2">
              {others.map((other, index) => (
                <li key={other.id} className="w-[80%] shrink-0 snap-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo(other.id)}
                    alt={ui.listing.photoN(index + 2, listing.name)}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-2xl bg-line object-cover"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="text-sm text-muted">
          {ui.listing.updated(
            formatDate(listing.updatedAt, ui.lang === "en" ? "en-GB" : "fr-FR"),
          )}
        </p>
        <ReportForm slug={listing.slug} />
      </main>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </>
  );
}
