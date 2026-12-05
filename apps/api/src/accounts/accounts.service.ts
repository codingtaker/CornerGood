import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Kysely, sql, type Transaction } from 'kysely';
import { KYSELY } from '../database/database.module';
import type {
  AccountStatusAction,
  Database,
  UserRole,
} from '../database/database.types';
import { escapeLike } from '../moderation/directory-input';
import { ACCOUNTS_PAGE_SIZE, type AccountsQuery } from './accounts-input';

/** The reason written on each listing suspended with its account. */
export const ACCOUNT_DEACTIVATED_NOTE =
  "Compte du professionnel désactivé par l'administrateur.";

export interface AccountSummary {
  id: string;
  fullName: string;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  /** Listings sent at least once for validation: drafts are not counted. */
  listings: number;
}

export interface AccountsPage {
  accounts: AccountSummary[];
  meta: { page: number; limit: number; total: number };
}

export interface AccountHistoryEntry {
  id: string;
  action: AccountStatusAction;
  reason: string | null;
  actor: { name: string; role: UserRole };
  at: Date;
}

export interface AccountDetail extends AccountSummary {
  termsAcceptedAt: Date | null;
  /** Its listings by status, drafts left out. */
  listingsByStatus: Record<string, number>;
  history: AccountHistoryEntry[];
}

/**
 * Professional accounts, for the administrator (ADR-078). Deactivating one
 * closes its sessions at once, suspends its published listings and keeps a
 * line in account_status_log; reactivating gives the access back, and the
 * listings stay suspended until the administrator reinstates them one by one.
 * Staff and deleted accounts are not managed here.
 */
@Injectable()
export class AccountsService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  async list(query: AccountsQuery): Promise<AccountsPage> {
    let base = this.db
      .selectFrom('users')
      .where('users.role', '=', 'PROFESSIONAL')
      .where('users.deleted_at', 'is', null);
    if (query.status) {
      base = base.where('users.is_active', '=', query.status === 'active');
    }
    if (query.name || query.digits) {
      const name = query.name;
      const digits = query.digits;
      base = base.where((eb) =>
        eb.or([
          ...(name
            ? [
                sql<boolean>`search_fold(users.full_name) LIKE ${`%${escapeLike(name)}%`} ESCAPE '\\'`,
              ]
            : []),
          ...(digits
            ? [eb('users.phone', 'like', `%${escapeLike(digits)}%`)]
            : []),
        ]),
      );
    }

