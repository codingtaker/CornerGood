import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Kysely, sql, type Transaction } from 'kysely';
import { TeamAlertsService } from '../alerts/team-alerts.service';
import { KYSELY } from '../database/database.module';
import type {
  Database,
  EntityType,
  LocationType,
  MediaKind,
  MediaStatus,
  ModerationAction,
  PublicationStatus,
  UserRole,
  VerificationMethod,
  VerificationStatus,
} from '../database/database.types';
import { ListingsService } from '../listings/listings.service';
import { MediaService } from '../media/media.service';
import type { OwnListing } from '../listings/listings.service';
import type {
  ListingDetailsInput,
  PositionInput,
} from '../listings/listing-input';
import { readStoredChanges } from '../listings/revisions';
import {
  DIRECTORY_PAGE_SIZE,
  DIRECTORY_STATUSES,
  escapeLike,
} from './directory-input';
import type { DirectoryQuery } from './directory-input';

/** Long enough to explain, short enough to read on a phone. */
export const MAX_REASON_LENGTH = 500;

export interface QueuedListing {
  id: string;
  name: string;
  entityType: EntityType;
  /** PENDING, or PUBLISHED / SUSPENDED with a photo or a change to check. */
  status: PublicationStatus;
  category: string;
  commune: string | null;
  locationType: LocationType | null;
  submittedAt: Date;
  pendingPhotos: number;
  /** A published listing whose professional proposed a change (ADR-008). */
  pendingRevision: boolean;
  /** That waiting change is a request to delete the listing. */
  pendingDeletion: boolean;
  /** Handed to the administrator by a moderator since it was sent (UC24). */
  escalation: Escalation | null;
}

/** A moderator's hand-over to the administrator (UC24, ADR-083). */
export interface Escalation {
  by: string;
  note: string;
  at: Date;
}

/** One line of the list of all listings (ADR-077). */
export interface DirectoryListing {
  id: string;
  name: string;
  entityType: EntityType;
  status: PublicationStatus;
  verificationStatus: VerificationStatus;
  category: { slug: string; name: string };
  commune: string | null;
  /** Null for a listing of an actor without an account (ADR-074). */
  ownerName: string | null;
  assisted: boolean;
  updatedAt: Date;
}

export interface DirectoryPage {
  listings: DirectoryListing[];
  meta: { page: number; limit: number; total: number };
}

export interface ModerationPhoto {
  id: string;
  /** PHOTO (the gallery) or ICON (the image of its icon). */
  kind: MediaKind;
  status: MediaStatus;
  isCover: boolean;
  rejectionReason: string | null;
}

export interface LogEntry {
  id: string;
  action: ModerationAction;
  fromStatus: PublicationStatus | null;
  toStatus: PublicationStatus | null;
  reason: string | null;
  /** How the team checked the listing, on a VERIFY or UNVERIFY line. */
  verificationMethod: VerificationMethod | null;
  mediaId: string | null;
  /** Set when the line is about a change of a published listing. */
  revisionId: string | null;
  /** That change was a request to delete the listing. */
  deletion: boolean;
  actor: { name: string; role: UserRole };
  at: Date;
}

export interface ModerationListing extends OwnListing {
  /** Null once the account is deleted. */
  owner: { name: string; phone: string | null } | null;
  publishedAt: Date | null;
  /** Checked by the team, apart from its publication (ADR-018, ADR-080). */
  verification: { status: VerificationStatus; lastVerifiedAt: Date | null };
  photos: ModerationPhoto[];
  log: LogEntry[];
}

/** 409 with a stable code: a repeated or late decision fails cleanly. */
function invalidState(message: string): ConflictException {
  return new ConflictException({ code: 'INVALID_STATE', message });
}

/** What the administrator should look at (UC24): required, bounded. */
export function readEscalationNote(body: unknown): string {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { note?: unknown }).note
      : undefined;
  const note = typeof raw === 'string' ? raw.trim() : '';
  if (note.length === 0 || note.length > MAX_REASON_LENGTH) {
    throw new UnprocessableEntityException({
      code: 'NOTE_REQUIRED',
      message: `Dites à l'administrateur ce qu'il doit regarder, en 1 à ${MAX_REASON_LENGTH} caractères.`,
      fields: { note: 'Note requise.' },
    });
  }
  return note;
}

