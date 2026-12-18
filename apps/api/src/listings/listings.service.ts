import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Kysely, sql, Transaction } from 'kysely';
import { randomBytes } from 'node:crypto';
import { TeamAlertsService } from '../alerts/team-alerts.service';
import { KYSELY } from '../database/database.module';
import type {
  Database,
  EntityType,
  LocationType,
  LocationVisibility,
  PositionSource,
  PublicationStatus,
  MediaStatus,
  RevisionStatus,
} from '../database/database.types';
import { MediaService } from '../media/media.service';
import { TerritoryService } from '../territory/territory.service';
import type {
  DraftListingInput,
  DraftLocationInput,
  ListingDetailsInput,
  ListingServiceInput,
  PositionInput,
} from './listing-input';
import type { ListingAvatar } from './avatar';
import {
  readStoredChanges,
  storedChanges,
  type ProposedChanges,
} from './revisions';
import type { ListingLinks } from './links';
import type { OpeningHours } from './opening-hours';
import { missingForSubmission } from './submission';
import { ACTOR_CONSENT_NOTE, ownedBy } from './ownership';

/**
 * Unpublished listings one account may have: enough for real use, not for
 * flooding. Those awaiting validation count, or the queue could be flooded.
 */
export const MAX_DRAFTS_PER_USER = 20;

/** A home is never public (ADR-046); a mobile activity has no point. */
const VISIBILITY: Record<LocationType, LocationVisibility> = {
  FIXED: 'PUBLIC',
  MOBILE: 'APPROXIMATE',
  HOME_BASED: 'APPROXIMATE',
};

/** A category as the professional sees it, with what draws its icon. */
export interface OwnCategory {
  id: string;
  name: string;
  slug: string;
  /** The first-level category above it, if any. */
  parentSlug: string | null;
}

/** The listing's cover photo, if any (not a refused one). */
const coverPhoto = sql<string | null>`(
  SELECT m.id FROM media m
  WHERE m.establishment_id = establishments.id
    AND m.is_cover AND m.status <> 'REJECTED'
  LIMIT 1
)`.as('cover_photo_id');

/** The image imported for its icon, if any (media of kind ICON). */
const iconImage = (column: 'id' | 'status' | 'rejection_reason') =>
  sql<string | null>`(
    SELECT m.${sql.ref(column)} FROM media m
    WHERE m.establishment_id = establishments.id AND m.kind = 'ICON'
  )`.as(`icon_${column}`);

export interface ListingSummary {
  id: string;
  name: string;
  /** Its public address, for « Voir » in the pro space (ADR-113). */
  slug: string;
  status: PublicationStatus;
  category: OwnCategory;
  /** The icon beside its name: NULL (its category's), 'photo', 'art:<key>'. */
  avatar: string | null;
  /** Its cover photo, if it has one, to show when avatar is 'photo'. */
  coverPhotoId: string | null;
  /** The image imported for its icon, to show when avatar is 'image'. */
  iconImage: OwnIconImage | null;
  /** Created by an administrator for an actor without an account (ADR-012). */
  assisted: boolean;
}

export interface OwnIconImage {
  id: string;
  status: MediaStatus;
  /** Why a moderator refused it. */
  rejectionReason: string | null;
}

function ownIconImage(row: {
  icon_id: string | null;
  icon_status: string | null;
  icon_rejection_reason: string | null;
}): OwnIconImage | null {
  return row.icon_id
    ? {
        id: row.icon_id,
        status: row.icon_status as MediaStatus,
        rejectionReason: row.icon_rejection_reason,
      }
    : null;
}

export interface OwnListing extends ListingSummary {
  entityType: EntityType;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  links: ListingLinks | null;
  openingHours: OpeningHours | null;
  /** Ticked in the catalogue of the listing's category (ADR-006). */
  services: ListedService[];
  /** Why the listing was refused, until it is sent again (UC20). */
  rejection: { reason: string; at: Date } | null;
  /**
   * What the team asked to correct, until it is sent again (ADR-072): the
   * listing is a draft again.
   */
  changeRequest: { reason: string; at: Date } | null;
  /** Why an administrator suspended it, while it is suspended (ADR-071). */
  suspension: { reason: string; at: Date } | null;
  /**
   * What an administrator corrected on the listing (ADR-073), until its
   * professional proposes a change of their own.
   */
  teamEdit: { reason: string; at: Date } | null;
  location: OwnLocation | null;
  /**
   * Its last change sent while published (ADR-008): waiting, approved or
   * refused; none once cancelled.
   */
  revision: OwnRevision | null;
}

export interface OwnLocation {
  type: LocationType;
  visibility: LocationVisibility;
  commune: { id: string; name: string };
  /** Exact, for the owner only; public pages use public_locations. */
  point: { lat: number; lng: number } | null;
  accuracyM: number | null;
  capturedAt: Date | null;
  source: PositionSource | null;
  addressHint: string | null;
  servedCommunes: { id: string; name: string }[];
}

export interface OwnRevision {
  id: string;
  status: RevisionStatus;
  createdAt: Date;
  decidedAt: Date | null;
  rejectionReason: string | null;
  /** The parts it changes, shown like the listing; absent parts stay. */
  proposed: {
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
    /** The professional asks for the listing to be deleted. */
    deletion?: true;
  };
}

export interface ListedService {
  id: string;
  name: string;
  details: string | null;
}

