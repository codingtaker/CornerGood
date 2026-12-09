import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Kysely, sql } from 'kysely';
import { InvalidInputError, normalisePhone } from '../auth/account-input';
import { hashPassword } from '../auth/password-hasher';
import { Database, EntityType } from '../database/database.types';
import { readDraftListing } from '../listings/listing-input';
import { listingSlug } from '../listings/listings.service';
import { ACTOR_CONSENT_NOTE } from '../listings/ownership';
import { MediaStorage, newMediaKey } from '../media/media-storage';
import { MAX_PHOTOS_PER_LISTING } from '../media/media.service';
import { cleanPhoto, MAX_PHOTO_BYTES } from '../media/photo-processor';

/*
 * Import of the actors met during the field survey (ADR-090): one published
 * listing each, verified by the visit, with a PROFESSIONAL account at the
 * actor's mobile number when there is one. The actors agreed to be listed
 * during the survey (ADR-012); the account holder still accepts the
 * conditions of use at their first sign-in (ADR-089). Run again, it skips
 * what is already there.
 */

export interface ActorSeed {
  /** Stable name in the data file, e.g. "coiffure-diane". */
  key: string;
  name: string;
  entityType: EntityType;
  /** Slug of the first-level category. */
  category: string;
  /** Slug of a subcategory of it, or null for the category alone. */
  subcategory: string | null;
  services: string[];
  description: string;
  /** Mobile number of the account (E.164), or null for a listing without one. */
  accountPhone: string | null;
  /** Number shown on the listing. */
  phone: string | null;
  links?: Record<string, string>;
  openingHours?: unknown;
  addressHint?: string;
  managingBody?: string;
  lat: number;
  lng: number;
  /** File names in the photos folder, the first one is the cover. */
  photos: string[];
}

export type ImportStatus =
  'CREATED' | 'ALREADY_IMPORTED' | 'PHONE_TAKEN' | 'FAILED';

export interface ImportOutcome {
  key: string;
  name: string;
  status: ImportStatus;
  slug: string | null;
  accountPhone: string | null;
  photos: number;
  /**
   * False for a business without a number: a published business must have
   * one (contract, submitted_listing_is_complete), so it waits as a draft of
   * the administrator, who adds the number and publishes it.
   */
  published: boolean;
  error: string | null;
}

/** Written in the log of each imported listing. */
export const SURVEY_NOTE =
  "Fiche importée de l'enquête de terrain : l'acteur a accepté que ses informations soient publiées sur CornerGood.";
export const VISIT_NOTE = "Vérifiée lors de l'enquête de terrain (visite).";

/** Without the characters read alike: 0/O, 1/l/I. */
const PASSWORD_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** 12 characters in groups of 4 ("K7mP-4xQa-9tRw"): about 70 bits. */
export function generatePassword(
  pick: (max: number) => number = randomInt,
): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g += 1) {
    let group = '';
    for (let i = 0; i < 4; i += 1) {
      group += PASSWORD_ALPHABET[pick(PASSWORD_ALPHABET.length)];
    }
    groups.push(group);
  }
  return groups.join('-');
}

export class ActorsFileError extends Error {}

