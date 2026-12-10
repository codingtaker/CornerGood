import { readFileSync } from 'node:fs';
import { COMMUNE_BOUNDARIES } from '../seed-data/commune-boundaries';
import { OSM_PLACES_PATH } from './generate-osm-places';
import {
  buildOsmPlaces,
  kindOf,
  serialiseOsmPlaces,
  type OsmElement,
  type OsmPlaces,
} from './osm-places';

const node = (
  tags: Record<string, string>,
  lat = 6.1719,
  lon = 1.2313,
): OsmElement => ({ type: 'node', id: 1, lat, lon, tags });

const build = (...elements: OsmElement[]) =>
  buildOsmPlaces(elements, COMMUNE_BOUNDARIES, '2026-12-09');

describe('OpenStreetMap places', () => {
  it('keeps the name, the kind and the point, never a number', () => {
    const osm = build(
      node({
        name: ' Salon  Ama ',
        shop: 'hairdresser',
        phone: '+22890000000',
      }),
    );
    expect(osm.kinds).toEqual([['Coiffure', 'Hairdresser']]);
    expect(osm.places).toEqual([['Salon Ama', 1.2313, 6.1719, 0]]);
    expect(serialiseOsmPlaces(osm)).not.toContain('228');
  });

  it('leaves out what is not useful, has no name or is elsewhere', () => {
    expect(
      build(
        node({ name: 'Parking', amenity: 'parking' }),
        node({ name: 'Un parti', office: 'political_party' }),
        node({ shop: 'bakery' }),
        // Aného, outside the 13 communes.
        node({ name: 'Pharmacie', amenity: 'pharmacy' }, 6.2333, 1.6),
      ).places,
    ).toEqual([]);
  });

  it('gives an unlisted shop a general name', () => {
    expect(kindOf({ shop: 'whatever' })).toEqual(['Commerce', 'Shop']);
    expect(kindOf({ shop: 'constructor' })).toEqual(['Commerce', 'Shop']);
    expect(kindOf({ amenity: 'bench' })).toBeNull();
  });

  it('counts once a place drawn as a point and as a building', () => {
    const bank = { name: 'Banque A', amenity: 'bank' };
    expect(
      build(node(bank), {
        type: 'way',
        id: 2,
        center: { lat: 6.17191, lon: 1.23131 },
        tags: bank,
      }).places,
    ).toHaveLength(1);
  });

  it('wrote a file that is whole, light and credited', () => {
    const json = readFileSync(OSM_PLACES_PATH, 'utf8');
    const osm = JSON.parse(json) as OsmPlaces;
    expect(osm.attribution).toContain('OpenStreetMap');
    expect(osm.places.length).toBeGreaterThan(5000);
    expect(osm.places.every(([, , , kind]) => osm.kinds[kind])).toBe(true);
    expect(Buffer.byteLength(json)).toBeLessThan(500 * 1024);
  });
});
