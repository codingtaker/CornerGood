"use client";

import Link from "next/link";
import { ArtDrawing, avatarArt } from "@/components/category-art";
import { Icon } from "@/components/icon";
import { useUi } from "@/components/lang-provider";
import type { SearchResult } from "@/lib/search";
import { categoryName } from "@/lib/ui-text";

/**
 * A listing as a small card for a row that scrolls (ADR-109): its photo or
 * its category's drawing, its name, its category, then where it is, with
 * « Ouvert » in green when its hours say so. Two and a half fit on a phone.
 */
export function CompactCard({
  result,
  priority = false,
  note,
}: {
  result: SearchResult;
  priority?: boolean;
  /** A word of the team, in quotes (« Cette semaine », ADR-112). */
  note?: string | null;
}) {
  const ui = useUi();
  return (
    <Link
      href={`/fiches/${encodeURIComponent(result.slug)}`}
      className="card flex h-full flex-col gap-2 p-2 focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="relative block">
        {result.coverPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={result.coverPhotoUrl}
            alt=""
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            className="aspect-[4/3] w-full rounded-xl bg-line object-cover"
          />
        ) : (
          <span className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-cream">
            <ArtDrawing
              art={avatarArt(
                result.avatar,
                result.category.slug,
                result.category.parentSlug,
              )}
              size={64}
            />
          </span>
        )}
        {result.verificationStatus === "VERIFIED" && (
          <span
            title={ui.card.verified}
            className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-surface text-ok shadow-soft"
          >
            <Icon name="check" size={14} />
            <span className="sr-only">{ui.card.verified}</span>
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 px-0.5 pb-0.5">
        <span className="truncate text-sm font-semibold text-brown">
          {result.name}
        </span>
        <span className="truncate text-xs text-muted">
          {categoryName(ui, result.category)}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-xs">
          {result.openNow && (
            <span className="shrink-0 font-medium text-ok">
              {ui.card.open} ·
            </span>
          )}
          <span className="truncate text-muted">{result.commune.name}</span>
        </span>
        {note && (
          <span className="mt-0.5 line-clamp-2 text-xs text-accent italic">
            « {note} »
          </span>
        )}
      </span>
    </Link>
  );
}