/** The actors of the data file, or ActorsFileError listing every problem. */
export function readActorsFile(json: unknown): ActorSeed[] {
  const actors = (json as { actors?: unknown })?.actors;
  if (!Array.isArray(actors) || actors.length === 0) {
    throw new ActorsFileError('The file has no "actors" list.');
  }
  const problems: string[] = [];
  const keys = new Set<string>();
  const phones = new Set<string>();
  for (const [index, raw] of actors.entries()) {
    const a = raw as Partial<ActorSeed>;
    const where = `actor ${index + 1} (${a.key ?? '?'})`;
    if (typeof a.key !== 'string' || !/^[a-z0-9-]+$/.test(a.key)) {
      problems.push(`${where}: key must be lowercase letters, digits and -`);
    } else if (keys.has(a.key)) {
      problems.push(`${where}: key used twice`);
    } else {
      keys.add(a.key);
    }
    if (a.entityType !== 'BUSINESS' && a.entityType !== 'COMMUNITY') {
      problems.push(`${where}: entityType must be BUSINESS or COMMUNITY`);
    }
    if (typeof a.category !== 'string') {
      problems.push(`${where}: category missing`);
    }
    if (!Array.isArray(a.services) || !Array.isArray(a.photos)) {
      problems.push(`${where}: services and photos must be lists`);
    } else if (a.photos.length > MAX_PHOTOS_PER_LISTING) {
      problems.push(
        `${where}: at most ${MAX_PHOTOS_PER_LISTING} photos per listing`,
      );
    }
    if (a.accountPhone != null) {
      if (normalisePhone(a.accountPhone) !== a.accountPhone) {
        problems.push(`${where}: accountPhone must be written +228XXXXXXXX`);
      } else if (phones.has(a.accountPhone)) {
        problems.push(`${where}: accountPhone used twice`);
      } else {
        phones.add(a.accountPhone);
      }
      if (a.entityType === 'COMMUNITY') {
        problems.push(`${where}: a community place has no account`);
      }
    }
  }
  if (problems.length > 0) {
    throw new ActorsFileError(`Fix the data file:\n- ${problems.join('\n- ')}`);
  }
  return actors as ActorSeed[];
}

/**
 * The passwords of the accounts, by key: those already chosen are kept, so
 * the document sent to the actors and the database always agree.
 */
export function completeCredentials(
  actors: ActorSeed[],
  existing: Record<string, string>,
  generate: () => string = generatePassword,
): Record<string, string> {
  const credentials: Record<string, string> = {};
  for (const actor of actors) {
    if (actor.accountPhone) {
      credentials[actor.key] = existing[actor.key] ?? generate();
    }
  }
  return credentials;
}

export interface ImportOptions {
  actors: ActorSeed[];
  photosDir: string;
  credentials: Record<string, string>;
  /** The administrator who runs the import, author of the log lines. */
  adminId: string;
  storage: MediaStorage;
}

export async function importActors(
  db: Kysely<Database>,
  options: ImportOptions,
): Promise<ImportOutcome[]> {
  const missing = options.actors.filter(
    (a) => a.accountPhone && !options.credentials[a.key],
  );
  if (missing.length > 0) {
    throw new ActorsFileError(
      `No password for: ${missing.map((a) => a.key).join(', ')}. Prepare the credentials first.`,
    );
  }
  const outcomes: ImportOutcome[] = [];
  for (const actor of options.actors) {
    outcomes.push(await importOne(db, options, actor));
  }
  return outcomes;
}

/**
 * The (sub)category and the services of an actor, checked against the
 * active catalogue: the category exists, is for this kind of actor, and every
 * service belongs to its first level.
 */
async function resolveCatalogue(
  trx: Kysely<Database>,
  actor: ActorSeed,
): Promise<{ category: { id: string }; services: { id: string }[] }> {
  const category = await trx
    .selectFrom('categories as c')
    .leftJoin('categories as parent', 'parent.id', 'c.parent_id')
    .select(['c.id', 'parent.slug as parent_slug'])
    .where('c.slug', '=', actor.subcategory ?? actor.category)
    .where('c.is_active', '=', true)
    .executeTakeFirst();
  const topSlug = actor.subcategory ? category?.parent_slug : actor.category;
  if (!category || topSlug !== actor.category) {
    throw new Error(
      `unknown category ${actor.category}/${actor.subcategory ?? ''}`,
    );
  }
  const top = await trx
    .selectFrom('categories')
    .select(['id', 'applicable_to'])
    .where('slug', '=', actor.category)
    .executeTakeFirstOrThrow();
  if (top.applicable_to !== actor.entityType) {
    throw new Error(`${actor.category} is not for ${actor.entityType}`);
  }
  const services =
    actor.services.length === 0
      ? []
      : await trx
          .selectFrom('services')
          .select(['id', 'slug'])
          .where('category_id', '=', top.id)
          .where('is_active', '=', true)
          .where('slug', 'in', actor.services)
          .execute();
  if (services.length !== actor.services.length) {
    const found = new Set(services.map((s) => s.slug));
    throw new Error(
      `unknown services: ${actor.services.filter((s) => !found.has(s)).join(', ')}`,
    );
  }
  return { category, services };
}