/** The services of a listing, in the catalogue's order of names. */
export async function loadServices(
  db: Kysely<Database>,
  establishmentId: string,
): Promise<ListedService[]> {
  return db
    .selectFrom('establishment_services')
    .innerJoin('services', 'services.id', 'establishment_services.service_id')
    .select(['services.id', 'services.name', 'establishment_services.details'])
    .where('establishment_services.establishment_id', '=', establishmentId)
    .orderBy('services.name')
    .execute();
}

/** Stored as jsonb; read back as the object it was. */
/** The links as a JSON column; absent in an older stored change. */
function linksColumn(links: ListingLinks | null | undefined): string | null {
  return links ? JSON.stringify(links) : null;
}

function hoursColumn(hours: OpeningHours | null): string | null {
  return hours ? JSON.stringify(hours) : null;
}

/**
 * The first-level category of a category: services belong to it (ADR-065),
 * so a listing in "Maquis" ticks the services of "Restauration".
 */
function rootCategory(categoryId: string) {
  return sql<string>`(SELECT coalesce(parent_id, id) FROM categories WHERE id = ${categoryId})`;
}

/** "Atelier de Kossi" → "atelier-de-kossi-4f9k2a": readable and unique. */
export function listingSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = randomBytes(4).readUInt32BE(0).toString(36).padStart(6, '0');
  return `${base || 'fiche'}-${suffix.slice(0, 6)}`;
}

/** The columns of a location row, the same at creation and on a change. */
function locationColumns(location: DraftLocationInput) {
  const point = location.point;
  return {
    commune_id: location.communeId,
    location_type: location.type,
    visibility: VISIBILITY[location.type],
    // ST_MakePoint takes the longitude first.
    geom: point
      ? sql<string>`ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography`
      : null,
    position_source: point ? location.source : null,
    position_accuracy_m: point ? location.accuracyM : null,
    position_captured_at: point
      ? (location.capturedAt ?? sql<Date>`now()`)
      : null,
    address_hint: location.addressHint,
  };
}

/** A rejected listing being corrected is a draft again (ADR-009 cycle). */
async function logReopening(
  trx: Transaction<Database>,
  userId: string,
  id: string,
): Promise<void> {
  await trx
    .insertInto('moderation_log')
    .values({
      establishment_id: id,
      actor_id: userId,
      action: 'EDIT',
      from_status: 'REJECTED',
      to_status: 'DRAFT',
    })
    .execute();
}

/** Drafts and refused listings change directly; published ones by revision. */
/**
 * Published, or suspended by an administrator (ADR-071): its changes wait for
 * a decision (ADR-008) instead of being written at once.
 */
function isLive(status: PublicationStatus): boolean {
  return status === 'PUBLISHED' || status === 'SUSPENDED';
}

function assertEditable(status: PublicationStatus): void {
  if (status !== 'DRAFT' && status !== 'REJECTED') {
    throw new ConflictException({
      message: 'Cette fiche ne peut pas être modifiée dans son état actuel.',
    });
  }
}

/** The first-level category of a category: itself, or its parent. */
async function rootOf(
  trx: Transaction<Database>,
  categoryId: string,
): Promise<string | null> {
  const row = await trx
    .selectFrom('categories')
    .select(sql<string>`coalesce(parent_id, id)`.as('root'))
    .where('id', '=', categoryId)
    .executeTakeFirst();
  return row?.root ?? null;
}

function badField(field: string, message: string): BadRequestException {
  return new BadRequestException({
    message: 'Vérifiez les champs indiqués.',
    fields: { [field]: message },
  });
}