/**
 * The latest hand-over since the latest submission, as JSON, for a query on
 * establishments: a new submission or change starts afresh.
 */
const ESCALATION = sql<{ by: string; note: string; at: string } | null>`(
  SELECT json_build_object('by', u.full_name, 'note', esc.reason, 'at', esc.created_at)
  FROM moderation_log esc JOIN users u ON u.id = esc.actor_id
  WHERE esc.establishment_id = establishments.id AND esc.action = 'ESCALATE'
    AND esc.created_at >= coalesce((
      SELECT max(sub.created_at) FROM moderation_log sub
      WHERE sub.establishment_id = establishments.id AND sub.action = 'SUBMIT'
    ), '-infinity')
  ORDER BY esc.created_at DESC LIMIT 1
)`;

function readEscalation(
  value: { by: string; note: string; at: string } | null,
): Escalation | null {
  return value
    ? { by: value.by, note: value.note, at: new Date(value.at) }
    : null;
}

/** The reason of a refusal: required, trimmed, bounded (ADR-011). */
export function readReason(body: unknown): string {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { reason?: unknown }).reason
      : undefined;
  const reason = typeof raw === 'string' ? raw.trim() : '';
  if (reason.length === 0 || reason.length > MAX_REASON_LENGTH) {
    throw new UnprocessableEntityException({
      code: 'REASON_REQUIRED',
      message: `Expliquez la décision en 1 à ${MAX_REASON_LENGTH} caractères : le professionnel la lira.`,
      fields: { reason: 'Motif requis.' },
    });
  }
  return reason;
}

export const VERIFICATION_METHODS: readonly VerificationMethod[] = [
  'VISIT',
  'PHONE',
];

export interface VerificationInput {
  method: VerificationMethod;
  note: string | null;
}

/**
 * What the team says when it checks a listing (ADR-080): how (a visit or a
 * call), and a note of at most 500 characters, required when the listing is
 * not confirmed (the next one to read it must know why).
 */
export function readVerification(
  body: unknown,
  noteRequired: boolean,
): VerificationInput {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { method?: unknown; note?: unknown })
      : {};
  const fields: Record<string, string> = {};
  const method = VERIFICATION_METHODS.find((m) => m === raw.method);
  if (!method) fields.method = 'Choisissez : visite sur place ou appel.';
  const note = typeof raw.note === 'string' ? raw.note.trim() : '';
  if (note.length > MAX_REASON_LENGTH) {
    fields.note = `${MAX_REASON_LENGTH} caractères au plus.`;
  } else if (noteRequired && note.length === 0) {
    fields.note = "Dites ce qui n'a pas pu être confirmé.";
  }
  if (!method || Object.keys(fields).length > 0) {
    throw new UnprocessableEntityException({
      message: 'Vérifiez les champs indiqués.',
      fields,
    });
  }
  return { method, note: note.length > 0 ? note : null };
}

/** A listing still in the work of its professional is not checked yet. */
const VERIFIABLE: readonly PublicationStatus[] = [
  'PENDING',
  'PUBLISHED',
  'SUSPENDED',
];

/**
 * Decisions of the back-office (S4). Each one changes a status and writes its
 * line in moderation_log in the same transaction (ADR-011), behind a row lock:
 * two moderators deciding at once see the first decision, not the old status.
 */