export const RECATALOGUE_NOTE =
  "Sous-catégorie et services ajustés d'après l'enquête de terrain (ADR-063, ADR-065).";

export type RecatalogueStatus =
  'UPDATED' | 'UNCHANGED' | 'NOT_FOUND' | 'OWNER_ACTIVE' | 'FAILED';

export interface RecatalogueOutcome {
  key: string;
  name: string;
  status: RecatalogueStatus;
  error: string | null;
}

/**
 * Puts the subcategory and the services of entreprises.json on the listings
 * already imported, after the catalogue grew (ADR-063, ADR-065). Only on a
 * listing nobody else has touched: managed by the team, or whose professional
 * has not yet accepted the conditions, so cannot have changed anything
 * (ADR-089). The status and everything else stay; one line in the log.
 */
export async function recatalogueActors(
  db: Kysely<Database>,
  actors: ActorSeed[],
  adminId: string,
): Promise<RecatalogueOutcome[]> {
  const outcomes: RecatalogueOutcome[] = [];
  for (const actor of actors) {
    const outcome = { key: actor.key, name: actor.name, error: null };
    try {
      const status = await db
        .transaction()
        .execute((trx) => recatalogueOne(trx, actor, adminId));
      outcomes.push({ ...outcome, status });
    } catch (error) {
      outcomes.push({
        ...outcome,
        status: 'FAILED',
        error: (error as Error).message,
      });
    }
  }
  return outcomes;
}

async function recatalogueOne(
  trx: Kysely<Database>,
  actor: ActorSeed,
  adminId: string,
): Promise<RecatalogueStatus> {
  // The same listing as "already imported" finds, locked while it changes.
  const listing = await trx
    .selectFrom('establishments')
    .select(['id', 'owner_id', 'category_id', 'publication_status'])
    .where('name', '=', actor.name)
    .where('created_by_id', '=', adminId)
    .where('publication_status', '<>', 'ARCHIVED')
    .forUpdate()
    .executeTakeFirst();
  if (!listing) return 'NOT_FOUND';
  if (listing.owner_id) {
    const owner = await trx
      .selectFrom('users')
      .select('terms_accepted_at')
      .where('id', '=', listing.owner_id)
      .executeTakeFirstOrThrow();
    if (owner.terms_accepted_at !== null) return 'OWNER_ACTIVE';
  }
  const waiting = await trx
    .selectFrom('establishment_revisions')
    .select('id')
    .where('establishment_id', '=', listing.id)
    .where('status', '=', 'PENDING')
    .executeTakeFirst();
  if (waiting) return 'OWNER_ACTIVE';

  const { category, services } = await resolveCatalogue(trx, actor);
  const current = await trx
    .selectFrom('establishment_services')
    .select('service_id')
    .where('establishment_id', '=', listing.id)
    .execute();
  const same = (a: string[], b: string[]) =>
    a.length === b.length && a.every((id) => b.includes(id));
  if (
    listing.category_id === category.id &&
    same(
      current.map((s) => s.service_id),
      services.map((s) => s.id),
    )
  ) {
    return 'UNCHANGED';
  }

  await trx
    .updateTable('establishments')
    .set({ category_id: category.id })
    .where('id', '=', listing.id)
    .execute();
  await trx
    .deleteFrom('establishment_services')
    .where('establishment_id', '=', listing.id)
    .execute();
  if (services.length > 0) {
    await trx
      .insertInto('establishment_services')
      .values(
        services.map((s) => ({
          establishment_id: listing.id,
          service_id: s.id,
        })),
      )
      .execute();
  }
  await trx
    .insertInto('moderation_log')
    .values({
      establishment_id: listing.id,
      actor_id: adminId,
      action: 'EDIT',
      from_status: listing.publication_status,
      to_status: listing.publication_status,
      reason: RECATALOGUE_NOTE,
    })
    .execute();
  return 'UPDATED';
}

