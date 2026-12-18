"use client";

import Link from "next/link";
import { ArtDrawing, avatarArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import type { SearchResult } from "@/lib/search";
import { categoryName } from "@/lib/ui-text";

/**
 * A result as one compact row (ADR-110): a small picture on the left (its
 * photo, or its category's drawing), then its name with the verified mark,
 * its category, and « Ouvert » in green, where it is and how far. Four or
 * five fit on a phone, to compare at a glance; the whole row is the link.
 */
export function ResultRow({
  result,
  priority = false,
}: {
  result: SearchResult;
  priority?: boolean;
}) {
  const ui = useUi();
  const where = [
    result.commune.name,
    result.locationType === "MOBILE"
      ? ui.card.mobile
      : result.locationType === "HOME_BASED"
        ? ui.card.homeBased
        : "",
    result.distanceMeters !== null ? ui.distance(result.distanceMeters) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link
      href={`/fiches/${encodeURIComponent(result.slug)}`}
      className="card flex items-center gap-3 p-2 focus-visible:ring-2 focus-visible:ring-accent"
    >
      {result.coverPhotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={result.coverPhotoUrl}
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          className="h-18 w-18 shrink-0 rounded-xl bg-line object-cover"
        />
      ) : (
        <span className="flex h-18 w-18 shrink-0 items-center justify-center rounded-xl bg-cream">
          <ArtDrawing
            art={avatarArt(
              result.avatar,
              result.category.slug,
              result.category.parentSlug,
            )}
            size={48}
          />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate font-semibold text-brown">
            {result.name}
          </span>
          {result.verificationStatus === "VERIFIED" && (
            <span title={ui.card.verified} className="shrink-0 text-ok">
              <Icon name="checkCircle" size={16} />
              <span className="sr-only">{ui.card.verified}</span>
            </span>
          )}
        </span>
        <span className="truncate text-sm text-muted">
          {categoryName(ui, result.category)}
        </span>
        {result.matchedServices.length > 0 && (
          <span className="truncate text-sm text-accent">
            {result.matchedServices.join(", ")}
          </span>
        )}
        <span className="flex min-w-0 items-center gap-1 text-sm">
          {result.openNow !== null && (
            <span
              className={`shrink-0 font-medium ${result.openNow ? "text-ok" : "text-muted"}`}
            >
              {result.openNow ? ui.card.open : ui.card.closed}
              {where && " ·"}
            </span>
          )}
          <span className="truncate text-muted">{where}</span>
        </span>
      </span>
      <Icon name="chevronRight" size={20} className="shrink-0 text-accent" />
    </Link>
  );
}
