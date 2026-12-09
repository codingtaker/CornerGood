import type { CommuneBoundarySeed } from '../seed-data/commune-boundaries';

/*
 * The places OpenStreetMap already knows in Grand Lomé, for the map of
 * /recherche (ADR-094): a name, a kind and a point, nothing else. They are
 * not listings: never in the search nor in its evaluation. Numbers and web
 * sites written in OpenStreetMap are left out.
 */

/** An object of an Overpass answer ("out tags center"). */
export interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/** French and English names; 1 when nobody would claim it as their business. */
type Kind = [fr: string, en: string, publicPlace?: 1];

/** What the web app reads: kinds once, then [name, lng, lat, kind index]. */
export interface OsmPlaces {
  attribution: string;
  /** Day of the OpenStreetMap copy. */
  date: string;
  kinds: Kind[];
  places: [name: string, lng: number, lat: number, kind: number][];
}

const SCHOOL: Kind = ['École', 'School', 1];
const HOSPITAL: Kind = ['Hôpital', 'Hospital', 1];
const CLINIC: Kind = ['Clinique ou centre de santé', 'Clinic', 1];
const PHARMACY: Kind = ['Pharmacie', 'Pharmacy'];
const DOCTOR: Kind = ['Cabinet médical', 'Doctor'];
const DENTIST: Kind = ['Dentiste', 'Dentist'];
const LAB: Kind = ["Laboratoire d'analyses", 'Medical laboratory'];
const HEALTH: Kind = ['Santé', 'Health'];
const HOTEL: Kind = ['Hôtel', 'Hotel'];
const GUEST_HOUSE: Kind = ["Auberge ou maison d'hôtes", 'Guest house'];
const BAR: Kind = ['Bar ou buvette', 'Bar'];
const RESTAURANT: Kind = ['Restaurant', 'Restaurant'];
const FAST_FOOD: Kind = ['Restauration rapide', 'Fast food'];
const HAIR: Kind = ['Coiffure', 'Hairdresser'];
const SEWING: Kind = ['Couture', 'Tailoring'];
const CAR_REPAIR: Kind = ['Garage automobile', 'Car repair'];
const MOTORCYCLE: Kind = ['Motos : vente et réparation', 'Motorcycles'];
const MONEY: Kind = ["Transfert d'argent", 'Money transfer'];
const FOOD: Kind = ['Alimentation', 'Food shop'];
const DRINKS: Kind = ['Boissons', 'Drinks shop'];
const ELECTRONICS: Kind = ['Électronique', 'Electronics'];
const PHONES: Kind = ['Téléphonie', 'Mobile phones'];
const JOINER: Kind = ['Menuiserie', 'Carpentry'];
const HARDWARE: Kind = ['Quincaillerie', 'Hardware shop'];
const CLOTHES: Kind = ['Vêtements', 'Clothes'];
const LAUNDRY: Kind = ['Pressing ou blanchisserie', 'Laundry'];
const PHOTO: Kind = ['Photographie', 'Photography'];
const TRAVEL: Kind = ['Agence de voyages', 'Travel agency'];
const OPTICIAN: Kind = ['Opticien', 'Optician'];
const FURNITURE: Kind = ['Meubles et décoration', 'Furniture'];
const ADMINISTRATION: Kind = ['Service public', 'Public service', 1];
const SHOP: Kind = ['Commerce', 'Shop'];
const CRAFT: Kind = ['Artisan', 'Craftsperson'];
const OFFICE: Kind = ['Bureau ou entreprise', 'Office'];

/**
 * The kinds kept, by OpenStreetMap tag, the most telling tag first. An
 * unlisted amenity (bench, car park, toilets, cemetery…) is left out; "*"
 * keeps any other shop, craft or office under a general name.
 */