async function importOne(
  db: Kysely<Database>,
  options: ImportOptions,
  actor: ActorSeed,
): Promise<ImportOutcome> {
  const outcome: ImportOutcome = {
    key: actor.key,
    name: actor.name,
    status: 'FAILED',
    slug: null,
    accountPhone: actor.accountPhone,
    photos: 0,
    published: false,
    error: null,
  };

  // Already imported: same name, by the same administrator, still on the site.
  const existing = await db
    .selectFrom('establishments')
    .select(['slug', 'publication_status'])
    .where('name', '=', actor.name)
    .where('created_by_id', '=', options.adminId)
    .where('publication_status', '<>', 'ARCHIVED')
    .executeTakeFirst();
  if (existing) {
    return {
      ...outcome,
      status: 'ALREADY_IMPORTED',
      slug: existing.slug,
      published: existing.publication_status === 'PUBLISHED',
    };
  }
  if (actor.accountPhone) {
    const taken = await db
      .selectFrom('users')
      .select('id')
      .where('phone', '=', actor.accountPhone)
      .executeTakeFirst();
    // Never handed to an account someone else holds.
    if (taken) return { ...outcome, status: 'PHONE_TAKEN' };
  }

  // Photos cleaned first, outside the transaction: a bad file stops this
  // actor before anything is written.
  let photos: Buffer[];
  try {
    photos = await Promise.all(
      actor.photos.map(async (name) => {
        const bytes = await readFile(join(options.photosDir, basename(name)));
        if (bytes.length > MAX_PHOTO_BYTES) {
          throw new Error(`${name} is larger than 5 MB`);
        }
        return cleanPhoto(bytes).catch(() => {
          throw new Error(`${name} is not a readable JPEG, PNG or WebP`);
        });
      }),
    );
  } catch (error) {
    return { ...outcome, error: (error as Error).message };
  }

  const keys: string[] = [];
  try {
    const slug = await db.transaction().execute(async (trx) => {
      const { category, services } = await resolveCatalogue(trx, actor);
      const commune = await trx
        .selectFrom('communes')
        .select('id')
        .where(
          sql<boolean>`ST_Covers(boundary, ST_SetSRID(ST_MakePoint(${actor.lng}, ${actor.lat}), 4326)::geography)`,
        )
        .executeTakeFirst();
      if (!commune) throw new Error('the position is in no commune');

      // The same checks as a listing typed in the back-office.
      let input;
      try {
        input = readDraftListing({
          entityType: actor.entityType,
          categoryId: category.id,
          name: actor.name,
          description: actor.description,
          phone: actor.phone,
          links: actor.links ?? null,
          openingHours: actor.openingHours ?? null,
          location: {
            type: 'FIXED',
            communeId: commune.id,
            point: { lat: actor.lat, lng: actor.lng },
            source: 'MANUAL_PIN',
            addressHint: actor.addressHint ?? null,
          },
          forActorWithoutAccount: actor.accountPhone === null,
          actorConsent: true,
        });
      } catch (error) {
        if (error instanceof InvalidInputError) {
          throw new Error(
            Object.entries(error.problems)
              .map(([field, problem]) => `${field}: ${problem}`)
              .join('; '),
          );
        }
        throw error;
      }

      // A business needs a number to be published; a community place does not.
      const publish = input.entityType === 'COMMUNITY' || input.phone !== null;

      let ownerId: string | null = null;
      if (actor.accountPhone) {
        const user = await trx
          .insertInto('users')
          .values({
            full_name: actor.name,
            phone: actor.accountPhone,
            password_hash: await hashPassword(options.credentials[actor.key]),
            role: 'PROFESSIONAL',
            // No consent here: asked at the first sign-in (ADR-089).
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        ownerId = user.id;
      }

      const listing = await trx
        .insertInto('establishments')
        .values({
          owner_id: ownerId,
          created_by_id: options.adminId,
          category_id: input.categoryId,
          entity_type: input.entityType,
          name: input.name,
          slug: listingSlug(input.name),
          description: input.description,
          phone: input.phone,
          whatsapp: null,
          email: null,
          links: input.links ? JSON.stringify(input.links) : null,
          opening_hours: input.openingHours
            ? JSON.stringify(input.openingHours)
            : null,
          ...(publish
            ? {
                publication_status: 'PUBLISHED',
                published_at: sql<Date>`now()`,
                verification_status: 'VERIFIED',
                last_verified_at: sql<Date>`now()`,
              }
            : {}),
        })
        .returning(['id', 'slug'])
        .executeTakeFirstOrThrow();

      if (input.entityType === 'BUSINESS') {
        await trx
          .insertInto('business_profiles')
          .values({ establishment_id: listing.id })
          .execute();
      } else {
        await trx
          .insertInto('community_profiles')
          .values({
            establishment_id: listing.id,
            managing_body: actor.managingBody ?? null,
          })
          .execute();
      }

      await trx
        .insertInto('locations')
        .values({
          establishment_id: listing.id,
          is_primary: true,
          commune_id: commune.id,
          location_type: 'FIXED',
          visibility: 'PUBLIC',
          geom: sql<string>`ST_SetSRID(ST_MakePoint(${actor.lng}, ${actor.lat}), 4326)::geography`,
          // Read by the team on the spot, not by the actor's phone.
          position_source: 'ADMIN',
          position_captured_at: sql<Date>`now()`,
          address_hint: input.location.addressHint,
        })
        .execute();

      if (services.length > 0) {
        await trx
          .insertInto('establishment_services')
          .values(
            services.map((s) => ({
              establishment_id: listing.id,
              service_id: s.id,
            })),
          )
          .execute();
      }

      for (const [order, photo] of photos.entries()) {
        const key = newMediaKey(listing.id);
        await options.storage.put(key, photo);
        keys.push(key);
        await trx
          .insertInto('media')
          .values({
            establishment_id: listing.id,
            storage_key: key,
            mime_type: 'image/webp',
            size_bytes: photo.length,
            display_order: order,
            is_cover: order === 0,
            // Taken by the team during the visit: nothing to moderate.
            status: 'APPROVED',
          })
          .execute();
      }

      // The history reads as for a listing typed and checked by the team.
      const created = {
        establishment_id: listing.id,
        actor_id: options.adminId,
        action: 'EDIT' as const,
        created_at: sql<Date>`now()`,
        to_status: 'DRAFT' as const,
        reason: ownerId ? SURVEY_NOTE : ACTOR_CONSENT_NOTE,
      };
      if (!publish) {
        await trx.insertInto('moderation_log').values(created).execute();
        return listing.slug;
      }
      await trx
        .insertInto('moderation_log')
        .values([
          created,
          {
            establishment_id: listing.id,
            actor_id: options.adminId,
            action: 'APPROVE',
            // A millisecond apart, so the history reads in this order.
            created_at: sql<Date>`now() + interval '1 millisecond'`,
            from_status: 'DRAFT',
            to_status: 'PUBLISHED',
            reason: null,
          },
          {
            establishment_id: listing.id,
            actor_id: options.adminId,
            action: 'VERIFY',
            created_at: sql<Date>`now() + interval '2 milliseconds'`,
            from_status: 'PUBLISHED',
            to_status: 'PUBLISHED',
            reason: VISIT_NOTE,
            verification_method: 'VISIT',
          },
        ])
        .execute();
      return listing.slug;
    });
    return {
      ...outcome,
      status: 'CREATED',
      slug,
      photos: photos.length,
      published: actor.entityType === 'COMMUNITY' || actor.phone !== null,
    };
  } catch (error) {
    // Nothing of this actor stays: the rows rolled back, the files go too.
    await Promise.all(keys.map((key) => options.storage.delete(key)));
    return { ...outcome, error: (error as Error).message };
  }
}