@Injectable()
export class ModerationService {
  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    private readonly listings: ListingsService,
    private readonly media: MediaService,
    private readonly alerts: TeamAlertsService,
  ) {}

  /** Listings awaiting a decision, the oldest submission first. */
  async queue(): Promise<QueuedListing[]> {
    const rows = await this.db
      .selectFrom('establishments')
      .innerJoin('categories', 'categories.id', 'establishments.category_id')
      .leftJoin('locations', (join) =>
        join
          .onRef('locations.establishment_id', '=', 'establishments.id')
          .on('locations.is_primary', '=', true),
      )
      .leftJoin('communes', 'communes.id', 'locations.commune_id')
      .select((eb) => [
        'establishments.id',
        'establishments.name',
        'establishments.entity_type',
        'establishments.publication_status',
        'categories.name as category',
        'communes.name as commune',
        'locations.location_type',
        eb
          .selectFrom('moderation_log')
          .select((inner) => inner.fn.max('created_at').as('at'))
          .whereRef('moderation_log.establishment_id', '=', 'establishments.id')
          .where('moderation_log.action', '=', 'SUBMIT')
          .as('submitted_at'),
        eb
          .selectFrom('media')
          .select((inner) => inner.fn.countAll<string>().as('count'))
          .whereRef('media.establishment_id', '=', 'establishments.id')
          .where('media.status', '=', 'PENDING')
          .as('pending_photos'),
        eb
          .exists(
            eb
              .selectFrom('establishment_revisions')
              .select('establishment_revisions.id')
              .whereRef(
                'establishment_revisions.establishment_id',
                '=',
                'establishments.id',
              )
              .where('establishment_revisions.status', '=', 'PENDING'),
          )
          .as('pending_revision'),
        eb
          .exists(
            eb
              .selectFrom('establishment_revisions')
              .select('establishment_revisions.id')
              .whereRef(
                'establishment_revisions.establishment_id',
                '=',
                'establishments.id',
              )
              .where('establishment_revisions.status', '=', 'PENDING')
              .where(
                sql<boolean>`establishment_revisions.proposed_changes ? 'deletion'`,
              ),
          )
          .as('pending_deletion'),
        ESCALATION.as('escalation'),
      ])
      // Sent for validation, or published (or suspended) with something to
      // check: an image or a change proposed by its professional.
      .where((eb) =>
        eb.or([
          eb('establishments.publication_status', '=', 'PENDING'),
          eb.and([
            eb('establishments.publication_status', 'in', [
              'PUBLISHED',
              'SUSPENDED',
            ]),
            eb.or([
              eb.exists(
                eb
                  .selectFrom('media')
                  .select('media.id')
                  .whereRef('media.establishment_id', '=', 'establishments.id')
                  .where('media.status', '=', 'PENDING'),
              ),
              eb.exists(
                eb
                  .selectFrom('establishment_revisions')
                  .select('establishment_revisions.id')
                  .whereRef(
                    'establishment_revisions.establishment_id',
                    '=',
                    'establishments.id',
                  )
                  .where('establishment_revisions.status', '=', 'PENDING'),
              ),
            ]),
          ]),
        ]),
      )
      .orderBy('submitted_at', 'asc')
      .execute();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      entityType: row.entity_type,
      status: row.publication_status,
      category: row.category,
      commune: row.commune,
      locationType: row.location_type,
      submittedAt: row.submitted_at as Date,
      pendingPhotos: Number(row.pending_photos),
      pendingRevision: Boolean(row.pending_revision),
      pendingDeletion: Boolean(row.pending_deletion),
      escalation: readEscalation(row.escalation),
    }));
  }

  /**
   * Every listing sent at least once for validation, filtered, most recently
   * changed first (ADR-077). Drafts stay out: they are the professional's.
   */
  async directory(query: DirectoryQuery): Promise<DirectoryPage> {
    let base = this.db
      .selectFrom('establishments')
      .innerJoin('categories', 'categories.id', 'establishments.category_id')
      .leftJoin('categories as parent', 'parent.id', 'categories.parent_id')
      .leftJoin('locations', (join) =>
        join
          .onRef('locations.establishment_id', '=', 'establishments.id')
          .on('locations.is_primary', '=', true),
      )
      .leftJoin('communes', 'communes.id', 'locations.commune_id')
      .where('establishments.publication_status', 'in', [
        ...DIRECTORY_STATUSES,
      ]);
    if (query.status) {
      base = base.where('establishments.publication_status', '=', query.status);
    }
    if (query.name) {
      const pattern = `%${escapeLike(query.name)}%`;
      base = base.where(
        sql<boolean>`search_fold(establishments.name) LIKE ${pattern} ESCAPE '\'`,
      );
    }
    if (query.category) {
      const slug = query.category;
      base = base.where((eb) =>
        eb.or([eb('categories.slug', '=', slug), eb('parent.slug', '=', slug)]),
      );
    }
    if (query.commune) {
      base = base.where('communes.slug', '=', query.commune);
    }
    if (query.owner) {
      base = base.where('establishments.owner_id', '=', query.owner);
    }

    const [{ total }, rows] = await Promise.all([
      base
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .executeTakeFirstOrThrow(),
      base
        .leftJoin('users', 'users.id', 'establishments.owner_id')
        .select([
          'establishments.id',
          'establishments.name',
          'establishments.entity_type',
          'establishments.publication_status',
          'establishments.verification_status',
          'establishments.owner_id',
          'establishments.updated_at',
          'categories.slug as category_slug',
          'categories.name as category',
          'communes.name as commune',
          'users.full_name as owner_name',
        ])
        .orderBy('establishments.updated_at', 'desc')
        .orderBy('establishments.id')
        .limit(DIRECTORY_PAGE_SIZE)
        .offset((query.page - 1) * DIRECTORY_PAGE_SIZE)
        .execute(),
    ]);
    return {
      listings: rows.map((row) => ({
        id: row.id,
        name: row.name,
        entityType: row.entity_type,
        status: row.publication_status,
        verificationStatus: row.verification_status,
        category: { slug: row.category_slug, name: row.category },
        commune: row.commune,
        ownerName: row.owner_name,
        assisted: row.owner_id === null,
        updatedAt: row.updated_at,
      })),
      meta: {
        page: query.page,
        limit: DIRECTORY_PAGE_SIZE,
        total: Number(total),
      },
    };
  }

  /** Everything needed to decide: private data, photos and history. */
  async get(id: string): Promise<ModerationListing> {
    const listing = await this.listings.getForModeration(id);
    const [extra, photos, log] = await Promise.all([
      this.db
        .selectFrom('establishments')
        .leftJoin('users', 'users.id', 'establishments.owner_id')
        .select([
          'establishments.published_at',
          'establishments.verification_status',
          'establishments.last_verified_at',
          'users.full_name as owner_name',
          'users.phone as owner_phone',
          'users.deleted_at as owner_deleted_at',
        ])
        .where('establishments.id', '=', id)
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('media')
        .select(['id', 'kind', 'status', 'is_cover', 'rejection_reason'])
        .where('establishment_id', '=', id)
        .orderBy('is_cover', 'desc')
        .orderBy('display_order')
        .orderBy('created_at')
        .execute(),
      this.db
        .selectFrom('moderation_log')
        .innerJoin('users', 'users.id', 'moderation_log.actor_id')
        .leftJoin(
          'establishment_revisions',
          'establishment_revisions.id',
          'moderation_log.revision_id',
        )
        .select([
          sql<boolean>`coalesce(establishment_revisions.proposed_changes ? 'deletion', false)`.as(
            'deletion',
          ),
          'moderation_log.id',
          'moderation_log.action',
          'moderation_log.from_status',
          'moderation_log.to_status',
          'moderation_log.reason',
          'moderation_log.verification_method',
          'moderation_log.media_id',
          'moderation_log.revision_id',
          'moderation_log.created_at',
          'users.full_name',
          'users.role',
        ])
        .where('moderation_log.establishment_id', '=', id)
        .orderBy('moderation_log.created_at', 'desc')
        .execute(),
    ]);

    return {
      ...listing,
      owner:
        extra.owner_name !== null && extra.owner_deleted_at === null
          ? { name: extra.owner_name, phone: extra.owner_phone }
          : null,
      publishedAt: extra.published_at,
      verification: {
        status: extra.verification_status,
        lastVerifiedAt: extra.last_verified_at,
      },
      photos: photos.map((photo) => ({
        id: photo.id,
        kind: photo.kind,
        status: photo.status,
        isCover: photo.is_cover,
        rejectionReason: photo.rejection_reason,
      })),
      log: log.map((entry) => ({
        id: entry.id,
        action: entry.action,
        fromStatus: entry.from_status,
        toStatus: entry.to_status,
        reason: entry.reason,
        verificationMethod: entry.verification_method,
        mediaId: entry.media_id,
        revisionId: entry.revision_id,
        deletion: entry.deletion,
        actor: { name: entry.full_name, role: entry.role },
        at: entry.created_at,
      })),
    };
  }

  /**
   * The team checked the listing, by a visit or a call (ADR-080): it is
   * VERIFIED from now, whatever it was, and the date of the check is kept
   * (shown to visitors). Checking it again renews the date. Its publication
   * does not change (ADR-018).
   */
  async verify(
    actorId: string,
    id: string,
    input: VerificationInput,
  ): Promise<ModerationListing> {
    await this.check(actorId, id, 'VERIFY', input);
    return this.get(id);
  }

  /**
   * The team could not confirm the listing (ADR-080): UNVERIFIED, with why.
   * The date of the last good check stays in base but is no longer shown.
   */
  async unverify(
    actorId: string,
    id: string,
    input: VerificationInput,
  ): Promise<ModerationListing> {
    await this.check(actorId, id, 'UNVERIFY', input);
    return this.get(id);
  }

  private async check(
    actorId: string,
    id: string,
    action: 'VERIFY' | 'UNVERIFY',
    input: VerificationInput,
  ): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .selectFrom('establishments')
        .select(['publication_status', 'verification_status'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      const live = listing.publication_status;
      if (!VERIFIABLE.includes(live)) {
        throw invalidState(
          'Seule une fiche en attente, publiée ou suspendue se vérifie : celle-ci est encore entre les mains de son professionnel.',
        );
      }
      if (
        action === 'UNVERIFY' &&
        listing.verification_status === 'UNVERIFIED'
      ) {
        throw invalidState('Cette fiche est déjà marquée non vérifiée.');
      }
      await trx
        .updateTable('establishments')
        .set(
          action === 'VERIFY'
            ? {
                verification_status: 'VERIFIED',
                last_verified_at: sql<Date>`now()`,
              }
            : { verification_status: 'UNVERIFIED' },
        )
        .where('id', '=', id)
        .execute();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: actorId,
          action,
          from_status: live,
          to_status: live,
          reason: input.note,
          verification_method: input.method,
        })
        .execute();
    });
  }

  /** PENDING → PUBLISHED (ADR-010: administrator only, checked on the route). */
  async approve(actorId: string, id: string): Promise<ModerationListing> {
    await this.decide(actorId, id, {
      action: 'APPROVE',
      to: 'PUBLISHED',
      reason: null,
    });
    return this.get(id);
  }

  /** PENDING → REJECTED; the professional reads the reason, corrects, resends. */
  async reject(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<ModerationListing> {
    await this.decide(actorId, id, {
      action: 'REJECT',
      to: 'REJECTED',
      reason,
    });
    return this.get(id);
  }

  private async decide(
    actorId: string,
    id: string,
    decision: {
      action: 'APPROVE' | 'REJECT';
      to: 'PUBLISHED' | 'REJECTED';
      reason: string | null;
    },
  ): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      if (listing.publication_status !== 'PENDING') {
        throw invalidState(
          "Cette fiche n'est plus en attente de validation : une décision a déjà été prise.",
        );
      }
      await trx
        .updateTable('establishments')
        .set({
          publication_status: decision.to,
          ...(decision.to === 'PUBLISHED'
            ? { published_at: sql<Date>`now()` }
            : {}),
        })
        .where('id', '=', id)
        .execute();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: actorId,
          action: decision.action,
          from_status: 'PENDING',
          to_status: decision.to,
          reason: decision.reason,
        })
        .execute();
    });
  }

  /**
   * PUBLISHED → SUSPENDED (ADR-010, ADR-071: administrator only, checked on
   * the route). The listing leaves search, the map and its public page at
   * once; its professional reads the reason. A change it proposed keeps
   * waiting: it may be the correction.
   */
  async suspend(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<ModerationListing> {
    await this.move(actorId, id, {
      action: 'SUSPEND',
      from: 'PUBLISHED',
      to: 'SUSPENDED',
      reason,
      refusal:
        "Seule une fiche publiée peut être suspendue : celle-ci n'est pas en ligne.",
    });
    return this.get(id);
  }

  /**
   * PUBLISHED, SUSPENDED or REJECTED → ARCHIVED (ADR-087: administrator
   * only, checked on the route). For good, as when a professional deletes
   * a listing: it leaves the public side and its professional's list, its
   * photos are deleted and a change waiting on it is cancelled. The log
   * keeps the reason. A draft is its professional's work in progress, and a
   * listing waiting for a decision is refused or sent back instead.
   */
  async archive(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<ModerationListing> {
    let files: string[] = [];
    await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      const from = listing.publication_status;
      if (from === 'ARCHIVED') {
        throw invalidState('Cette fiche est déjà archivée.');
      }
      if (from !== 'PUBLISHED' && from !== 'SUSPENDED' && from !== 'REJECTED') {
        throw invalidState(
          'Seule une fiche publiée, suspendue ou refusée peut être archivée. Celle-ci attend son professionnel ou une décision.',
        );
      }
      await trx
        .updateTable('establishment_revisions')
        .set({ status: 'CANCELLED', decided_at: sql<Date>`now()` })
        .where('establishment_id', '=', id)
        .where('status', '=', 'PENDING')
        .execute();
      files = await this.listings.archiveListing(trx, id);
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: actorId,
          action: 'ARCHIVE',
          from_status: from,
          to_status: 'ARCHIVED',
          reason,
        })
        .execute();
    });
    await this.media.deleteFiles(files);
    return this.get(id);
  }

  /**
   * PENDING → DRAFT (ADR-010, ADR-072: moderator or administrator). The
   * listing goes back to its professional with what to correct; corrected,
   * it is sent again. Lighter than a refusal: nothing is wrong for good.
   */
  async requestChanges(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<ModerationListing> {
    await this.move(actorId, id, {
      action: 'REQUEST_CHANGES',
      from: 'PENDING',
      to: 'DRAFT',
      reason,
      refusal:
        "Cette fiche n'est plus en attente de validation : une décision a déjà été prise.",
    });
    return this.get(id);
  }

  /**
   * A moderator hands a listing, or the change of a published one, to the
   * administrator, who alone decides (UC24, ADR-010, ADR-083), with a note
   * on what to look at. Only the log changes; the administrator is told by
   * e-mail and SMS (ADR-082). Once per submission: a new one starts afresh.
   */
  async escalate(
    actorId: string,
    id: string,
    note: string,
  ): Promise<ModerationListing> {
    const name = await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .selectFrom('establishments')
        .select(['name', 'publication_status', ESCALATION.as('escalation')])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      const revision =
        listing.publication_status === 'PUBLISHED' ||
        listing.publication_status === 'SUSPENDED'
          ? await trx
              .selectFrom('establishment_revisions')
              .select('id')
              .where('establishment_id', '=', id)
              .where('status', '=', 'PENDING')
              .executeTakeFirst()
          : undefined;
      if (listing.publication_status !== 'PENDING' && !revision) {
        throw invalidState(
          "Rien n'attend de décision sur cette fiche : il n'y a rien à transmettre.",
        );
      }
      if (listing.escalation) {
        throw invalidState(
          "Cette fiche a déjà été transmise à l'administrateur.",
        );
      }
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          revision_id: revision?.id ?? null,
          actor_id: actorId,
          action: 'ESCALATE',
          from_status: listing.publication_status,
          to_status: listing.publication_status,
          reason: note,
        })
        .execute();
      return listing.name;
    });
    const actor = await this.db
      .selectFrom('users')
      .select('full_name')
      .where('id', '=', actorId)
      .executeTakeFirstOrThrow();
    this.alerts.notify({
      kind: 'ESCALATED',
      listingId: id,
      listingName: name,
      by: actor.full_name,
      note,
    });
    return this.get(id);
  }

  /**
   * SUSPENDED → PUBLISHED: back in search, as it was before. Refused when its
   * category was switched off meanwhile (ADR-097): no public listing sits in
   * a hidden category.
   */
  async reinstate(actorId: string, id: string): Promise<ModerationListing> {
    await this.move(actorId, id, {
      action: 'REINSTATE',
      from: 'SUSPENDED',
      to: 'PUBLISHED',
      reason: null,
      refusal: "Cette fiche n'est pas suspendue : rien à remettre en ligne.",
      check: async (trx) => {
        if (await this.listings.categoryOffered(trx, id)) return;
        throw new ConflictException({
          code: 'CATEGORY_INACTIVE',
          message:
            "La catégorie de cette fiche n'est plus proposée. Corrigez d'abord sa catégorie, puis remettez la fiche en ligne.",
        });
      },
    });
    return this.get(id);
  }

  /**
   * The administrator corrects a published or suspended listing at once
   * (ADR-010, ADR-073), after a report for instance: no revision to approve,
   * its status unchanged, an EDIT line in the log with what was corrected,
   * which the professional reads. Refused while a change of the professional
   * waits: one would undo the other, so that one is decided first.
   */
  async editListing(
    actorId: string,
    id: string,
    details: ListingDetailsInput,
    reason: string,
  ): Promise<ModerationListing> {
    return this.correct(actorId, id, reason, (trx) =>
      this.listings.applyRevision(trx, id, { details }),
    );
  }

  /**
   * The same for the position of a fixed place (ADR-098): the team was on
   * the spot, or read it on a map.
   */
  async editPosition(
    actorId: string,
    id: string,
    position: PositionInput,
    reason: string,
  ): Promise<ModerationListing> {
    return this.correct(actorId, id, reason, (trx) =>
      this.listings.correctPosition(trx, id, position),
    );
  }

  private async correct(
    actorId: string,
    id: string,
    reason: string,
    apply: (trx: Transaction<Database>) => Promise<void>,
  ): Promise<ModerationListing> {
    await this.db.transaction().execute(async (trx) => {
      // The listing first, as the professional's changes do: no deadlock.
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      const live = listing.publication_status;
      if (live !== 'PUBLISHED' && live !== 'SUSPENDED') {
        throw invalidState(
          'Seule une fiche publiée ou suspendue se corrige ici : les autres sont entre les mains de leur professionnel.',
        );
      }
      const waiting = await trx
        .selectFrom('establishment_revisions')
        .select('id')
        .where('establishment_id', '=', id)
        .where('status', '=', 'PENDING')
        .executeTakeFirst();
      if (waiting) {
        throw new ConflictException({
          code: 'REVISION_PENDING',
          message:
            'Le professionnel attend une décision sur cette fiche : validez ou refusez sa demande avant de la corriger.',
        });
      }
      await apply(trx);
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: actorId,
          action: 'EDIT',
          from_status: live,
          to_status: live,
          reason,
        })
        .execute();
    });
    return this.get(id);
  }

  private async move(
    actorId: string,
    id: string,
    step: {
      action: 'SUSPEND' | 'REINSTATE' | 'REQUEST_CHANGES';
      from: PublicationStatus;
      to: PublicationStatus;
      reason: string | null;
      refusal: string;
      /** Refuses the step for another reason than the status. */
      check?: (trx: Transaction<Database>) => Promise<void>;
    },
  ): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      if (listing.publication_status !== step.from) {
        throw invalidState(step.refusal);
      }
      await step.check?.(trx);
      await trx
        .updateTable('establishments')
        .set({ publication_status: step.to })
        .where('id', '=', id)
        .execute();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          actor_id: actorId,
          action: step.action,
          from_status: step.from,
          to_status: step.to,
          reason: step.reason,
        })
        .execute();
    });
  }

  /**
   * The change proposed for a published listing becomes its public content
   * (ADR-008, ADR-010: administrator only, checked on the route). Its parts
   * are checked again: the catalogue may have changed since it was proposed.
   */
  async approveRevision(
    actorId: string,
    id: string,
  ): Promise<ModerationListing> {
    await this.decideRevision(actorId, id, null);
    return this.get(id);
  }

  /** The listing stays as it is; the professional reads the reason. */
  async rejectRevision(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<ModerationListing> {
    await this.decideRevision(actorId, id, reason);
    return this.get(id);
  }

  private async decideRevision(
    actorId: string,
    id: string,
    reason: string | null,
  ): Promise<void> {
    let files: string[] = [];
    await this.db.transaction().execute(async (trx) => {
      // The listing first, as the professional's changes do: no deadlock.
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!listing) {
        throw new NotFoundException({ message: 'Fiche introuvable.' });
      }
      const revision = await trx
        .selectFrom('establishment_revisions')
        .select(['id', 'proposed_changes'])
        .where('establishment_id', '=', id)
        .where('status', '=', 'PENDING')
        .forUpdate()
        .executeTakeFirst();
      // A suspended listing may be corrected this way; it stays suspended.
      const live = listing.publication_status;
      if (!revision || (live !== 'PUBLISHED' && live !== 'SUSPENDED')) {
        throw invalidState(
          "Aucune modification n'attend de décision sur cette fiche : elle a été retirée ou déjà décidée.",
        );
      }
      const changes = readStoredChanges(revision.proposed_changes);
      // An approved deletion archives the listing; a change is applied.
      const deleted = reason === null && changes.deletion === true;
      if (deleted) {
        files = await this.listings.archiveListing(trx, id);
      } else if (reason === null) {
        await this.listings.applyRevision(trx, id, changes);
      }
      await trx
        .updateTable('establishment_revisions')
        .set({
          status: reason === null ? 'APPROVED' : 'REJECTED',
          rejection_reason: reason,
          reviewed_by_id: actorId,
          decided_at: sql<Date>`now()`,
        })
        .where('id', '=', revision.id)
        .execute();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: id,
          revision_id: revision.id,
          actor_id: actorId,
          action: reason === null ? 'APPROVE' : 'REJECT',
          from_status: live,
          to_status: deleted ? 'ARCHIVED' : live,
          reason,
        })
        .execute();
    });
    await this.media.deleteFiles(files);
  }

  /**
   * A photo of a listing sent for validation, or already published, becomes
   * public or is refused (ADR-019, ADR-039: moderator or administrator).
   * Drafts are the professional's work in progress: not decided on.
   */
  async decidePhoto(
    actorId: string,
    mediaId: string,
    reason: string | null,
  ): Promise<ModerationPhoto> {
    return this.db.transaction().execute(async (trx) => {
      const found = await trx
        .selectFrom('media')
        .select('establishment_id')
        .where('id', '=', mediaId)
        .executeTakeFirst();
      if (!found)
        throw new NotFoundException({ message: 'Photo introuvable.' });
      // The listing first, as the professional's deletion does: same order,
      // no deadlock; and its status cannot change while we decide.
      const listing = await trx
        .selectFrom('establishments')
        .select('publication_status')
        .where('id', '=', found.establishment_id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      const photo = await trx
        .selectFrom('media')
        .select('status')
        .where('id', '=', mediaId)
        .forUpdate()
        .executeTakeFirst();
      if (!photo)
        throw new NotFoundException({ message: 'Photo introuvable.' });
      if (
        listing.publication_status !== 'PENDING' &&
        listing.publication_status !== 'PUBLISHED' &&
        listing.publication_status !== 'SUSPENDED'
      ) {
        throw invalidState(
          "Cette photo n'est pas envoyée pour validation : sa fiche est en cours de modification.",
        );
      }
      if (photo.status !== 'PENDING') {
        throw invalidState('Une décision a déjà été prise sur cette photo.');
      }

      const status: MediaStatus = reason === null ? 'APPROVED' : 'REJECTED';
      const row = await trx
        .updateTable('media')
        .set({ status, rejection_reason: reason })
        .where('id', '=', mediaId)
        .returning(['id', 'kind', 'status', 'is_cover', 'rejection_reason'])
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('moderation_log')
        .values({
          establishment_id: found.establishment_id,
          media_id: mediaId,
          actor_id: actorId,
          action: reason === null ? 'APPROVE_MEDIA' : 'REJECT_MEDIA',
          reason,
        })
        .execute();
      return {
        id: row.id,
        kind: row.kind,
        status: row.status,
        isCover: row.is_cover,
        rejectionReason: row.rejection_reason,
      };
    });
  }
}