const KINDS: [key: string, values: Record<string, Kind | null>][] = [
  [
    'amenity',
    {
      school: SCHOOL,
      prep_school: SCHOOL,
      kindergarten: ["Jardin d'enfants", 'Kindergarten', 1],
      college: ['Établissement supérieur', 'College', 1],
      university: ['Université', 'University', 1],
      training: ['Centre de formation', 'Training centre'],
      language_school: ['Centre de formation', 'Training centre'],
      driving_school: ['Auto-école', 'Driving school'],
      driver_training: ['Auto-école', 'Driving school'],
      library: ['Bibliothèque', 'Library', 1],
      place_of_worship: ['Lieu de culte', 'Place of worship', 1],
      hospital: HOSPITAL,
      clinic: CLINIC,
      pharmacy: PHARMACY,
      doctors: DOCTOR,
      dentist: DENTIST,
      veterinary: ['Vétérinaire', 'Vet'],
      restaurant: RESTAURANT,
      food_court: RESTAURANT,
      fast_food: FAST_FOOD,
      cafe: ['Café ou cafétéria', 'Café'],
      ice_cream: ['Glacier', 'Ice cream'],
      bar: BAR,
      pub: BAR,
      biergarten: BAR,
      nightclub: ['Boîte de nuit', 'Nightclub'],
      bank: ['Banque ou microfinance', 'Bank'],
      atm: ['Distributeur de billets', 'Cash machine', 1],
      bureau_de_change: ['Bureau de change', 'Currency exchange'],
      money_transfer: MONEY,
      mobile_money_agent: MONEY,
      payment_centre: MONEY,
      post_office: ['Bureau de poste', 'Post office', 1],
      fuel: ['Station-service', 'Petrol station'],
      car_wash: ['Lavage auto', 'Car wash'],
      car_rental: ['Location de voitures', 'Car rental'],
      marketplace: ['Marché', 'Market', 1],
      bus_station: ['Gare routière', 'Bus station', 1],
      internet_cafe: ['Cybercafé', 'Internet café'],
      coworking_space: ['Espace de travail partagé', 'Coworking space'],
      townhall: ['Mairie', 'Town hall', 1],
      police: ['Police ou gendarmerie', 'Police', 1],
      fire_station: ['Sapeurs-pompiers', 'Fire station', 1],
      courthouse: ['Tribunal', 'Courthouse', 1],
      public_building: ADMINISTRATION,
      community_centre: ['Centre communautaire', 'Community centre', 1],
      social_centre: ['Centre communautaire', 'Community centre', 1],
      social_facility: ['Action sociale', 'Social services', 1],
      nursing_home: ['Action sociale', 'Social services', 1],
      arts_centre: ['Centre culturel', 'Arts centre', 1],
      cinema: ['Cinéma', 'Cinema'],
      theatre: ['Salle de spectacle', 'Theatre'],
      events_venue: ['Salle de fêtes', 'Events venue'],
      studio: ['Studio ou radio', 'Studio'],
    },
  ],
  [
    'healthcare',
    {
      hospital: HOSPITAL,
      clinic: CLINIC,
      centre: CLINIC,
      pharmacy: PHARMACY,
      doctor: DOCTOR,
      dentist: DENTIST,
      laboratory: LAB,
      optometrist: OPTICIAN,
      '*': HEALTH,
    },
  ],
  [
    'tourism',
    {
      hotel: HOTEL,
      motel: HOTEL,
      hostel: GUEST_HOUSE,
      guest_house: GUEST_HOUSE,
      apartment: ['Appartement meublé', 'Holiday flat'],
      museum: ['Musée', 'Museum', 1],
      gallery: ["Galerie d'art", 'Art gallery'],
    },
  ],
  [
    'shop',
    {
      vacant: null,
      erotic: null,
      hairdresser: HAIR,
      beauty: ['Institut de beauté', 'Beauty salon'],
      cosmetics: ['Cosmétiques', 'Cosmetics'],
      clothes: CLOTHES,
      boutique: ['Boutique', 'Boutique'],
      shoes: ['Chaussures', 'Shoes'],
      fabric: ['Tissus', 'Fabrics'],
      sewing: SEWING,
      tailor: SEWING,
      jewelry: ['Bijouterie', 'Jewellery'],
      car: ['Vente de voitures', 'Car dealer'],
      car_repair: CAR_REPAIR,
      car_parts: ['Pièces automobiles', 'Car parts'],
      tyres: ['Pneus et vulcanisation', 'Tyres'],
      motorcycle: MOTORCYCLE,
      motorcycle_repair: MOTORCYCLE,
      convenience: FOOD,
      food: FOOD,
      greengrocer: FOOD,
      deli: FOOD,
      kiosk: ['Kiosque', 'Kiosk'],
      supermarket: ['Supermarché', 'Supermarket'],
      mall: ['Centre commercial', 'Shopping centre'],
      department_store: ['Grand magasin', 'Department store'],
      bakery: ['Boulangerie', 'Bakery'],
      pastry: ['Pâtisserie', 'Pastry shop'],
      butcher: ['Boucherie', 'Butcher'],
      seafood: ['Poissonnerie', 'Fishmonger'],
      beverages: DRINKS,
      alcohol: DRINKS,
      computer: ['Informatique', 'Computers'],
      electronics: ELECTRONICS,
      appliance: ['Électroménager', 'Home appliances'],
      electrical: ['Matériel électrique', 'Electrical supplies'],
      mobile_phone: PHONES,
      telecommunication: PHONES,
      dry_cleaning: LAUNDRY,
      laundry: LAUNDRY,
      hardware: HARDWARE,
      doityourself: HARDWARE,
      paint: HARDWARE,
      copyshop: ['Photocopie et impression', 'Copy shop'],
      stationery: ['Papeterie', 'Stationery'],
      books: ['Librairie', 'Bookshop'],
      photo: PHOTO,
      photo_studio: PHOTO,
      travel_agency: TRAVEL,
      optician: OPTICIAN,
      chemist: ['Parapharmacie', 'Chemist'],
      medical_supply: ['Matériel médical', 'Medical supplies'],
      furniture: FURNITURE,
      interior_decoration: FURNITURE,
      bed: FURNITURE,
      upholsterer: ['Tapisserie', 'Upholstery'],
      gas: ['Gaz domestique', 'Cooking gas'],
      lottery: ['Loterie', 'Lottery'],
      '*': SHOP,
    },
  ],
  [
    'craft',
    {
      dressmaker: SEWING,
      tailor: SEWING,
      joiner: JOINER,
      carpenter: JOINER,
      upholsterer: ['Tapisserie', 'Upholstery'],
      electronics_repair: ['Réparation électronique', 'Electronics repair'],
      metal_construction: ['Soudure et métal', 'Metalwork'],
      welder: ['Soudure et métal', 'Metalwork'],
      shoemaker: ['Cordonnerie', 'Shoemaker'],
      photographer: PHOTO,
      optician: OPTICIAN,
      painter: ['Peinture', 'Painter'],
      plumber: ['Plomberie', 'Plumber'],
      electrician: ['Électricité', 'Electrician'],
      '*': CRAFT,
    },
  ],
  [
    'office',
    {
      // No side taken: the parties are not shown.
      political_party: null,
      vacant: null,
      government: ADMINISTRATION,
      quango: ADMINISTRATION,
      diplomatic: ['Ambassade ou consulat', 'Embassy or consulate', 1],
      ngo: ['ONG ou association', 'NGO or association'],
      association: ['ONG ou association', 'NGO or association'],
      insurance: ['Assurance', 'Insurance'],
      estate_agent: ['Agence immobilière', 'Estate agent'],
      travel_agent: TRAVEL,
      telecommunication: ['Télécommunications', 'Telecommunications'],
      lawyer: ['Avocat', 'Lawyer'],
      notary: ['Notaire', 'Notary'],
      accountant: ['Comptable', 'Accountant'],
      architect: ['Architecte', 'Architect'],
      '*': OFFICE,
    },
  ],
];

