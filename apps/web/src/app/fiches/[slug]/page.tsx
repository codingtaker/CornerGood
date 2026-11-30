import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { BottomNav } from "@/components/bottom-nav";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { API_URL } from "@/lib/api-url";
import {
  callLink,
  directionsLink,
  displayPhone,
  whatsappLink,
} from "@/lib/contact-links";
import { formatDate, type PublicListing } from "@/lib/listings";
import { loadCategories } from "@/lib/reference-data";
import { ui } from "@/lib/ui-text";
import { ListingActions, OpenNow, type ListingAction } from "./listing-actions";
import { PlaceMapLoader } from "./place-map-loader";
import { OpeningHoursTable, ServicesList } from "../../listing-extras";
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
  const listing = await loadListing((await params).slug);
  if (!listing) return { title: "Fiche introuvable · CornerGood" };
  const where = listing.location ? ` à ${listing.location.commune.name}` : "";
  const description = `${listing.category.name}${where}. Sur CornerGood, les activités du Grand Lomé.`;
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
        text: `${listing.name} · ${listing.category.name} sur CornerGood`,
      },
    },
  ];

  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-6 pb-28">
        <Link href="/" className="text-sm font-semibold text-accent">
          CornerGood
        </Link>

        {cover && (
          // Approved photos only; cached briefly, no next/image optimisation.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            id="photos"
            src={photo(cover.id)}
            alt={`Photo : ${listing.name}`}
            className="aspect-[4/3] w-full scroll-mt-4 rounded-2xl bg-foreground/5 object-cover"
          />
        )}

        <div className="flex items-start gap-3">
          <CategoryArt
            slug={listing.category.slug}
            parentSlug={parentSlug}
            size={64}
            className="shrink-0"
          />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold">{listing.name}</h1>
            <p className="font-medium">
              {listing.category.name}
              {listing.entityType === "COMMUNITY" && " · Lieu communautaire"}
            </p>
            <OpenNow hours={listing.openingHours} />
            {listing.verificationStatus === "VERIFIED" && (
              <p className="mt-1 text-sm font-medium text-green-800">
                Informations vérifiées par CornerGood
              </p>
            )}
          </div>
        </div>

        <ListingActions actions={actions} />

        {(listing.phone || listing.whatsapp) && (
          <p className="flex flex-wrap gap-x-4 text-sm">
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
          </p>
        )}

        {listing.email && (
          <a
            href={`mailto:${listing.email}`}
            className="self-start text-accent underline"
          >
            {listing.email}
          </a>
        )}

        {listing.description && (
          <p className="whitespace-pre-line">{listing.description}</p>
        )}

        {listing.services.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="checkCircle" size={22} className="text-accent" />
              Services
            </h2>
            <ServicesList services={listing.services} />
          </section>
        )}

        {listing.openingHours && (
          <section id="horaires" className="flex scroll-mt-4 flex-col gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="clock" size={22} className="text-accent" />
              Horaires
            </h2>
            <OpeningHoursTable hours={listing.openingHours} />
          </section>
        )}

        {location && (
          <section id="ou" className="flex scroll-mt-4 flex-col gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="pin" size={22} className="text-accent" />
              Où ?
            </h2>
            {location.type === "FIXED" && (
              <p>
                {location.commune.name}
                {location.addressHint && ` · ${location.addressHint}`}
              </p>
            )}
            {location.type === "HOME_BASED" && (
              <p>
                À domicile, secteur de {location.commune.name}. L&apos;adresse
                exacte se demande par téléphone.
              </p>
            )}
            {location.type === "MOBILE" && (
              <p>
                Se déplace chez ses clients :{" "}
                {location.servedCommunes.map((c) => c.name).join(", ")}.
              </p>
            )}
            {location.position && (
              <PlaceMapLoader
                point={location.position}
                approximate={location.approximate}
                label={
                  location.approximate
                    ? `Secteur de ${listing.name}`
                    : `Emplacement de ${listing.name}`
                }
              />
            )}
            {location.position && !location.approximate && (
              <a
                href={directionsLink(location.position)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center gap-2 self-start rounded-2xl border-2 border-accent px-4 font-semibold text-accent"
              >
                <Icon name="route" size={20} />
                {ui.listing.directions}
              </a>
            )}
          </section>
        )}

        {others.length > 0 && (
          <section className="grid grid-cols-2 gap-3">
            {others.map((other, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={other.id}
                src={photo(other.id)}
                alt={`Photo ${index + 2} : ${listing.name}`}
                loading="lazy"
                className="aspect-[4/3] w-full rounded-md bg-foreground/5 object-cover"
              />
            ))}
          </section>
        )}

        <p className="text-sm opacity-60">
          Mise à jour le {formatDate(listing.updatedAt)}
        </p>
        <ReportForm slug={listing.slug} />
      </main>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
    </>
  );
}
