import { Kysely, sql } from 'kysely';
import type { Database, LocationType } from '../database/database.types';
import { pick, pointNear, seededUuid } from './performance';

/*
 * Fictitious published listings, to time the search at a given volume
 * (ADR-085). Only ever written to a disposable test database: the caller
 * checks it first. They look like real ones for the search: a business
 * category, a name holding the words of one reference query (so that each
 * search finds about one listing in twenty, before the place), services,
 * opening hours, a photo, a second way to reach them, and a place spread
 * around the commune centres (mostly fixed places, some homes and mobile
 * activities).
 */

const NAME_WORDS = [
  'Atelier',
  'Chez',
  'Maison',
  'Boutique',
  'Espace',
  'Centre',
  'Kiosque',
  'Salon',
];
const OWNERS = [
  'Kodjo',
  'Ama',
  'Kossi',
  'Afi',
  'Komla',
  'Yawa',
  'Edem',
  'Sena',
  'Mensah',
  'Akouvi',
];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const BATCH = 500;

interface Reference {
  ownerId: string;
  categories: { id: string; services: string[] }[];
  communes: { id: string; lat: number; lng: number }[];
}

/** The account that owns them, the categories and the commune centres. */
async function references(db: Kysely<Database>): Promise<Reference> {
  const owner = await db
    .insertInto('users')
    .values({
      full_name: 'Propriétaire fictif (mesures)',
      phone: '+22899999999',
      password_hash: 'unusable',
      role: 'PROFESSIONAL',
    })
    .onConflict((oc) =>
      oc.column('phone').doUpdateSet({ role: 'PROFESSIONAL' }),
    )
    .returning('id')
    .executeTakeFirstOrThrow();
  const categories = await db
    .selectFrom('categories as c')
    .leftJoin('categories as p', 'p.id', 'c.parent_id')
    .select(['c.id', 'c.parent_id'])
    .where('c.is_active', '=', true)
    .where((eb) =>
      eb.or([
        eb('c.applicable_to', '=', 'BUSINESS'),
        eb('p.applicable_to', '=', 'BUSINESS'),
      ]),
    )
    .execute();
  const services = await db
    .selectFrom('services')
    .select(['id', 'category_id'])
    .where('is_active', '=', true)
    .execute();
  const communes = await db
    .selectFrom('communes')
    .select([
      'id',
      sql<number>`ST_Y(coalesce(centroid::geometry, ST_PointOnSurface(boundary::geometry)))`.as(
        'lat',
      ),
      sql<number>`ST_X(coalesce(centroid::geometry, ST_PointOnSurface(boundary::geometry)))`.as(
        'lng',
      ),
    ])
    .where((eb) =>
      eb.or([eb('centroid', 'is not', null), eb('boundary', 'is not', null)]),
    )
    .execute();
  if (categories.length === 0 || communes.length === 0) {
    throw new Error('Run the seed first: no category or commune with a place.');
  }
  return {
    ownerId: owner.id,
    // Services belong to first-level categories (ADR-065).
    categories: categories.map((c) => ({
      id: c.id,
      services: services
        .filter((s) => s.category_id === (c.parent_id ?? c.id))
        .map((s) => s.id),
    })),
    communes: communes.map((c) => ({
      id: c.id,
      lat: Number(c.lat),
      lng: Number(c.lng),
    })),
  };
}

/**
 * Adds `count` published listings; `first` numbers their slugs. Returns the
 * storage keys of their cover photos: the files themselves are not written
 * (the search only reads the rows); a caller that shows the photos writes a
 * file of `photoBytes` bytes under each key.
 */
