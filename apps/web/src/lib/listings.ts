/** Shapes shared by the listing pages and the API answers (S3). */
import type { ListingLinks } from "./links";

export type LocationType = "FIXED" | "MOBILE" | "HOME_BASED";
export type EntityType = "BUSINESS" | "COMMUNITY";

export interface Commune {
  id: string;
  slug: string;
  name: string;
  prefecture: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  applicableTo: EntityType | null;
  /** The first-level category of a subcategory, null at the first level (ADR-065). */
  parentId: string | null;
}

export interface OwnCategory {
  id: string;
  name: string;
  slug: string;
  parentSlug: string | null;
}

/** One of the professional's listings, in the list of their space. */
export interface OwnListingSummary {
  id: string;
  name: string;
  /** Its public address, for « Voir » (ADR-113). */
  slug: string;
  status: string;
  category: OwnCategory;
  /** The icon beside its name: null (its category's), "photo", "art:<key>". */
  avatar: string | null;
  /** Its cover photo, if any, shown when avatar is "photo". */
  coverPhotoId: string | null;
  /** The image imported for its icon, shown when avatar is "image". */
  iconImage: OwnIconImage | null;
  /** Created by an administrator for an actor without an account (ADR-012). */
  assisted: boolean;
}

export interface OwnIconImage {
  id: string;
  status: string;
  rejectionReason: string | null;
}

export interface OwnListing {
  id: string;
  name: string;
  /** The public address once published: /fiches/{slug}. */
  slug: string;
  status: string;
  entityType: EntityType;
  /** With what draws its icon (CategoryArt). */
  category: OwnCategory;
  /** The icon beside its name: null (its category's), "photo", "art:<key>". */
  avatar: string | null;
  coverPhotoId: string | null;
  iconImage: OwnIconImage | null;
  /** Created by an administrator for an actor without an account (ADR-012). */
  assisted: boolean;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  /** Website and social networks, all optional. */
  links: ListingLinks | null;
  openingHours: OpeningHours | null;
  services: ListedService[];
  /** Why the listing was refused, until it is sent again. */
  rejection: { reason: string; at: string } | null;
  /** What the team asked to correct, until it is sent again (ADR-072). */
  changeRequest: { reason: string; at: string } | null;
  /** Why an administrator suspended it, while it is suspended (ADR-071). */
  suspension: { reason: string; at: string } | null;
  /** What an administrator corrected (ADR-073), until a change is proposed. */
  teamEdit: { reason: string; at: string } | null;
  location: OwnLocation | null;
  /** The last change proposed once published (ADR-008), unless withdrawn. */
  revision: OwnRevision | null;
}

export interface OwnLocation {
  type: LocationType;
  visibility: "PUBLIC" | "APPROXIMATE";
  commune: { id: string; name: string };
  point: { lat: number; lng: number } | null;
  accuracyM: number | null;
  capturedAt: string | null;
  source: "DEVICE_GPS" | "MANUAL_PIN" | "ADMIN" | null;
  addressHint: string | null;
  servedCommunes: { id: string; name: string }[];
}

/** Only the parts the professional changed are there. */
export interface ProposedChanges {
  details?: {
    category: OwnCategory;
    name: string;
    description: string | null;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    links: ListingLinks | null;
    openingHours: OpeningHours | null;
  };
  location?: OwnLocation;
  services?: ListedService[];
  /** The professional asks for the listing to be deleted; alone. */
  deletion?: true;
}

export interface OwnRevision {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  decidedAt: string | null;
  rejectionReason: string | null;
  proposed: ProposedChanges;
}

/** The listing as it will be once the proposed change is approved. */
export function withProposed(listing: OwnListing): OwnListing {
  const revision = listing.revision;
  if (!revision || revision.status !== "PENDING") return listing;
  const { details, location, services } = revision.proposed;
  return {
    ...listing,
    ...(details ?? {}),
    location: location ?? listing.location,
    services: services ?? listing.services,
  };
}

/** The parts of a change, in words. */
export function changedParts(
  proposed: ProposedChanges,
  lang: "fr" | "en" = "fr",
): string[] {
  const en = lang === "en";
  return [
    proposed.details && (en ? "the details" : "les informations"),
    proposed.location && (en ? "the location" : "l'emplacement"),
    proposed.services && (en ? "the services" : "les services"),
  ].filter((part): part is string => Boolean(part));
}

export interface OwnPhoto {
  id: string;
  /** For moderators: a photo of the gallery, or the image of the icon. */
  kind?: "PHOTO" | "ICON";
  status: string;
  isCover: boolean;
  /** Why a moderator refused it. */
  rejectionReason: string | null;
}

/** Photos one listing may have (ADR-040), as in the API. */
export const MAX_PHOTOS = 6;