    const [{ total }, rows] = await Promise.all([
      base
        .select((eb) => eb.fn.countAll<string>().as('total'))
        .executeTakeFirstOrThrow(),
      base
        .select([
          'users.id',
          'users.full_name',
          'users.phone',
          'users.is_active',
          'users.created_at',
          'users.last_login_at',
          listingCount,
        ])
        .orderBy('users.created_at', 'desc')
        .orderBy('users.id')
        .limit(ACCOUNTS_PAGE_SIZE)
        .offset((query.page - 1) * ACCOUNTS_PAGE_SIZE)
        .execute(),
    ]);
    return {
      accounts: rows.map(toSummary),
      meta: {
        page: query.page,
        limit: ACCOUNTS_PAGE_SIZE,
        total: Number(total),
      },
    };
  }

  async get(id: string): Promise<AccountDetail> {
    const row = await this.db
      .selectFrom('users')
      .select([
        'users.id',
        'users.full_name',
        'users.phone',
        'users.is_active',
        'users.created_at',
        'users.last_login_at',
        'users.terms_accepted_at',
        listingCount,
      ])
      .where('users.id', '=', id)
      .where('users.role', '=', 'PROFESSIONAL')
      .where('users.deleted_at', 'is', null)
      .executeTakeFirst();
    if (!row) throw notFound();
    const [statuses, history] = await Promise.all([
      this.db
        .selectFrom('establishments')
        .select((eb) => [
          'publication_status',
          eb.fn.countAll<string>().as('count'),
        ])
        .where('owner_id', '=', id)
        .where('publication_status', '!=', 'DRAFT')
        .groupBy('publication_status')
        .execute(),
      this.db
        .selectFrom('account_status_log')
        .innerJoin('users as actor', 'actor.id', 'account_status_log.actor_id')
        .select([
          'account_status_log.id',
          'account_status_log.action',
          'account_status_log.reason',
          'account_status_log.created_at',
          'actor.full_name as actor_name',
          'actor.role as actor_role',
        ])
        .where('account_status_log.user_id', '=', id)
        .orderBy('account_status_log.created_at', 'desc')
        .execute(),
    ]);
    return {
      ...toSummary(row),
      termsAcceptedAt: row.terms_accepted_at,
      listingsByStatus: Object.fromEntries(
        statuses.map((s) => [s.publication_status, Number(s.count)]),
      ),
      history: history.map((entry) => ({
        id: entry.id,
        action: entry.action,
        reason: entry.reason,
        actor: { name: entry.actor_name, role: entry.actor_role },
        at: entry.created_at,
      })),
    };
  }

  /**
   * Active → inactive. In one transaction: the account, its sessions, its
   * published listings (SUSPEND, one line each in moderation_log) and the
   * line of account_status_log. Returns how many listings were suspended.
   */
  async deactivate(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<number> {
    return this.db.transaction().execute(async (trx) => {
      const account = await lockProfessional(trx, id);
      if (!account.is_active) {
        throw new ConflictException({
          code: 'ALREADY_INACTIVE',
          message: 'Ce compte est déjà désactivé.',
        });
      }
      await trx
        .updateTable('users')
        .set({ is_active: false })
        .where('id', '=', id)
        .execute();
      await trx.deleteFrom('sessions').where('user_id', '=', id).execute();
      const suspended = await trx
        .updateTable('establishments')
        .set({ publication_status: 'SUSPENDED' })
        .where('owner_id', '=', id)
        .where('publication_status', '=', 'PUBLISHED')
        .returning('id')
        .execute();
      if (suspended.length > 0) {
        await trx
          .insertInto('moderation_log')
          .values(
            suspended.map((listing) => ({
              establishment_id: listing.id,
              actor_id: actorId,
              action: 'SUSPEND' as const,
              from_status: 'PUBLISHED' as const,
              to_status: 'SUSPENDED' as const,
              reason: ACCOUNT_DEACTIVATED_NOTE,
            })),
          )
          .execute();
      }
      await trx
        .insertInto('account_status_log')
        .values({
          user_id: id,
          actor_id: actorId,
          action: 'DEACTIVATE',
          reason,
        })
        .execute();
      return suspended.length;
    });
  }

  /** Inactive → active. Its listings stay as they are (suspended). */
  async reactivate(
    actorId: string,
    id: string,
    reason: string | null,
  ): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      const account = await lockProfessional(trx, id);
      if (account.is_active) {
        throw new ConflictException({
          code: 'ALREADY_ACTIVE',
          message: 'Ce compte est déjà actif.',
        });
      }
      await trx
        .updateTable('users')
        .set({ is_active: true })
        .where('id', '=', id)
        .execute();
      await trx
        .insertInto('account_status_log')
        .values({
          user_id: id,
          actor_id: actorId,
          action: 'REACTIVATE',
          reason,
        })
        .execute();
    });
  }
}

function notFound() {
  return new NotFoundException({ message: 'Compte introuvable.' });
}

/** The professional account, locked: two decisions at once see each other. */
async function lockProfessional(trx: Transaction<Database>, id: string) {
  const account = await trx
    .selectFrom('users')
    .select(['id', 'is_active'])
    .where('id', '=', id)
    .where('role', '=', 'PROFESSIONAL')
    .where('deleted_at', 'is', null)
    .forUpdate()
    .executeTakeFirst();
  if (!account) throw notFound();
  return account;
}

/** The account's listings sent at least once for validation. */
const listingCount = sql<string>`(
  SELECT count(*) FROM establishments
  WHERE establishments.owner_id = users.id
    AND establishments.publication_status <> 'DRAFT'
)`.as('listings');

function toSummary(row: {
  id: string;
  full_name: string;
  phone: string | null;
  is_active: boolean;
  created_at: Date;
  last_login_at: Date | null;
  listings: string | null;
}): AccountSummary {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    isActive: row.is_active,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    listings: Number(row.listings ?? 0),
  };
}
