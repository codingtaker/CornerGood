"use client";

import Link from "next/link";
import { ArtDrawing, avatarArt, CategoryArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import type { SearchResult } from "@/lib/search";
import { categoryName } from "@/lib/ui-text";
import { useUi } from "@/components/lang-provider";

/**
 * A listing as a large white card, readable at a glance: its photo on top,
 * or, without one, the drawing of its category on a light panel (many
 * activities have no photo, and a drawing weighs nothing on a slow
 * connection). Then its name, its category, where it is, whether it is
 * open, and a clear "Voir". The whole card is the link.
 */
export function ResultCard({
  result,
  className = "",
  priority = false,
}: {
  result: SearchResult;
  className?: string;
  /**
   * The first card of a page: its photo is often the largest thing on
   * screen (LCP). Loaded at once and before the others (ADR-088); the rest
   * wait until they come near the screen.
   */
  priority?: boolean;
}) {
  const ui = useUi();
  const where =
    result.locationType === "MOBILE"
      ? ui.card.mobile
      : result.locationType === "HOME_BASED"
        ? ui.card.homeBased
        : "";
  return (
    <Link
      href={`/fiches/${encodeURIComponent(result.slug)}`}
      className={`card flex flex-col gap-3 p-3 focus-visible:ring-2 focus-visible:ring-accent ${className}`}
    >
      <div className="relative">
        {result.coverPhotoUrl ? (
          // Approved photos only; cached briefly, no next/image optimisation.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={result.coverPhotoUrl}
            alt=""
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className="aspect-[16/10] w-full rounded-xl bg-line object-cover"
          />
        ) : (
          <div className="flex aspect-[16/10] w-full items-center justify-center rounded-xl bg-cream">
            <ArtDrawing
              art={avatarArt(
                result.avatar,
                result.category.slug,
                result.category.parentSlug,
              )}
              size={96}
            />
          </div>
        )}
        {result.verificationStatus === "VERIFIED" && (
          <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-1 text-xs font-medium text-ok shadow-soft">
            <Icon name="check" size={14} />
            {ui.card.verified}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1 px-1">
        <span className="truncate text-base font-semibold text-brown">
          {result.name}
        </span>
        <span className="flex items-center gap-1.5 text-sm">
          <CategoryArt
            slug={result.category.slug}
            parentSlug={result.category.parentSlug}
            size={22}
          />
          <span className="truncate">{categoryName(ui, result.category)}</span>
        </span>
        {result.matchedServices.length > 0 && (
          <span className="flex items-center gap-1 text-sm text-accent">
            <Icon name="checkCircle" size={16} className="shrink-0" />
            <span className="truncate">
              {result.matchedServices.join(", ")}
            </span>
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-1 pb-1">
        <span className="flex min-w-0 items-center gap-1 text-sm text-muted">
          <Icon name="pin" size={16} className="shrink-0 text-accent" />
          <span className="truncate">
            {[
              result.commune.name,
              where,
              result.distanceMeters !== null
                ? ui.distance(result.distanceMeters)
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <OpenBadge open={result.openNow} />
          <span className="flex min-h-9 items-center gap-1 rounded-lg bg-brand/10 px-2.5 text-sm font-medium text-accent">
            {ui.card.see}
            <Icon name="arrowRight" size={16} />
          </span>
        </span>
      </div>
    </Link>
  );
}

/** "Ouvert" or "Fermé" as a small pill; nothing when the hours are unknown. */
export function OpenBadge({ open }: { open: boolean | null }) {
  const ui = useUi();
  if (open === null) return null;
  return (
    <span
      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
        open ? "bg-ok-bg text-ok" : "bg-line text-brown"
      }`}
    >
      <Icon name="clock" size={14} />
      {open ? ui.card.open : ui.card.closed}
    </span>
  );
}