export const PHOTO_STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente de validation",
  APPROVED: "Validée",
  REJECTED: "Refusée",
};
export const PHOTO_STATUS_LABELS_EN: Record<string, string> = {
  PENDING: "Awaiting approval",
  APPROVED: "Approved",
  REJECTED: "Refused",
};

export const LOCATION_LABELS: Record<LocationType, string> = {
  FIXED: "Lieu fixe (boutique, atelier, kiosque…)",
  HOME_BASED: "À domicile",
  MOBILE: "Activité mobile (je me déplace)",
};
export const LOCATION_LABELS_EN: Record<LocationType, string> = {
  FIXED: "Fixed place (shop, workshop, kiosk…)",
  HOME_BASED: "From home",
  MOBILE: "Mobile activity (I travel)",
};

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Brouillon",
  PENDING: "En attente de validation",
  PUBLISHED: "Publiée",
  REJECTED: "Refusée",
  SUSPENDED: "Suspendue",
  ARCHIVED: "Archivée",
};
export const STATUS_LABELS_EN: Record<string, string> = {
  DRAFT: "Draft",
  PENDING: "Awaiting approval",
  PUBLISHED: "Published",
  REJECTED: "Refused",
  SUSPENDED: "Suspended",
  ARCHIVED: "Archived",
};

/** Longest reason of a refusal, as in the API. */
export const MAX_REASON_LENGTH = 500;

/** One listing awaiting a decision (back-office, S4). */
export interface QueuedListing {
  id: string;
  name: string;
  entityType: EntityType;
  /** PENDING, or PUBLISHED / SUSPENDED with a photo or a change to check. */
  status?: string;
  category: string;
  commune: string | null;
  locationType: LocationType | null;
  submittedAt: string;
  pendingPhotos: number;
  /** A published listing whose professional proposed a change. */
  pendingRevision?: boolean;
  /** That change is a request to delete the listing. */
  pendingDeletion?: boolean;
  /** Handed to the administrator by a moderator since it was sent (UC24). */
  escalation?: { by: string; note: string; at: string } | null;
}

export interface LogEntry {
  id: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  reason: string | null;
  /** VISIT or PHONE on a VERIFY or UNVERIFY line (ADR-080). */
  verificationMethod?: string | null;
  mediaId: string | null;
  /** Set when the line is about a change of a published listing. */
  revisionId?: string | null;
  /** That change was a request to delete the listing. */
  deletion?: boolean;
  actor: { name: string; role: string };
  at: string;
}

/** What a moderator sees to decide: private data, photos and history. */
export interface ModerationListing extends OwnListing {
  owner: { name: string; phone: string | null } | null;
  publishedAt: string | null;
  /** Checked by the team, apart from its publication (ADR-018, ADR-080). */
  verification: { status: string; lastVerifiedAt: string | null };
  photos: OwnPhoto[];
  log: LogEntry[];
}

/** The states of the team's check of a listing (ADR-018, ADR-080). */
export const VERIFICATION_LABELS: Record<string, [string, string]> = {
  UNVERIFIED: ["Non vérifiée", "Not verified"],
  VERIFIED: ["Vérifiée", "Verified"],
  VERIFICATION_PENDING: ["Vérification à refaire", "To verify again"],
};
export const VERIFICATION_TONES: Record<string, "ok" | "warn" | "neutral"> = {
  UNVERIFIED: "neutral",
  VERIFIED: "ok",
  VERIFICATION_PENDING: "warn",
};
/** How the team checked it. */
export const VERIFICATION_METHOD_LABELS: Record<string, [string, string]> = {
  VISIT: ["Visite sur place", "Visit on the spot"],
  PHONE: ["Appel téléphonique", "Phone call"],
};

export const ACTION_LABELS: Record<string, string> = {
  SUBMIT: "Envoyée pour validation",
  EDIT: "Modifiée",
  APPROVE: "Publiée",
  REJECT: "Refusée",
  APPROVE_MEDIA: "Photo validée",
  REJECT_MEDIA: "Photo refusée",
  ARCHIVE: "Archivée",
  SUSPEND: "Suspendue",
  REINSTATE: "Remise en ligne",
  REQUEST_CHANGES: "Corrections demandées",
  VERIFY: "Vérifiée",
  UNVERIFY: "Non confirmée",
  ESCALATE: "Transmise à l'administrateur",
};
export const ACTION_LABELS_EN: Record<string, string> = {
  SUBMIT: "Sent for approval",
  EDIT: "Edited",
  APPROVE: "Published",
  REJECT: "Refused",
  APPROVE_MEDIA: "Photo approved",
  REJECT_MEDIA: "Photo refused",
  ARCHIVE: "Archived",
  SUSPEND: "Suspended",
  REINSTATE: "Back online",
  REQUEST_CHANGES: "Corrections requested",
  VERIFY: "Verified",
  UNVERIFY: "Not confirmed",
  ESCALATE: "Handed to the administrator",
};