@Injectable()
export class ListingsService {
  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    private readonly territory: TerritoryService,
    private readonly media: MediaService,
    private readonly alerts: TeamAlertsService,
  ) {}

  async listOwn(userId: string): Promise<ListingSummary[]> {
    const rows = await this.db
      .selectFrom('establishments')
      .innerJoin('categories', 'categories.id', 'establishments.category_id')
      .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
      .select([
        'establishments.id',
        'establishments.name',
        'establishments.slug',
        'establishments.publication_status',
        'establishments.avatar',
        'establishments.owner_id',
        coverPhoto,
        iconImage('id'),
        iconImage('status'),
        iconImage('rejection_reason'),
        'categories.id as category_id',
        'categories.name as category_name',
        'categories.slug as category_slug',
        'parent.slug as parent_slug',
      ])
      .where(ownedBy(userId))
      // Deleted by its professional (or with their account): gone for them.
      .where('establishments.publication_status', '!=', 'ARCHIVED')
      .orderBy('establishments.created_at', 'desc')
      .execute();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.publication_status,
      category: {
        id: row.category_id,
        name: row.category_name,
        slug: row.category_slug,
        parentSlug: row.parent_slug,
      },
      avatar: row.avatar,
      coverPhotoId: row.cover_photo_id,
      iconImage: ownIconImage(row),
      assisted: row.owner_id === null,
    }));
  }

  /**
   * Creates a DRAFT listing with its primary location (S3). Drafts may be
   * incomplete: the phone and description are checked at submission
   * (submitted_listing_is_complete, ADR-045). An administrator may create
   * it for an actor without an account (ADR-012): no owner, and the actor's
   * consent written in the log; the administrator then completes and sends
   * it like their own.
   */
  async createDraft(
    userId: string,
    input: DraftListingInput,
  ): Promise<OwnListing> {
    const { location } = input;

    await this.checkCategory(this.db, input.categoryId, input.entityType);
    await this.checkLocation(location);

    const { drafts } = await this.db
      .selectFrom('establishments')
      .select((eb) => eb.fn.countAll<string>().as('drafts'))
      .where(ownedBy(userId))
      .where('publication_status', 'in', ['DRAFT', 'PENDING', 'REJECTED'])
      .executeTakeFirstOrThrow();
    if (Number(drafts) >= MAX_DRAFTS_PER_USER) {
      throw new ConflictException({
        message: `Vous avez déjà ${MAX_DRAFTS_PER_USER} fiches non publiées : terminez-les avant d'en créer une autre.`,
      });
    }

    const id = await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .insertInto('establishments')
        .values({
          owner_id: input.assisted ? null : userId,
          created_by_id: userId,
          category_id: input.categoryId,
          entity_type: input.entityType,
          name: input.name,
          slug: listingSlug(input.name),
          description: input.description,
          phone: input.phone,
          whatsapp: input.whatsapp,
          email: input.email,
          links: linksColumn(input.links),
          opening_hours: hoursColumn(input.openingHours),
        })
        .returning('id')
        .executeTakeFirstOrThrow();

      if (input.entityType === 'BUSINESS') {
        await trx
          .insertInto('business_profiles')
          .values({ establishment_id: listing.id })
          .execute();
      } else {
        await trx
          .insertInto('community_profiles')
          .values({ establishment_id: listing.id })
          .execute();
      }

      const saved = await trx
        .insertInto('locations')
        .values({
          establishment_id: listing.id,
          is_primary: true,
          ...locationColumns(location),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await this.saveServedCommunes(trx, saved.id, location);
      if (input.assisted) {
        await trx
          .insertInto('moderation_log')
          .values({
            establishment_id: listing.id,
            actor_id: userId,
            action: 'EDIT',
            to_status: 'DRAFT',
            reason: ACTOR_CONSENT_NOTE,
          })
          .execute();
      }
      return listing.id;
    });

    return this.getOwn(userId, id);
  }

  /**
   * Replaces the details of a draft. A rejected listing becomes a draft again
   * (ADR-009 cycle), which the log records.
   */
  async updateDetails(
    userId: string,
    id: string,
    input: ListingDetailsInput,
  ): Promise<OwnListing> {
    let opened = false;
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      await this.checkCategory(trx, input.categoryId, listing.entityType);
      if (isLive(listing.status)) {
        opened = await this.propose(trx, userId, id, listing, {
          details: input,
        });
        return;
      }
      assertEditable(listing.status);
      await this.writeDetails(trx, id, listing, input, { draft: true });
      if (listing.status === 'REJECTED') await logReopening(trx, userId, id);
    });
    return this.afterChange(userId, id, opened);
  }

  /**
   * Writes the details. A draft keeps its address in step with its name; a
   * published listing keeps its address, which may have been shared.
   */
  private async writeDetails(
    trx: Transaction<Database>,
    id: string,
    current: { name: string; categoryId: string },
    input: ListingDetailsInput,
    { draft }: { draft: boolean },
  ): Promise<void> {
    await trx
      .updateTable('establishments')
      .set({
        category_id: input.categoryId,
        name: input.name,
        description: input.description,
        phone: input.phone,
        whatsapp: input.whatsapp,
        email: input.email,
        links: linksColumn(input.links),
        opening_hours: hoursColumn(input.openingHours),
        ...(draft ? { publication_status: 'DRAFT' as const } : {}),
        ...(draft && input.name !== current.name
          ? { slug: listingSlug(input.name) }
          : {}),
      })
      .where('id', '=', id)
      .execute();
    if (input.categoryId !== current.categoryId) {
      // The catalogue depends on the category: the old ticks no longer apply.
      await trx
        .deleteFrom('establishment_services')
        .where('establishment_id', '=', id)
        .where('service_id', 'not in', (eb) =>
          eb
            .selectFrom('services')
            .select('id')
            .where('category_id', '=', rootCategory(input.categoryId)),
        )
        .execute();
    }
  }

  /**
   * Adds a part to the change waiting for the administrator (ADR-008),
   * opening one if none waits, with its line in the log. The listing stays
   * public as it is.
   */
  private async propose(
    trx: Transaction<Database>,
    userId: string,
    id: string,
    listing: { categoryId: string; status: PublicationStatus },
    part: ProposedChanges,
  ): Promise<boolean> {
    const pending = await trx
      .selectFrom('establishment_revisions')
      .select(['id', 'proposed_changes'])
      .where('establishment_id', '=', id)
      .where('status', '=', 'PENDING')
      .forUpdate()
      .executeTakeFirst();
    const before = pending ? readStoredChanges(pending.proposed_changes) : {};
    if (before.deletion) {
      throw new ConflictException({
        code: 'DELETION_PENDING',
        message:
          'Votre demande de suppression est en attente. Annulez-la pour modifier votre fiche.',
      });
    }
    const changes: ProposedChanges = { ...before, ...part };
    const category = changes.details?.categoryId ?? listing.categoryId;
    if (part.details && before.services) {
      // Services follow the category: those of another one are dropped.
      const previous = before.details?.categoryId ?? listing.categoryId;
      if ((await rootOf(trx, previous)) !== (await rootOf(trx, category))) {
        delete changes.services;
      }
    }
    if (part.services) await this.checkServices(trx, category, part.services);

    if (pending) {
      await trx
        .updateTable('establishment_revisions')
        .set({ proposed_changes: storedChanges(changes) })
        .where('id', '=', pending.id)
        .execute();
      return false; // The team was told when it opened.
    }
    const revision = await trx
      .insertInto('establishment_revisions')
      .values({
        establishment_id: id,
        submitted_by_id: userId,
        proposed_changes: storedChanges(changes),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .insertInto('moderation_log')
      .values({
        establishment_id: id,
        revision_id: revision.id,
        actor_id: userId,
        action: 'SUBMIT',
        from_status: listing.status,
        to_status: listing.status,
      })
      .execute();
    return true;
  }

  /**
   * The listing as its professional now sees it; when a change has just
   * started to wait, the administrator is told (ADR-082), once it is saved.
   */
  private async afterChange(
    userId: string,
    id: string,
    opened: boolean,
  ): Promise<OwnListing> {
    const listing = await this.getOwn(userId, id);
    if (opened) {
      this.alerts.notify({
        kind: 'CHANGE_PROPOSED',
        listingId: id,
        listingName: listing.name,
      });
    }
    return listing;
  }

  /**
   * Deletes one's own listing. A draft or a refused listing was never seen
   * by the public: it goes at once, and so does one suspended by an
   * administrator (ADR-071), no longer public. A published one is deleted only once the
   * administrator agrees (ADR-010): the request waits like a change, in its
   * place if one waited, and the listing stays public meanwhile. Returns
   * null when the listing is gone.
   */
  async requestDeletion(
    userId: string,
    id: string,
  ): Promise<OwnListing | null> {
    let gone: string[] | null = null;
    let asked = false;
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      if (
        listing.status === 'DRAFT' ||
        listing.status === 'REJECTED' ||
        listing.status === 'SUSPENDED'
      ) {
        // A change waiting on a suspended listing goes with it.
        await trx
          .updateTable('establishment_revisions')
          .set({ status: 'CANCELLED', decided_at: sql<Date>`now()` })
          .where('establishment_id', '=', id)
          .where('status', '=', 'PENDING')
          .execute();
        gone = await this.archiveListing(trx, id);
        await trx
          .insertInto('moderation_log')
          .values({
            establishment_id: id,
            actor_id: userId,
            action: 'ARCHIVE',
            from_status: listing.status,
            to_status: 'ARCHIVED',
            reason: 'Supprimée par son professionnel',
          })
          .execute();
        return;
      }
      if (listing.status !== 'PUBLISHED') {
        throw new ConflictException({
          message:
            listing.status === 'PENDING'
              ? 'Votre fiche est en cours de vérification. Attendez la décision pour la supprimer.'
              : 'Cette fiche ne peut pas être supprimée dans son état actuel.',
        });
      }
      const pending = await trx
        .selectFrom('establishment_revisions')
        .select(['id', 'proposed_changes'])
        .where('establishment_id', '=', id)
        .where('status', '=', 'PENDING')
        .forUpdate()
        .executeTakeFirst();
      if (pending && readStoredChanges(pending.proposed_changes).deletion) {
        return; // Already asked.
      }
      if (pending) {
        await trx
          .updateTable('establishment_revisions')
          .set({ status: 'CANCELLED', decided_at: sql<Date>`now()` })
          .where('id', '=', pending.id)
          .execute();
      }
      const revision = await trx
        .insertInto('establishment_revisions')
        .values({
          establishment_id: id,
          submitted_by_id: userId,
          proposed_changes: storedChanges({ deletion: true }),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          revision_id: revision.id,
          actor_id: userId,
          action: 'SUBMIT',
          from_status: 'PUBLISHED',
          to_status: 'PUBLISHED',
        })
        .execute();
      asked = true;
    });
    if (gone !== null) {
      await this.media.deleteFiles(gone);
      return null;
    }
    const listing = await this.getOwn(userId, id);
    if (asked) {
      this.alerts.notify({
        kind: 'DELETION_REQUESTED',
        listingId: id,
        listingName: listing.name,
      });
    }
    return listing;
  }

  /**
   * Archives a listing: out of the public and of its professional's list,
   * its photos deleted. The log stays (append-only), so the row stays too.
   * Returns the files to delete once the transaction is over. The caller
   * holds the listing's lock and writes the log line.
   */
  async archiveListing(
    trx: Transaction<Database>,
    id: string,
  ): Promise<string[]> {
    await trx
      .updateTable('establishments')
      .set({ publication_status: 'ARCHIVED' })
      .where('id', '=', id)
      .execute();
    const media = await trx
      .deleteFrom('media')
      .where('establishment_id', '=', id)
      .returning('storage_key')
      .execute();
    return media.map((row) => row.storage_key);
  }

  /** Withdraws the change waiting for the administrator. */
  async cancelRevision(userId: string, id: string): Promise<OwnListing> {
    await this.db.transaction().execute(async (trx) => {
      await this.lockOwn(trx, userId, id);
      const cancelled = await trx
        .updateTable('establishment_revisions')
        .set({ status: 'CANCELLED', decided_at: sql<Date>`now()` })
        .where('establishment_id', '=', id)
        .where('status', '=', 'PENDING')
        .returning('id')
        .executeTakeFirst();
      if (!cancelled) {
        throw new NotFoundException({
          message: 'Aucune modification en attente pour cette fiche.',
        });
      }
    });
    return this.getOwn(userId, id);
  }

  /**
   * Applies an approved change to the published listing, checked again: the
   * catalogue or the categories may have changed while it waited. The
   * caller holds the listing's lock (moderation).
   */
  async applyRevision(
    trx: Transaction<Database>,
    id: string,
    changes: ProposedChanges,
  ): Promise<void> {
    const listing = await trx
      .selectFrom('establishments')
      .select([
        'name',
        'category_id as categoryId',
        'entity_type as entityType',
      ])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    if (changes.details) {
      await this.checkCategory(
        trx,
        changes.details.categoryId,
        listing.entityType,
      );
      await this.writeDetails(trx, id, listing, changes.details, {
        draft: false,
      });
    }
    if (changes.location) {
      await this.checkLocation(changes.location);
      await this.writeLocation(trx, id, changes.location);
    }
    if (changes.services) {
      const category = changes.details?.categoryId ?? listing.categoryId;
      await this.checkServices(trx, category, changes.services);
      await this.writeServices(trx, id, changes.services);
    }
  }

  /**
   * Puts a fixed place where the administrator says (ADR-098), in the
   * commune the point falls in. A home or a mobile activity is refused: their
   * place is told by their professional. The caller holds the listing's lock.
   */
  async correctPosition(
    trx: Transaction<Database>,
    id: string,
    { point, addressHint }: PositionInput,
  ): Promise<void> {
    const found = await this.territory.locate(point);
    if (!found) {
      throw badField(
        'point',
        'Cette position est hors du Grand Lomé. Vérifiez les coordonnées : la latitude (environ 6), puis la longitude (environ 1).',
      );
    }
    const moved = await trx
      .updateTable('locations')
      .set(
        locationColumns({
          type: 'FIXED',
          communeId: found.commune.id,
          point,
          source: 'ADMIN',
          accuracyM: null,
          capturedAt: null,
          addressHint,
          servedCommuneIds: [],
        }),
      )
      .where('establishment_id', '=', id)
      .where('is_primary', '=', true)
      .where('location_type', '=', 'FIXED')
      .returning('id')
      .executeTakeFirst();
    if (!moved) {
      throw new ConflictException({
        code: 'INVALID_STATE',
        message:
          'Seul un lieu fixe se corrige ici : une activité à domicile ou mobile indique elle-même où elle est.',
      });
    }
  }

  /**
   * Changes the icon beside the listing's name, whatever its state: a
   * drawing changes nothing the public relies on, and a photo is shown only
   * once a moderator approved it.
   */
  async setAvatar(
    userId: string,
    id: string,
    avatar: ListingAvatar,
  ): Promise<OwnListing> {
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      if (listing.status === 'ARCHIVED') {
        throw new ConflictException({
          message:
            'Cette fiche ne peut pas être modifiée dans son état actuel.',
        });
      }
      if (avatar === 'photo' || avatar === 'image') {
        const media = await trx
          .selectFrom('media')
          .select('id')
          .where('establishment_id', '=', id)
          .where('kind', '=', avatar === 'photo' ? 'PHOTO' : 'ICON')
          .where('status', '!=', 'REJECTED')
          .executeTakeFirst();
        if (!media) {
          throw badField(
            'avatar',
            avatar === 'photo'
              ? "Ajoutez d'abord une photo pour l'utiliser comme icône."
              : "Importez d'abord une image pour l'utiliser comme icône.",
          );
        }
      }
      await trx
        .updateTable('establishments')
        .set({ avatar })
        .where('id', '=', id)
        .execute();
    });
    return this.load(id, userId);
  }

  /**
   * Replaces the services of a draft, chosen in the catalogue of its
   * category; a rejected listing becomes a draft again, as for its details.
   * Those of a published listing wait for the administrator (ADR-008).
   */
  async replaceServices(
    userId: string,
    id: string,
    services: ListingServiceInput[],
  ): Promise<OwnListing> {
    let opened = false;
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      if (isLive(listing.status)) {
        opened = await this.propose(trx, userId, id, listing, { services });
        return;
      }
      assertEditable(listing.status);
      await this.checkServices(trx, listing.categoryId, services);
      await this.writeServices(trx, id, services);
      if (listing.status === 'REJECTED') {
        await trx
          .updateTable('establishments')
          .set({ publication_status: 'DRAFT' })
          .where('id', '=', id)
          .execute();
        await logReopening(trx, userId, id);
      }
    });
    return this.afterChange(userId, id, opened);
  }

  /**
   * Replaces the place of a draft: type, commune, point, landmark, served
   * communes. A rejected listing becomes a draft again, as for its details:
   * a refusal for a wrong position can now be corrected.
   */
  async replaceLocation(
    userId: string,
    id: string,
    location: DraftLocationInput,
  ): Promise<OwnListing> {
    // Before the lock: it reads the territory, and a refusal costs nothing.
    await this.checkLocation(location);
    let opened = false;
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      if (isLive(listing.status)) {
        opened = await this.propose(trx, userId, id, listing, { location });
        return;
      }
      assertEditable(listing.status);
      await this.writeLocation(trx, id, location);
      if (listing.status === 'REJECTED') {
        await trx
          .updateTable('establishments')
          .set({ publication_status: 'DRAFT' })
          .where('id', '=', id)
          .execute();
        await logReopening(trx, userId, id);
      }
    });
    return this.afterChange(userId, id, opened);
  }

  private async writeLocation(
    trx: Transaction<Database>,
    id: string,
    location: DraftLocationInput,
  ): Promise<void> {
    const saved = await trx
      .updateTable('locations')
      .set(locationColumns(location))
      .where('establishment_id', '=', id)
      .where('is_primary', '=', true)
      .returning('id')
      .executeTakeFirstOrThrow();
    await trx
      .deleteFrom('location_served_communes')
      .where('location_id', '=', saved.id)
      .execute();
    await this.saveServedCommunes(trx, saved.id, location);
  }

  /** Active services of the catalogue of the category (ADR-006, ADR-065). */
  private async checkServices(
    trx: Transaction<Database>,
    categoryId: string,
    services: ListingServiceInput[],
  ): Promise<void> {
    const ids = services.map((service) => service.serviceId);
    if (ids.length === 0) return;
    const known = await trx
      .selectFrom('services')
      .select('id')
      .where('id', 'in', ids)
      .where('category_id', '=', rootCategory(categoryId))
      .where('is_active', '=', true)
      .execute();
    if (known.length !== ids.length) {
      throw badField(
        'services',
        "Un service choisi n'existe pas pour la catégorie de cette fiche.",
      );
    }
  }

  private async writeServices(
    trx: Transaction<Database>,
    id: string,
    services: ListingServiceInput[],
  ): Promise<void> {
    await trx
      .deleteFrom('establishment_services')
      .where('establishment_id', '=', id)
      .execute();
    if (services.length > 0) {
      await trx
        .insertInto('establishment_services')
        .values(
          services.map((service) => ({
            establishment_id: id,
            service_id: service.serviceId,
            details: service.details,
          })),
        )
        .execute();
    }
  }

  /** Communes that exist, and a point in or near Grand Lomé. */
  private async checkLocation(location: DraftLocationInput): Promise<void> {
    const communeIds = [location.communeId, ...location.servedCommuneIds];
    const known = await this.db
      .selectFrom('communes')
      .select('id')
      .where('id', 'in', communeIds)
      .execute();
    if (new Set(known.map((row) => row.id)).size !== new Set(communeIds).size) {
      throw badField('location.communeId', 'Commune inconnue.');
    }
    if (
      location.point &&
      !(await this.territory.isNearGrandLome(location.point))
    ) {
      throw badField(
        'location.point',
        'Cette position est hors du Grand Lomé. Relevez-la devant votre activité.',
      );
    }
  }

  private async saveServedCommunes(
    trx: Transaction<Database>,
    locationId: string,
    location: DraftLocationInput,
  ): Promise<void> {
    if (location.servedCommuneIds.length === 0) return;
    await trx
      .insertInto('location_served_communes')
      .values(
        location.servedCommuneIds.map((communeId) => ({
          location_id: locationId,
          commune_id: communeId,
        })),
      )
      .execute();
  }

  /**
   * DRAFT → PENDING, with its line in the log, in one transaction. The row
   * lock makes a double tap submit once: the second one finds it PENDING.
   */
  async submit(userId: string, id: string): Promise<OwnListing> {
    await this.db.transaction().execute(async (trx) => {
      const listing = await this.lockOwn(trx, userId, id);
      if (listing.status !== 'DRAFT') {
        throw new ConflictException({
          message:
            listing.status === 'PENDING'
              ? 'Cette fiche est déjà en attente de validation.'
              : listing.status === 'REJECTED'
                ? 'Corrigez la fiche avant de la renvoyer.'
                : 'Cette fiche ne peut pas être envoyée dans son état actuel.',
        });
      }

      const category = await trx
        .selectFrom('categories')
        .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
        .select(
          sql<boolean>`categories.is_active AND coalesce(parent.is_active, true)`.as(
            'is_active',
          ),
        )
        .where('categories.id', '=', listing.categoryId)
        .executeTakeFirst();
      const location = await trx
        .selectFrom('locations')
        .select((eb) => [
          'location_type',
          sql<boolean>`geom IS NOT NULL`.as('has_point'),
          eb
            .selectFrom('location_served_communes')
            .select((inner) => inner.fn.countAll<string>().as('count'))
            .whereRef(
              'location_served_communes.location_id',
              '=',
              'locations.id',
            )
            .as('served'),
        ])
        .where('establishment_id', '=', id)
        .where('is_primary', '=', true)
        .executeTakeFirst();

      const missing = missingForSubmission({
        ...listing,
        categoryActive: category?.is_active ?? false,
        location: location
          ? {
              type: location.location_type,
              hasPoint: location.has_point,
              servedCommunes: Number(location.served),
            }
          : null,
      });
      if (Object.keys(missing).length > 0) {
        throw new UnprocessableEntityException({
          code: 'SUBMISSION_INCOMPLETE',
          message: "Complétez la fiche avant de l'envoyer.",
          fields: missing,
        });
      }

      await trx
        .updateTable('establishments')
        .set({ publication_status: 'PENDING' })
        .where('id', '=', id)
        .execute();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: userId,
          action: 'SUBMIT',
          from_status: 'DRAFT',
          to_status: 'PENDING',
        })
        .execute();
    });
    const listing = await this.getOwn(userId, id);
    this.alerts.notify({
      kind: 'LISTING_SUBMITTED',
      listingId: id,
      listingName: listing.name,
    });
    return listing;
  }

  private async lockOwn(
    trx: Transaction<Database>,
    userId: string,
    id: string,
  ) {
    const listing = await trx
      .selectFrom('establishments')
      .select([
        'name',
        'publication_status as status',
        'entity_type as entityType',
        'category_id as categoryId',
        'description',
        'phone',
        'whatsapp',
      ])
      .where('id', '=', id)
      .where(ownedBy(userId))
      .forUpdate()
      .executeTakeFirst();
    // Deleted (archived): gone for its professional.
    if (!listing || listing.status === 'ARCHIVED')
      throw new NotFoundException({ message: 'Fiche introuvable.' });
    return listing;
  }

  /** Whether the listing's category, and its parent, are still offered. */
  async categoryOffered(
    db: Kysely<Database>,
    listingId: string,
  ): Promise<boolean> {
    const row = await db
      .selectFrom('establishments')
      .innerJoin('categories', 'categories.id', 'establishments.category_id')
      .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
      .select(
        sql<boolean>`categories.is_active AND coalesce(parent.is_active, true)`.as(
          'offered',
        ),
      )
      .where('establishments.id', '=', listingId)
      .executeTakeFirst();
    return row?.offered ?? false;
  }

  private async checkCategory(
    db: Kysely<Database>,
    categoryId: string,
    entityType: EntityType,
  ): Promise<void> {
    // A subcategory counts only while its parent is offered too (ADR-065).
    const category = await db
      .selectFrom('categories')
      .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
      .select('categories.applicable_to')
      .where('categories.id', '=', categoryId)
      .where('categories.is_active', '=', true)
      .where((eb) =>
        eb.or([
          eb('categories.parent_id', 'is', null),
          eb('parent.is_active', '=', true),
        ]),
      )
      .executeTakeFirst();
    if (
      !category ||
      (category.applicable_to !== null && category.applicable_to !== entityType)
    ) {
      throw badField(
        'categoryId',
        "Cette catégorie n'existe pas pour ce type de fiche.",
      );
    }
  }

  /** One listing of its owner, exact point included; 404 for anyone else. */
  async getOwn(userId: string, id: string): Promise<OwnListing> {
    const listing = await this.load(id, userId);
    // Deleted: gone for its professional, as in their list.
    if (listing.status === 'ARCHIVED') {
      throw new NotFoundException({ message: 'Fiche introuvable.' });
    }
    return listing;
  }

  /** Any listing, for moderators (the route checks the role). */
  getForModeration(id: string): Promise<OwnListing> {
    return this.load(id, null);
  }

  private async load(id: string, ownerId: string | null): Promise<OwnListing> {
    let query = this.db
      .selectFrom('establishments')
      .innerJoin('categories', 'categories.id', 'establishments.category_id')
      .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
      .select([
        'establishments.id',
        'establishments.name',
        'establishments.slug',
        'establishments.publication_status',
        'establishments.entity_type',
        'establishments.description',
        'establishments.phone',
        'establishments.whatsapp',
        'establishments.email',
        'establishments.links',
        'establishments.opening_hours',
        'establishments.avatar',
        'establishments.owner_id',
        coverPhoto,
        iconImage('id'),
        iconImage('status'),
        iconImage('rejection_reason'),
        'categories.id as category_id',
        'categories.name as category_name',
        'categories.slug as category_slug',
        'parent.slug as parent_slug',
      ])
      .where('establishments.id', '=', id);
    if (ownerId !== null) {
      query = query.where(ownedBy(ownerId));
    }
    const listing = await query.executeTakeFirst();
    // Same answer for "not yours" and "does not exist".
    if (!listing)
      throw new NotFoundException({ message: 'Fiche introuvable.' });

    const location = await this.db
      .selectFrom('locations')
      .innerJoin('communes', 'communes.id', 'locations.commune_id')
      .select([
        'locations.id',
        'locations.location_type',
        'locations.visibility',
        'locations.position_accuracy_m',
        'locations.position_source',
        'locations.position_captured_at',
        'locations.address_hint',
        'communes.id as commune_id',
        'communes.name as commune_name',
        sql<number | null>`ST_Y(locations.geom::geometry)`.as('lat'),
        sql<number | null>`ST_X(locations.geom::geometry)`.as('lng'),
      ])
      .where('locations.establishment_id', '=', id)
      .where('locations.is_primary', '=', true)
      .executeTakeFirst();

    const served = location
      ? await this.db
          .selectFrom('location_served_communes')
          .innerJoin(
            'communes',
            'communes.id',
            'location_served_communes.commune_id',
          )
          .select(['communes.id', 'communes.name'])
          .where('location_served_communes.location_id', '=', location.id)
          .orderBy('communes.slug')
          .execute()
      : [];

    // The last refusal or request for corrections, unless sent again since.
    const lastDecision = await this.db
      .selectFrom('moderation_log')
      .select(['action', 'reason', 'created_at'])
      .where('establishment_id', '=', id)
      .where('action', 'in', ['REJECT', 'REQUEST_CHANGES', 'SUBMIT'])
      // A refused change of a published listing is told by its revision.
      .where('revision_id', 'is', null)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    const suspension =
      listing.publication_status === 'SUSPENDED'
        ? await this.db
            .selectFrom('moderation_log')
            .select(['reason', 'created_at'])
            .where('establishment_id', '=', id)
            .where('action', '=', 'SUSPEND')
            .orderBy('created_at', 'desc')
            .limit(1)
            .executeTakeFirst()
        : undefined;
    // An administrator's correction (ADR-073), unless a change was proposed
    // since. Only a live listing is corrected so: reopening a refused listing
    // and creating an assisted one (ADR-012) are EDIT lines too.
    const lastEdit = await this.db
      .selectFrom('moderation_log')
      .select(['action', 'reason', 'created_at'])
      .where('establishment_id', '=', id)
      .where((eb) =>
        eb.or([
          eb('action', '=', 'SUBMIT'),
          eb.and([
            eb('action', '=', 'EDIT'),
            eb('from_status', 'in', ['PUBLISHED', 'SUSPENDED']),
          ]),
        ]),
      )
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst();

    return {
      id: listing.id,
      name: listing.name,
      slug: listing.slug,
      status: listing.publication_status,
      entityType: listing.entity_type,
      category: {
        id: listing.category_id,
        name: listing.category_name,
        slug: listing.category_slug,
        parentSlug: listing.parent_slug,
      },
      avatar: listing.avatar,
      coverPhotoId: listing.cover_photo_id,
      iconImage: ownIconImage(listing),
      assisted: listing.owner_id === null,
      description: listing.description,
      phone: listing.phone,
      whatsapp: listing.whatsapp,
      email: listing.email,
      links: (listing.links as ListingLinks | null) ?? null,
      openingHours: (listing.opening_hours as OpeningHours | null) ?? null,
      services: await loadServices(this.db, id),
      rejection:
        lastDecision?.action === 'REJECT' && lastDecision.reason
          ? { reason: lastDecision.reason, at: lastDecision.created_at }
          : null,
      changeRequest:
        lastDecision?.action === 'REQUEST_CHANGES' && lastDecision.reason
          ? { reason: lastDecision.reason, at: lastDecision.created_at }
          : null,
      suspension: suspension?.reason
        ? { reason: suspension.reason, at: suspension.created_at }
        : null,
      teamEdit:
        lastEdit?.action === 'EDIT' && lastEdit.reason
          ? { reason: lastEdit.reason, at: lastEdit.created_at }
          : null,
      location: location
        ? {
            type: location.location_type,
            visibility: location.visibility,
            commune: { id: location.commune_id, name: location.commune_name },
            point:
              location.lat !== null && location.lng !== null
                ? { lat: location.lat, lng: location.lng }
                : null,
            accuracyM: location.position_accuracy_m,
            capturedAt: location.position_captured_at,
            source: location.position_source,
            addressHint: location.address_hint,
            servedCommunes: served,
          }
        : null,
      revision: await this.loadRevision(id),
    };
  }

  /** The last revision, with its parts shown like the listing. */
  private async loadRevision(id: string): Promise<OwnRevision | null> {
    const row = await this.db
      .selectFrom('establishment_revisions')
      .select([
        'id',
        'status',
        'proposed_changes',
        'rejection_reason',
        'created_at',
        'decided_at',
      ])
      .where('establishment_id', '=', id)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (!row || row.status === 'CANCELLED') return null;
    const changes = readStoredChanges(row.proposed_changes);
    const proposed: OwnRevision['proposed'] = {};

    if (changes.details) {
      const { categoryId, ...details } = changes.details;
      const category = await this.db
        .selectFrom('categories')
        .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
        .select([
          'categories.id',
          'categories.name',
          'categories.slug',
          'parent.slug as parent_slug',
        ])
        .where('categories.id', '=', categoryId)
        .executeTakeFirst();
      proposed.details = {
        ...details,
        // A change sent before links existed has none.
        links: details.links ?? null,
        category: {
          id: categoryId,
          name: category?.name ?? '',
          slug: category?.slug ?? '',
          parentSlug: category?.parent_slug ?? null,
        },
      };
    }

    if (changes.location) {
      const location = changes.location;
      const ids = [location.communeId, ...location.servedCommuneIds];
      const communes = await this.db
        .selectFrom('communes')
        .select(['id', 'name', 'slug'])
        .where('id', 'in', ids)
        .orderBy('slug')
        .execute();
      const named = (communeId: string) => ({
        id: communeId,
        name: communes.find((c) => c.id === communeId)?.name ?? '',
      });
      proposed.location = {
        type: location.type,
        visibility: VISIBILITY[location.type],
        commune: named(location.communeId),
        point: location.point,
        accuracyM: location.point ? location.accuracyM : null,
        capturedAt: location.point ? location.capturedAt : null,
        source: location.point ? location.source : null,
        addressHint: location.addressHint,
        servedCommunes: communes
          .filter((c) => location.servedCommuneIds.includes(c.id))
          .map((c) => ({ id: c.id, name: c.name })),
      };
    }

    if (changes.services) {
      const ids = changes.services.map((service) => service.serviceId);
      const names =
        ids.length === 0
          ? []
          : await this.db
              .selectFrom('services')
              .select(['id', 'name'])
              .where('id', 'in', ids)
              .execute();
      proposed.services = changes.services
        .map((service) => ({
          id: service.serviceId,
          name: names.find((n) => n.id === service.serviceId)?.name ?? '',
          details: service.details,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    }
    if (changes.deletion) proposed.deletion = true;

    return {
      id: row.id,
      status: row.status,
      createdAt: row.created_at,
      decidedAt: row.decided_at,
      rejectionReason: row.rejection_reason,
      proposed,
    };
  }
}
