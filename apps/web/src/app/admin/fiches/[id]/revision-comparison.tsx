import type { ReactNode } from "react";
import { OpeningHoursTable } from "../../../listing-extras";
import { LINK_KINDS, linkLabel } from "@/lib/links";
import { translator, uiFor, type Lang } from "@/lib/ui-text";
import {
  LOCATION_LABELS,
  LOCATION_LABELS_EN,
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

function hoursView(hours: OpeningHours | null, lang: Lang): ReactNode {
  const ui = uiFor(lang);
  return hours ? (
    <OpeningHoursTable
      hours={hours}
      days={ui.days}
      closed={ui.closedDay}
      caption={ui.hoursCaption}
      time={ui.time}
    />
  ) : (
    EMPTY
  );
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
  lang: Lang = "fr",
): Row[] {
  const t = translator(lang);
  const labels = lang === "en" ? LOCATION_LABELS_EN : LOCATION_LABELS;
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
    add(t("Nom", "Name"), listing.name, details.name);
    add(
      t("Catégorie", "Category"),
      listing.category.name,
      details.category.name,
    );
    add(
      t("Description", "Description"),
      text(listing.description),
      text(details.description),
    );
    add(t("Téléphone", "Phone"), text(listing.phone), text(details.phone));
    add("WhatsApp", text(listing.whatsapp), text(details.whatsapp));
    add(t("E-mail", "Email"), text(listing.email), text(details.email));
    // The whole address: the moderator checks where the link leads.
    for (const kind of LINK_KINDS) {
      add(
        linkLabel(kind, lang),
        text(listing.links?.[kind]),
        text(details.links?.[kind]),
      );
    }
    add(
      t("Horaires", "Opening hours"),
      JSON.stringify(listing.openingHours),
      JSON.stringify(details.openingHours),
      {
        before: hoursView(listing.openingHours, lang),
        after: hoursView(details.openingHours, lang),
      },
    );
  }
  if (location) {
    const current = listing.location;
    add(
      t("Type de lieu", "Kind of place"),
      current ? labels[current.type] : EMPTY,
      labels[location.type],
    );
    add(
      t("Commune", "Commune"),
      current?.commune.name ?? EMPTY,
      location.commune.name,
    );
    add(t("Position", "Position"), pointText(current), pointText(location));
    add(
      t("Repère", "Landmark"),
      text(current?.addressHint),
      text(location.addressHint),
    );
    add(
      t("Intervient à", "Works in"),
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
    add(t("Services", "Services"), list(listing.services), list(services));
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
  lang = "fr",
}: {
  listing: OwnListing;
  proposed: ProposedChanges;
  lang?: Lang;
}) {
  const t = translator(lang);
  const rows = comparisonRows(listing, proposed, lang);
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted">
        {t(
          "Les valeurs proposées sont identiques à la fiche actuelle.",
          "The proposed values are the same as the current listing.",
        )}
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
              <span className="text-xs font-medium">
                {t("Actuel : ", "Current: ")}
              </span>
              {row.before}
            </div>
            <div className="rounded-xl bg-ok-bg px-3 py-1.5 text-sm whitespace-pre-line text-ok">
              <span className="text-xs font-medium">
                {t("Proposé : ", "Proposed: ")}
              </span>
              {row.after}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