/** The same actions, about a change of a published listing. */
export const REVISION_ACTION_LABELS: Record<string, string> = {
  SUBMIT: "Modification proposée",
  APPROVE: "Modification validée",
  REJECT: "Modification refusée",
};
export const REVISION_ACTION_LABELS_EN: Record<string, string> = {
  SUBMIT: "Change proposed",
  APPROVE: "Change approved",
  REJECT: "Change refused",
};

/** The same actions, about a request to delete a published listing. */
export const DELETION_ACTION_LABELS: Record<string, string> = {
  SUBMIT: "Suppression demandée",
  APPROVE: "Suppression validée",
  REJECT: "Suppression refusée",
};
export const DELETION_ACTION_LABELS_EN: Record<string, string> = {
  SUBMIT: "Deletion requested",
  APPROVE: "Deletion approved",
  REJECT: "Deletion refused",
};

export const SOURCE_LABELS: Record<string, string> = {
  DEVICE_GPS: "GPS du téléphone",
  MANUAL_PIN: "Placée à la main sur la carte",
  ADMIN: "Saisie par l'administration",
};
export const SOURCE_LABELS_EN: Record<string, string> = {
  DEVICE_GPS: "Phone GPS",
  MANUAL_PIN: "Placed by hand on the map",
  ADMIN: "Entered by the administration",
};

/** "26/11/2026 14:05", in Lomé time; "en" gives the British form. */
export function formatDate(iso: string, locale = "fr-FR"): string {
  if (locale === "en") locale = "en-GB";
  if (locale === "fr") locale = "fr-FR";
  return new Date(iso).toLocaleString(locale, {
    timeZone: "Africa/Lome",
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** What anyone sees of a published listing: GET /listings/{slug}. */
export interface PublicListing {
  slug: string;
  name: string;
  entityType: EntityType;
  category: { slug: string; name: string };
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  /** Website and social networks, all optional. */
  links: ListingLinks | null;
  openingHours: OpeningHours | null;
  services: ListedService[];
  verificationStatus: string;
  /** Date of the team's last check, only while verified (ADR-080). */
  verifiedAt?: string | null;
  /** The icon beside its name: null (its category's), "photo", "art:<key>". */
  avatar: string | null;
  publishedAt: string | null;
  updatedAt: string;
  location: {
    type: LocationType;
    commune: { slug: string; name: string };
    /** Exact for a fixed place, the centre of a sector for a home. */
    position: { lat: number; lng: number } | null;
    approximate: boolean;
    addressHint: string | null;
    servedCommunes: { slug: string; name: string }[];
  } | null;
  photos: { id: string; isCover: boolean }[];
  /** The approved image of its icon, shown when avatar is "image". */
  iconImageId: string | null;
}

/** Days of the opening hours, Monday first. */
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABELS: Record<Day, string> = {
  mon: "Lundi",
  tue: "Mardi",
  wed: "Mercredi",
  thu: "Jeudi",
  fri: "Vendredi",
  sat: "Samedi",
  sun: "Dimanche",
};
/** For each day: closed (empty) or one or two ["HH:MM", "HH:MM"] ranges. */
export type OpeningHours = Partial<Record<Day, [string, string][]>>;

/** A service of the catalogue (ADR-006). */
export interface CatalogueService {
  id: string;
  slug: string;
  name: string;
}

/** A service ticked by a listing, with what it adds. */
export interface ListedService {
  id: string;
  name: string;
  details: string | null;
}

/**
 * The three counters of the pro space's header (ADR-113): all listings,
 * those online, those the team is checking.
 */
export function proCounts(listings: { status: string }[]): {
  total: number;
  online: number;
  checking: number;
} {
  return {
    total: listings.length,
    online: listings.filter((l) => l.status === "PUBLISHED").length,
    checking: listings.filter((l) => l.status === "PENDING").length,
  };
}

/**
 * What a professional should do next with a listing, in one sentence
 * (ADR-113); null when nothing is asked of them.
 */
export function statusHint(status: string, lang: "fr" | "en"): string | null {
  const en = lang === "en";
  switch (status) {
    case "DRAFT":
      return en
        ? "Not sent yet: finish it and send it for checking."
        : "Pas encore envoyée : terminez-la et envoyez-la à vérifier.";
    case "PENDING":
      return en
        ? "The team is checking your listing, usually within 48 hours."
        : "L'équipe vérifie votre fiche, en général sous 48 h.";
    case "REJECTED":
      return en
        ? "To correct: open it to see why, then send it again."
        : "À corriger : ouvrez-la pour voir pourquoi, puis renvoyez-la.";
    case "SUSPENDED":
      return en
        ? "Hidden from visitors: contact the team."
        : "Cachée aux visiteurs : contactez l'équipe.";
    default:
      return null;
  }
}
