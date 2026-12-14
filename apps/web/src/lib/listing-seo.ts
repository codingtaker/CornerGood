import { DAYS, type Day, type PublicListing } from "./listings";
import { presentLinks } from "./links";

const SCHEMA_DAYS: Record<Day, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** The public address of a listing, without any parameter (its canonical). */
export function listingUrl(site: string, slug: string): string {
  return `${site}/fiches/${encodeURIComponent(slug)}`;
}

/** The address of the cover photo, for the preview of a shared link. */
export function coverUrl(site: string, listing: PublicListing): string | null {
  const cover =
    listing.photos.find((photo) => photo.isCover) ?? listing.photos[0];
  return cover
    ? `${site}/api/v1/listings/${encodeURIComponent(listing.slug)}/photos/${cover.id}`
    : null;
}

/**
 * What Google reads to understand that a listing is a local business
 * (schema.org LocalBusiness, ADR-105): only what the page shows the public.
 * An activity at home gives its commune and the communes it serves, never a
 * point nor a street.
 */
export function listingJsonLd(
  site: string,
  listing: PublicListing,
): Record<string, unknown> {
  const { location } = listing;
  const exact = location?.position && !location.approximate;
  const hours = listing.openingHours
    ? DAYS.flatMap((day) =>
        (listing.openingHours?.[day] ?? []).map(([opens, closes]) => ({
          "@type": "OpeningHoursSpecification",
          dayOfWeek: `https://schema.org/${SCHEMA_DAYS[day]}`,
          opens,
          closes,
        })),
      )
    : [];
  const links = presentLinks(listing.links).map((link) => link.url);
  const image = coverUrl(site, listing);
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: listing.name,
    url: listingUrl(site, listing.slug),
    ...(listing.description ? { description: listing.description } : {}),
    ...(listing.phone ? { telephone: listing.phone } : {}),
    ...(image ? { image } : {}),
    ...(location
      ? {
          address: {
            "@type": "PostalAddress",
            ...(exact && location.addressHint
              ? { streetAddress: location.addressHint }
              : {}),
            addressLocality: location.commune.name,
            addressRegion: "Grand Lomé",
            addressCountry: "TG",
          },
        }
      : {}),
    ...(exact && location?.position
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: location.position.lat,
            longitude: location.position.lng,
          },
        }
      : {}),
    ...(location && location.servedCommunes.length > 0
      ? {
          areaServed: location.servedCommunes.map((commune) => ({
            "@type": "City",
            name: commune.name,
          })),
        }
      : {}),
    ...(hours.length > 0 ? { openingHoursSpecification: hours } : {}),
    ...(links.length > 0 ? { sameAs: links } : {}),
  };
}

/** JSON inside a <script>: no "<" that could close it early. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