/** Every value asked of OpenStreetMap: named objects of these keys. */
export const OSM_KEYS = KINDS.map(([key]) => key);

export function kindOf(tags: Record<string, string>): Kind | null {
  for (const [key, values] of KINDS) {
    const value = tags[key];
    if (!value || value === 'no') continue;
    if (Object.hasOwn(values, value)) return values[value];
    if (Object.hasOwn(values, '*')) return values['*'];
  }
  return null;
}

type Ring = [number, number][];

function insideRing([x, y]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** In one of the 13 communes. */
export function inGrandLome(
  point: [number, number],
  boundaries: CommuneBoundarySeed[],
): boolean {
  return boundaries.some(({ multiPolygon }) =>
    multiPolygon.some(
      ([outer, ...holes]) =>
        insideRing(point, outer as Ring) &&
        !holes.some((hole) => insideRing(point, hole as Ring)),
    ),
  );
}

/** About 1 m: more than enough to find a door, and lighter. */
const round = (value: number) => Math.round(value * 100_000) / 100_000;

export function buildOsmPlaces(
  elements: OsmElement[],
  boundaries: CommuneBoundarySeed[],
  date: string,
): OsmPlaces {
  const kinds: Kind[] = [];
  const index = new Map<string, number>();
  const seen = new Set<string>();
  const places: OsmPlaces['places'] = [];
  for (const element of elements) {
    const tags = element.tags ?? {};
    const name = tags.name?.replace(/\s+/g, ' ').trim().slice(0, 80);
    const kind = kindOf(tags);
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    if (!name || !kind || lat === undefined || lng === undefined) continue;
    if (!inGrandLome([lng, lat], boundaries)) continue;
    // The same place drawn twice (its point and its building): about 100 m.
    const twin = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(twin)) continue;
    seen.add(twin);
    if (!index.has(kind[0])) {
      index.set(kind[0], kinds.length);
      kinds.push(kind);
    }
    places.push([name, round(lng), round(lat), index.get(kind[0])!]);
  }
  // A stable order: the changes of a new copy can be read in Git.
  places.sort((a, b) => a[1] - b[1] || a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
  return {
    attribution: '© OpenStreetMap contributors, ODbL 1.0',
    date,
    kinds,
    places,
  };
}

/** One place per line, so that Git shows what changed. */
export function serialiseOsmPlaces(osm: OsmPlaces): string {
  const { places, ...head } = osm;
  return (
    JSON.stringify(head).slice(0, -1) +
    ',"places":[\n' +
    places.map((place) => JSON.stringify(place)).join(',\n') +
    '\n]}\n'
  );
}
