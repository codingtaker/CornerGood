export interface MapPoint {
  lat: number;
  lng: number;
}

/** Polygon of a circle in metres (MapLibre circles are in pixels). */
export function circle(
  { lat, lng }: MapPoint,
  radiusM: number,
): GeoJSON.Feature {
  const dLat = radiusM / 111_320;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const ring = Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return [lng + dLng * Math.cos(angle), lat + dLat * Math.sin(angle)];
  });
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [ring] },
  };
}

/** As the crow flies. Flat earth: exact enough over a city, around 6° N. */
export function metresApart(a: MapPoint, b: MapPoint): number {
  const north = (a.lat - b.lat) * 110_600;
  const east = (a.lng - b.lng) * 110_670;
  return Math.hypot(north, east);
}

/**
 * A position pasted from a note or from Google Maps, latitude first:
 * "6.157323, 1.233431", "6.157323/1.233431", "6,157323 1,233431".
 * Null when it is not one.
 */
export function readCoordinates(text: string): MapPoint | null {
  const found = text
    .trim()
    .match(/^\(?(-?\d{1,2}[.,]\d+)\s*[,;/\s]\s*(-?\d{1,3}[.,]\d+)\)?$/);
  if (!found) return null;
  const [lat, lng] = found.slice(1).map((n) => Number(n.replace(",", ".")));
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
