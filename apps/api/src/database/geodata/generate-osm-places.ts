import { readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { COMMUNE_BOUNDARIES } from '../seed-data/commune-boundaries';
import {
  buildOsmPlaces,
  OSM_KEYS,
  serialiseOsmPlaces,
  type OsmElement,
} from './osm-places';

/*
 * Refreshes the OpenStreetMap places of the map (ADR-094), by hand, now and
 * then: one request to the public Overpass service for the whole Grand Lomé.
 * Usage: npm run geo:places            (asks Overpass, about 2 MB)
 *        npm run geo:places -- <file>  (an Overpass answer kept in a file)
 */

export const OSM_PLACES_PATH = path.join(
  __dirname,
  '../../../../web/public/data/osm-places.json',
);

const OVERPASS = 'https://overpass-api.de/api/interpreter';
/** Around the 13 communes: south, west, north, east. */
const AREA = '6.08,1.08,6.36,1.40';
/** Far fewer means a cut answer: the copy in place is then kept. */
const LEAST_PLACES = 5000;

interface Answer {
  remark?: string;
  osm3s?: { timestamp_osm_base?: string };
  elements: OsmElement[];
}

async function ask(): Promise<Answer> {
  const named = OSM_KEYS.map((key) => `nwr["name"]["${key}"];`).join('');
  const query = `[out:json][timeout:120][bbox:${AREA}];(${named});out tags center qt;`;
  const response = await fetch(OVERPASS, {
    method: 'POST',
    headers: { 'User-Agent': 'CornerGood-map-import/1.0' },
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}`);
  return (await response.json()) as Answer;
}

async function main(): Promise<void> {
  const file = process.argv[2];
  const answer = file
    ? (JSON.parse(readFileSync(file, 'utf8')) as Answer)
    : await ask();
  if (answer.remark) throw new Error(`Incomplete answer: ${answer.remark}`);
  const date = answer.osm3s?.timestamp_osm_base?.slice(0, 10);
  if (!date) throw new Error('Not an Overpass answer');

  const osm = buildOsmPlaces(answer.elements, COMMUNE_BOUNDARIES, date);
  if (osm.places.length < LEAST_PLACES) {
    throw new Error(`Only ${osm.places.length} places: nothing was written`);
  }
  const json = serialiseOsmPlaces(osm);
  writeFileSync(OSM_PLACES_PATH, json);
  console.log(
    `${osm.places.length} places of ${osm.kinds.length} kinds (${date}), ` +
      `${Math.round(Buffer.byteLength(json) / 1024)} KB`,
  );
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
