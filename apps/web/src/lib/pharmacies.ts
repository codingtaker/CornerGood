import { metresApart, type MapPoint } from "./map-shapes";

/*
 * The on-duty pharmacies of the week, given by Kondjigbale through our API
 * (GET /pharmacies/on-duty).
 */

export interface OnDutyPharmacy {
  name: string;
  city: string;
  address: string;
  /** E.164, the main one first. */
  phones: string[];
  position: MapPoint | null;
  /** Served by our API; null without a real photo at the source. */
  photoUrl: string | null;
}

export interface OnDutyRoster {
  /** First and last day on duty, included (YYYY-MM-DD). */
  from: string;
  to: string;
  pharmacies: OnDutyPharmacy[];
}

export const KONDJIGBALE_SITE = "https://kondjigbale.com/tg";

/** A page left open, or kept for offline use, may outlive its week. */
export function rosterEnded(to: string, now: Date): boolean {
  // Lomé is on UTC all year: its day is the UTC day.
  return now.toISOString().slice(0, 10) > to;
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Its place on the page of the whole list. */
export function pharmacyAnchor(pharmacy: OnDutyPharmacy): string {
  return fold(`${pharmacy.name} ${pharmacy.city}`)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const HOME_COUNT = 8;

/** The few of the home page: those with a photo first. */
export function homePharmacies(pharmacies: OnDutyPharmacy[]): OnDutyPharmacy[] {
  return [
    ...pharmacies.filter((pharmacy) => pharmacy.photoUrl),
    ...pharmacies.filter((pharmacy) => !pharmacy.photoUrl),
  ].slice(0, HOME_COUNT);
}

export type ListedPharmacy = OnDutyPharmacy & { metres: number | null };

/**
 * The pharmacies holding every typed word, nearest first once the visitor's
 * position is known. Those without a point come last: none is hidden.
 */
export function listPharmacies(
  pharmacies: OnDutyPharmacy[],
  typed: string,
  here: MapPoint | null,
): ListedPharmacy[] {
  const words = fold(typed).split(/\s+/).filter(Boolean);
  const listed = pharmacies
    .filter((p) => {
      const text = fold(`${p.name} ${p.address} ${p.city}`);
      return words.every((word) => text.includes(word));
    })
    .map((p) => ({
      ...p,
      metres: here && p.position ? metresApart(here, p.position) : null,
    }));
  if (!here) return listed;
  return listed.sort(
    (a, b) => (a.metres ?? Infinity) - (b.metres ?? Infinity) || 0,
  );
}

/** Google Maps finds it by its name and address when it has no point. */
export function pharmacySearchLink(pharmacy: OnDutyPharmacy): string {
  const query = [pharmacy.name, pharmacy.address, "Lomé"]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