export async function insertSyntheticListings(
  db: Kysely<Database>,
  count: number,
  random: () => number,
  /** The texts of the reference queries, one put in each name. */
  needs: string[],
  first = 0,
  photoBytes = 1,
): Promise<string[]> {
  const ref = await references(db);
  const photoKeys: string[] = [];
  for (let start = 0; start < count; start += BATCH) {
    const size = Math.min(BATCH, count - start);
    const rows = Array.from({ length: size }, (_, offset) => {
      const n = first + start + offset;
      const category = pick(random, ref.categories);
      const commune = pick(random, ref.communes);
      const roll = random();
      const type: LocationType =
        roll < 0.8 ? 'FIXED' : roll < 0.9 ? 'HOME_BASED' : 'MOBILE';
      const need = pick(random, needs);
      return {
        id: seededUuid(random),
        n,
        category,
        commune,
        type,
        point: pointNear(random, commune, 2500),
        name: `${pick(random, NAME_WORDS)} ${pick(random, OWNERS)} ${need}`,
        description: `Fiche fictive n° ${n} pour les mesures : ${need}.`,
        services: category.services.filter(() => random() < 0.3).slice(0, 4),
        hours: random() < 0.6,
        whatsapp: random() < 0.5,
        photo: random() < 0.6,
      };
    });
    await db.transaction().execute(async (trx) => {
      await trx
        .insertInto('establishments')
        .values(
          rows.map((r) => ({
            id: r.id,
            owner_id: ref.ownerId,
            created_by_id: ref.ownerId,
            category_id: r.category.id,
            entity_type: 'BUSINESS' as const,
            name: r.name,
            slug: `fiche-mesure-${r.n}`,
            description: r.description,
            phone: `+2289${String(1000000 + r.n).slice(-7)}`,
            whatsapp: r.whatsapp
              ? `+2287${String(1000000 + r.n).slice(-7)}`
              : null,
            opening_hours: r.hours
              ? JSON.stringify(
                  Object.fromEntries(
                    DAYS.map((d) => [d, [['08:00', '18:00']]]),
                  ),
                )
              : null,
            publication_status: 'PUBLISHED' as const,
            published_at: sql<Date>`now()`,
          })),
        )
        .execute();
      await trx
        .insertInto('business_profiles')
        .values(rows.map((r) => ({ establishment_id: r.id })))
        .execute();
      const locations = await trx
        .insertInto('locations')
        .values(
          rows.map((r) => ({
            establishment_id: r.id,
            commune_id: r.commune.id,
            location_type: r.type,
            visibility:
              r.type === 'FIXED'
                ? ('PUBLIC' as const)
                : ('APPROXIMATE' as const),
            geom:
              r.type === 'MOBILE'
                ? null
                : sql<string>`ST_SetSRID(ST_MakePoint(${r.point.lng}, ${r.point.lat}), 4326)::geography`,
            position_source:
              r.type === 'MOBILE' ? null : ('DEVICE_GPS' as const),
            is_primary: true,
          })),
        )
        .returning(['id', 'establishment_id'])
        .execute();
      const mobile = rows.filter((r) => r.type === 'MOBILE');
      if (mobile.length > 0) {
        await trx
          .insertInto('location_served_communes')
          .values(
            mobile.map((r) => ({
              location_id: locations.find((l) => l.establishment_id === r.id)
                ?.id as string,
              commune_id: r.commune.id,
            })),
          )
          .execute();
      }
      const services = rows.flatMap((r) =>
        r.services.map((service_id) => ({
          establishment_id: r.id,
          service_id,
        })),
      );
      if (services.length > 0) {
        await trx
          .insertInto('establishment_services')
          .values(services)
          .execute();
      }
      const photos = rows.filter((r) => r.photo);
      if (photos.length > 0) {
        const media = photos.map((r) => ({
          establishment_id: r.id,
          // The shape the API accepts: listing id / photo id.
          storage_key: `${r.id}/${seededUuid(random)}.webp`,
          mime_type: 'image/webp' as const,
          size_bytes: photoBytes,
          status: 'APPROVED' as const,
          is_cover: true,
        }));
        await trx.insertInto('media').values(media).execute();
        photoKeys.push(...media.map((m) => m.storage_key));
      }
    });
  }
  // Fresh statistics, as the database keeps them up to date in real use.
  await sql`ANALYZE`.execute(db);
  return photoKeys;
}
