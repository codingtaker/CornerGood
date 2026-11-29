import Link from "next/link";
import { CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { formatDistance, type SearchResult } from "@/lib/search";
import { ui } from "@/lib/ui-text";

/**
 * A listing in a list, readable at a glance: its photo or the drawing of its
 * category, its name, the drawing and name of its category, where it is,
 * whether it is open, and a clear "Voir" button. The whole card is the link.
 */
export function ResultCard({ result }: { result: SearchResult }) {
  const where =
    result.locationType === "MOBILE"
      ? ui.card.mobile
      : result.locationType === "HOME_BASED"
        ? ui.card.homeBased
        : "";
  return (
    <Link
      href={`/fiches/${encodeURIComponent(result.slug)}`}
      className="flex items-center gap-3 rounded-2xl border border-foreground/10 bg-white p-3 shadow-sm focus-visible:ring-2 focus-visible:ring-accent"
    >
      {result.coverPhotoUrl ? (
        // Approved photos only; cached briefly, no next/image optimisation.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={result.coverPhotoUrl}
          alt=""
          loading="lazy"
          className="h-20 w-20 shrink-0 rounded-xl bg-foreground/5 object-cover"
        />
      ) : (
        <CategoryArt
          slug={result.category.slug}
          parentSlug={result.category.parentSlug}
          size={80}
          className="shrink-0"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-lg font-bold text-brown">
          {result.name}
        </span>
        <span className="flex items-center gap-1.5 text-sm">
          <CategoryArt
            slug={result.category.slug}
            parentSlug={result.category.parentSlug}
            size={22}
          />
          <span className="truncate">{result.category.name}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="flex items-center gap-1">
            <Icon name="pin" size={16} className="text-accent" />
            {[
              result.commune.name,
              where,
              result.distanceMeters !== null
                ? formatDistance(result.distanceMeters)
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <OpenBadge open={result.openNow} />
        </span>
        {result.matchedServices.length > 0 && (
          <span className="flex items-center gap-1 truncate text-sm text-accent">
            <Icon name="checkCircle" size={16} />
            <span className="truncate">
              {result.matchedServices.join(", ")}
            </span>
          </span>
        )}
        {result.verificationStatus === "VERIFIED" && (
          <span className="flex items-center gap-1 text-xs font-semibold text-green-800">
            <Icon name="check" size={14} />
            {ui.card.verified}
          </span>
        )}
      </div>
      <span className="flex min-h-12 shrink-0 flex-col items-center justify-center rounded-xl bg-accent px-3 text-xs font-semibold text-white">
        <Icon name="arrowRight" size={20} />
        {ui.card.see}
      </span>
    </Link>
  );
}

/** "Ouvert" or "Fermé" with the clock; nothing when the hours are unknown. */
export function OpenBadge({ open }: { open: boolean | null }) {
  if (open === null) return null;
  return (
    <span
      className={`flex items-center gap-1 font-semibold ${open ? "text-green-800" : "text-brown/80"}`}
    >
      <Icon name="clock" size={16} />
      {open ? ui.card.open : ui.card.closed}
    </span>
  );
}
