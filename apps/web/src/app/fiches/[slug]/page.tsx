import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CategoryArt } from "@/components/category-art";
import { ListingIcon } from "@/components/listing-icon";
import { Icon } from "@/components/icon";
import { InstallCard } from "@/components/install-app";
import { PageHeader } from "@/components/page-header";
import { API_URL } from "@/lib/api-url";
import {
  callLink,
  directionsLink,
  displayPhone,
  whatsappLink,
} from "@/lib/contact-links";
import { LINK_FIELDS, presentLinks, shortLink } from "@/lib/links";
import { formatDate, type PublicListing } from "@/lib/listings";
import {
  coverUrl,
  jsonForScript,
  listingJsonLd,
  listingUrl,
} from "@/lib/listing-seo";
import { loadNearby } from "@/lib/nearby";
import { siteUrl } from "@/lib/seo";
import { loadCategories } from "@/lib/reference-data";
import { getUi } from "@/lib/lang";
import { categoryName } from "@/lib/ui-text";
import {
  ListingActions,
  OpenNow,
  ReadMore,
  ServicesHighlights,
  TodayHours,
  type ListingAction,
  ContactLink,
} from "./listing-actions";
import { NearbyActors } from "./nearby-actors";
import { PhotoGallery } from "./photo-gallery";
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
  const site = siteUrl();
  const url = listingUrl(site, listing.slug);
  const image = coverUrl(site, listing);
  return {
    title: `${listing.name} · CornerGood`,
    description,
    // One address for Google, whatever ?src= the visitor came with (ADR-105).
    alternates: { canonical: url },
    openGraph: {
      title: listing.name,
      description,
      type: "website",
      url,
      // The cover photo in the preview of a link shared on WhatsApp.
      ...(image ? { images: [{ url: image }] } : {}),
    },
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
  const site = siteUrl();
  // The parent of a subcategory, for its drawing (ADR-065).
  const categories = await loadCategories();
  const own = categories.find((c) => c.slug === listing.category.slug);
  const parentSlug =
    categories.find((c) => own?.parentId && c.id === own.parentId)?.slug ??
    null;

  const { location } = listing;
  const photo = (id: string) =>
    `/api/v1/listings/${encodeURIComponent(listing.slug)}/photos/${id}`;
  const [cover] = listing.photos;
  const links = presentLinks(listing.links);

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
            contact: "PHONE" as const,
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
            contact: "WHATSAPP" as const,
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
            contact: "DIRECTIONS" as const,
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

  // Other actors of the commune, the same activity first (ADR-105).
  const nearby = listing.location
    ? await loadNearby(
        listing.slug,
        parentSlug ?? listing.category.slug,
        listing.location.commune.slug,
      )
    : [];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonForScript(listingJsonLd(site, listing)),
        }}
      />
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-4 pb-6">
        {/* The photo edge to edge, the way back on it (ADR-111). */}
        <div className="relative -mx-4 -mt-4">
          <div className="absolute inset-x-4 top-4 z-20">
            <PageHeader
              title=""
              backHref="/recherche"
              backLabel={ui.listing.back}
            />
          </div>
          {cover ? (
            // Approved photos only, the cover first.
            <PhotoGallery
              hero
              name={listing.name}
              photos={listing.photos.map((p) => ({
                id: p.id,
                src: photo(p.id),
              }))}
            />
          ) : (
            // No photo: the drawing of its category, light on a slow network.
            <div className="flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-cream to-brand/25 pb-8">
              <CategoryArt
                slug={listing.category.slug}
                parentSlug={parentSlug}
                size={96}
              />
            </div>
          )}
        </div>

        {/* Who, what, where, open: a card over the foot of the photo. */}
        <div className="card relative z-10 -mt-16 flex flex-col gap-2">
          <div className="flex items-center gap-3">
            {listing.iconImageId && (
              <ListingIcon
                avatar={listing.avatar}
                category={{ slug: listing.category.slug, parentSlug }}
                photoUrl={null}
                imageUrl={photo(listing.iconImageId)}
                size={44}
              />
            )}
            <h1 className="min-w-0 flex-1 text-xl leading-snug font-semibold text-brown">
              {listing.name}
              {listing.verificationStatus === "VERIFIED" && (
                <span
                  title={ui.card.verified}
                  className="ml-1.5 inline-block align-[-2px] text-ok"
                >
                  <Icon name="checkCircle" size={20} />
                  <span className="sr-only">{ui.card.verified}</span>
                </span>
              )}
            </h1>
          </div>
          <p className="text-sm text-muted">
            {[
              categoryName(ui, listing.category),
              listing.entityType === "COMMUNITY" ? ui.listing.community : "",
              location?.commune.name ?? "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <OpenNow hours={listing.openingHours} />
          </div>
          {listing.verificationStatus === "VERIFIED" && (
            <p className="flex items-center gap-1 text-xs font-medium text-ok">
              <Icon name="check" size={14} />
              {listing.verifiedAt
                ? ui.listing.verifiedOn(
                    new Date(listing.verifiedAt).toLocaleDateString(
                      ui.lang === "en" ? "en-GB" : "fr-FR",
                      {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                        timeZone: "Africa/Lome",
                      },
                    ),
                  )
                : ui.listing.verified}
            </p>
          )}
        </div>

        <ListingActions actions={actions} listing={listing.slug} />

        {listing.description && <ReadMore text={listing.description} />}

        {(location ||
          listing.openingHours ||
          listing.phone ||
          listing.whatsapp ||
          listing.email ||
          links.length > 0) && (
          <section className="flex flex-col gap-3" aria-labelledby="infos">
            <h2 id="infos" className="text-base font-semibold">
              {ui.listing.practical}
            </h2>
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
              {listing.openingHours && (
                // Today here, the whole week further down (ADR-111).
                <li className="flex items-center gap-3 py-2.5">
                  <Icon
                    name="clock"
                    size={18}
                    className="shrink-0 text-accent"
                  />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
                    <TodayHours hours={listing.openingHours} />
                    <a href="#horaires" className="font-medium text-accent">
                      {ui.listing.wholeWeek}
                    </a>
                  </span>
                </li>
              )}
              {listing.phone && (
                <li className="flex items-center gap-3 py-2.5">
                  <Icon
                    name="phone"
                    size={18}
                    className="shrink-0 text-accent"
                  />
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
                  <Icon
                    name="mail"
                    size={18}
                    className="shrink-0 text-accent"
                  />
                  <a
                    href={`mailto:${listing.email}`}
                    className="truncate text-accent underline"
                  >
                    {listing.email}
                  </a>
                </li>
              )}
              {links.map(({ kind, url }) => (
                <li key={kind} className="flex items-center gap-3 py-2.5">
                  <Icon
                    name={LINK_FIELDS[kind].icon}
                    size={18}
                    className="shrink-0 text-accent"
                  />
                  {/* Written by the professional, checked by the API and a moderator. */}
                  <ContactLink
                    listing={listing.slug}
                    channel={kind === "website" ? "WEBSITE" : undefined}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer nofollow ugc"
                    className="flex min-w-0 flex-1 items-center gap-2"
                    aria-label={ui.listing.openLink(
                      kind === "website"
                        ? ui.listing.website
                        : LINK_FIELDS[kind].label,
                      shortLink(kind, url),
                    )}
                  >
                    <span className="shrink-0 text-muted">
                      {kind === "website"
                        ? ui.listing.website
                        : LINK_FIELDS[kind].label}
                    </span>
                    <span className="truncate text-accent underline">
                      {shortLink(kind, url)}
                    </span>
                  </ContactLink>
                </li>
              ))}
            </ul>
          </section>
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

        <p className="text-xs text-muted">
          {ui.listing.updated(
            formatDate(listing.updatedAt, ui.lang === "en" ? "en-GB" : "fr-FR"),
          )}
        </p>
        <NearbyActors results={nearby} title={ui.listing.nearbyTitle} />
        {/* Reached from a shop's poster (ADR-091), or a shared link. */}
        <InstallCard />
        <ReportForm slug={listing.slug} />
      </main>
    </>
  );
}
