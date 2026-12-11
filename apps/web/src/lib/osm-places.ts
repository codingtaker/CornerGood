import type { Lang } from "./ui-text";

/*
 * The places OpenStreetMap already knows (ADR-094), under the listings on the
 * map of /recherche. A copy kept by the site (npm run geo:places), so nobody
 * else learns which area is looked at. They are not listings: not checked,
 * never in the search. A published listing takes the place of its twin,
 * whatever the search: the twin of a home would show the exact place that
 * ADR-046 hides.
 */

/** From here on, the places can be told apart by a finger. */
export const OSM_MIN_ZOOM = 15;
export const OSM_PLACES_URL = "/data/osm-places.json";
export const LISTED_URL = "/api/v1/search/places";

export interface OsmPlace {
  name: string;
  lat: number;
  lng: number;
  /** In the visitor's language: "Pharmacie". */
  kind: string;
  /** A school, a police station: nobody is asked to claim it. */
  publicPlace: boolean;
}

/** A published listing, as GET /search/places tells it. */
export interface ListedPlace {
  name: string;
  position: { lat: number; lng: number } | null;
  /** Its exact place is not public: a home, a mobile activity. */
  hidden: boolean;
}

/** As written by apps/api/src/database/geodata/osm-places.ts. */
interface OsmFile {
  kinds: [fr: string, en: string, publicPlace?: 1][];
  places: [name: string, lng: number, lat: number, kind: number][];
}

async function json(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/**
 * The places to draw. Both answers or nothing: without the listings, the
 * place of a home could show.
 */
export async function loadOsmPlaces(lang: Lang): Promise<OsmPlace[]> {
  const [file, listed] = (await Promise.all([
    json(OSM_PLACES_URL),
    json(LISTED_URL),
  ])) as [OsmFile, { data: ListedPlace[] }];
  const places = file.places.map(([name, lng, lat, index]) => {
    const [fr, en, publicPlace] = file.kinds[index];
    return {
      name,
      lat,
      lng,
      kind: lang === "en" ? en : fr,
      publicPlace: publicPlace === 1,
    };
  });
  return withoutListed(places, listed.data);
}

/** Further apart, two places of the same name are two places. */
const TWIN_METRES = 80;
/**
 * The same around a home, known only by the centre of its cell of 0.005°:
 * up to 391 m from it, at a corner, plus the 80 m.
 */
const HIDDEN_TWIN_METRES = 475;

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

interface Name {
  /** The whole name, folded. */
  full: string;
  /** The words that tell it apart. */
  own: Set<string>;
}

function readName(name: string): Name {
  const all = words(name);
  return {
    full: all.join(" "),
    own: new Set(all.filter((w) => w.length > 2 && !COMMON_WORDS.has(w))),
  };
}

function alike(a: Name, b: Name): boolean {
  if (a.full !== "" && a.full === b.full) return true;
  const shortest = Math.min(a.own.size, b.own.size);
  if (shortest === 0) return false;
  const shared = [...a.own].filter((word) => b.own.has(word)).length;
  return shared / shortest > 0.5;
}

/** Whether two names say the same place: "Bar Élavagnon", "ELAVAGNON". */
export function sameName(a: string, b: string): boolean {
  return alike(readName(a), readName(b));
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

/**
 * The places without those that are a listing. Near a fixed place; in the
 * whole sector of a home; and, for a listing that tells no place at all,
 * wherever the name has exactly the same words.
 */
export function withoutListed(
  places: OsmPlace[],
  listed: ListedPlace[],
): OsmPlace[] {
  const key = (name: Name) => [...name.own].sort().join(" ") || name.full;
  const located = listed.flatMap(({ name, position, hidden }) =>
    position
      ? [
          {
            name: readName(name),
            position,
            reach: hidden ? HIDDEN_TWIN_METRES : TWIN_METRES,
          },
        ]
      : [],
  );
  const nowhere = new Set(
    listed.filter((l) => !l.position).map((l) => key(readName(l.name))),
  );
  return places.filter((place) => {
    const name = readName(place.name);
    return (
      !nowhere.has(key(name)) &&
      !located.some(
        (listing) =>
          metresApart(place, listing.position) <= listing.reach &&
          alike(name, listing.name),
      )
    );
  });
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
