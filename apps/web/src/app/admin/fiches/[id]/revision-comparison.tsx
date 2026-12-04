import type { ReactNode } from "react";
import { OpeningHoursTable } from "../../../listing-extras";
import { LINK_FIELDS, LINK_KINDS } from "@/lib/links";
import {
  LOCATION_LABELS,
  type OpeningHours,
  type OwnListing,
  type OwnLocation,
  type ProposedChanges,
} from "@/lib/listings";

interface Row {
  label: string;
  before: ReactNode;
  after: ReactNode;
}

const EMPTY = "—";

function text(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value : EMPTY;
}

function hoursView(hours: OpeningHours | null): ReactNode {
  return hours ? <OpeningHoursTable hours={hours} /> : EMPTY;
}

function pointText(location: OwnLocation | null): string {
  if (!location?.point) return EMPTY;
  const { lat, lng } = location.point;
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/** Only what changes: one line per field, current then proposed. */
export function comparisonRows(
  listing: OwnListing,
  proposed: ProposedChanges,
): Row[] {
  const rows: Row[] = [];
  const add = (
    label: string,
    before: string,
    after: string,
    view?: { before: ReactNode; after: ReactNode },
  ) => {
    if (before !== after) rows.push({ label, before, after, ...view });
  };
  const { details, location, services } = proposed;
  if (details) {
    add("Nom", listing.name, details.name);
    add("Catégorie", listing.category.name, details.category.name);
    add("Description", text(listing.description), text(details.description));
    add("Téléphone", text(listing.phone), text(details.phone));
    add("WhatsApp", text(listing.whatsapp), text(details.whatsapp));
    add("E-mail", text(listing.email), text(details.email));
    // The whole address: the moderator checks where the link leads.
    for (const kind of LINK_KINDS) {
      add(
        LINK_FIELDS[kind].label,
        text(listing.links?.[kind]),
        text(details.links?.[kind]),
      );
    }
    add(
      "Horaires",
      JSON.stringify(listing.openingHours),
      JSON.stringify(details.openingHours),
      {
        before: hoursView(listing.openingHours),
        after: hoursView(details.openingHours),
      },
    );
  }
  if (location) {
    const current = listing.location;
    add(
      "Type de lieu",
      current ? LOCATION_LABELS[current.type] : EMPTY,
      LOCATION_LABELS[location.type],
    );
    add("Commune", current?.commune.name ?? EMPTY, location.commune.name);
    add("Position", pointText(current), pointText(location));
    add("Repère", text(current?.addressHint), text(location.addressHint));
    add(
      "Intervient à",
      text(current?.servedCommunes.map((c) => c.name).join(", ")),
      text(location.servedCommunes.map((c) => c.name).join(", ")),
    );
  }
  if (services) {
    const list = (items: OwnListing["services"]) =>
      text(
        items
          .map((s) => (s.details ? `${s.name} (${s.details})` : s.name))
          .join(", "),
      );
    add("Services", list(listing.services), list(services));
  }
  return rows;
}

/**
 * The change a professional proposed for their published listing, next to
 * what the public sees today (ADR-008).
 */
export function RevisionComparison({
  listing,
  proposed,
}: {
  listing: OwnListing;
  proposed: ProposedChanges;
}) {
  const rows = comparisonRows(listing, proposed);
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted">
        Les valeurs proposées sont identiques à la fiche actuelle.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1">
          <p className="text-sm font-medium">{row.label}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl bg-danger-bg px-3 py-1.5 text-sm whitespace-pre-line text-danger">
              <span className="text-xs font-medium">Actuel : </span>
              {row.before}
            </div>
            <div className="rounded-xl bg-ok-bg px-3 py-1.5 text-sm whitespace-pre-line text-ok">
              <span className="text-xs font-medium">Proposé : </span>
              {row.after}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
