import type { SearchResult } from "./search";
import type { Lang } from "./ui-text";

/*
 * The places OpenStreetMap already knows (ADR-094), under the listings on the
 * map of /recherche. A copy kept by the site (npm run geo:places), so nobody
 * else learns which area is looked at. They are not listings: not checked,
 * never in the search. A published listing takes the place of its twin.
 */

/** From here on, the places can be told apart by a finger. */
export const OSM_MIN_ZOOM = 15;
export const OSM_PLACES_URL = "/data/osm-places.json";

export interface OsmPlace {
  name: string;
  lat: number;
  lng: number;
  /** In the visitor's language: "Pharmacie". */
  kind: string;
  /** A school, a police station: nobody is asked to claim it. */
  publicPlace: boolean;
}

/** As written by apps/api/src/database/geodata/osm-places.ts. */
interface OsmFile {
  kinds: [fr: string, en: string, publicPlace?: 1][];
  places: [name: string, lng: number, lat: number, kind: number][];
}

export async function loadOsmPlaces(lang: Lang): Promise<OsmPlace[]> {
  const response = await fetch(OSM_PLACES_URL);
  if (!response.ok) throw new Error(`osm-places: ${response.status}`);
  const file = (await response.json()) as OsmFile;
  return file.places.map(([name, lng, lat, index]) => {
    const [fr, en, publicPlace] = file.kinds[index];
    return {
      name,
      lat,
      lng,
      kind: lang === "en" ? en : fr,
      publicPlace: publicPlace === 1,
    };
  });
}

/** Further apart, two places of the same name are two places. */
const TWIN_METRES = 80;

/** Words that say what a place is, not which one it is. */
const COMMON_WORDS = new Set(
  (
    "agence alimentation atelier auberge auto bar boulangerie boutique buvette cabinet " +
    "cafe cafeteria centre chez clinique coiffure college commerce complexe couture depot " +
    "ecole eglise entreprise espace ets etablissement etablissements garage general generale " +
    "hopital hotel institut kiosque lycee magasin maison maquis marche pharmacie pressing " +
    "quincaillerie restaurant salon service services shop societe station store studio " +
    "supermarche and aux dans des les pour sur the lome togo"
  ).split(" "),
);

/** "Éts. Grâce-Divine" → ["ets", "grace", "divine"]. */
function words(name: string): string[] {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Whether two names say the same place: "Bar Élavagnon", "ELAVAGNON". */
export function sameName(a: string, b: string): boolean {
  const all = [words(a), words(b)];
  if (all[0].length > 0 && all[0].join(" ") === all[1].join(" ")) return true;
  const [first, second] = all.map(
    (list) => new Set(list.filter((w) => w.length > 2 && !COMMON_WORDS.has(w))),
  );
  const shortest = Math.min(first.size, second.size);
  if (shortest === 0) return false;
  const shared = [...first].filter((word) => second.has(word)).length;
  return shared / shortest > 0.5;
}

function metresApart(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  // Flat earth: exact enough over a street, around 6° N.
  const north = (a.lat - b.lat) * 110_600;
  const east = (a.lng - b.lng) * 110_670;
  return Math.hypot(north, east);
}

/** The places without those that have their listing on the map. */
export function withoutListed(
  places: OsmPlace[],
  results: SearchResult[],
): OsmPlace[] {
  const listed = results.flatMap((result) =>
    result.position && result.locationType !== "HOME_BASED"
      ? [{ name: result.name, ...result.position }]
      : [],
  );
  if (listed.length === 0) return places;
  return places.filter(
    (place) =>
      !listed.some(
        (listing) =>
          metresApart(place, listing) <= TWIN_METRES &&
          sameName(place.name, listing.name),
      ),
  );
}

/** Points for the map; "place" is the index in the list given. */
export function osmFeatures(places: OsmPlace[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: places.map((place, index) => ({
      type: "Feature",
      properties: { place: index },
      geometry: { type: "Point", coordinates: [place.lng, place.lat] },
    })),
  };
}
