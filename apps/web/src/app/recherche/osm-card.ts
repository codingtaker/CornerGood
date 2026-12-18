import { directionsLink } from "@/lib/contact-links";
import type { OsmPlace } from "@/lib/osm-places";
import type { UiText } from "@/lib/ui-text";

/** How far it is from the visitor, when the map knows where they are. */
export function awayLine(away: string | null): HTMLElement[] {
  if (!away) return [];
  const line = document.createElement("span");
  line.className = "text-sm font-medium text-brown";
  line.textContent = away;
  return [line];
}

/**
 * The card of a place known by OpenStreetMap only (ADR-094): its name, the
 * way to it, and an invitation to whoever runs it. Built from nodes too.
 */
export function osmCard(
  place: OsmPlace,
  ui: UiText,
  away: string | null = null,
): HTMLElement {
  const box = document.createElement("div");
  // Left-aligned, in the card at the bottom of the map (ADR-114).
  box.className = "flex flex-col items-start gap-1 pr-8 text-left";
  const name = document.createElement("strong");
  name.className = "text-base leading-snug font-semibold text-brown";
  name.textContent = place.name;
  const kind = document.createElement("span");
  kind.className = "text-sm text-muted";
  kind.textContent = place.kind;
  const source = document.createElement("span");
  source.className = "text-xs text-muted";
  source.textContent = ui.map.osmUnverified;
  const way = document.createElement("a");
  way.href = directionsLink(place);
  // The map stays open behind.
  way.target = "_blank";
  way.rel = "noopener noreferrer";
  way.textContent = ui.listing.directions;
  way.className =
    "mt-2 flex min-h-10 w-full items-center justify-center rounded-lg bg-accent px-3 text-sm font-medium text-on-accent";
  box.append(name, kind, ...awayLine(away), source, way);
  if (!place.publicPlace) {
    const claim = document.createElement("a");
    claim.href = "/inscription";
    claim.textContent = ui.map.osmClaim;
    claim.className =
      "flex min-h-10 items-center text-sm font-medium text-accent underline underline-offset-2";
    box.append(claim);
  }
  return box;
}
