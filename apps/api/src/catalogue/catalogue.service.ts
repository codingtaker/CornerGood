import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Kysely, sql, Transaction } from 'kysely';
import { KYSELY } from '../database/database.module';
import type { Database, EntityType } from '../database/database.types';
import {
  slugOf,
  type CatalogueChange,
  type NewCategoryInput,
} from './catalogue-input';

/*
 * The catalogue of categories, subcategories and services (UC12, ADR-083),
 * managed by the administrator from the back-office instead of a script.
 * Nothing is ever deleted: listings and the log point to it. What listings
 * still use cannot be deactivated, so no public listing sits in a hidden
 * category. The seed keeps adding only what is missing (seeder.ts).
 */

/**
 * Listings that count as using an entry: public, waiting to be, or suspended,
 * which one click puts back online (ADR-097).
 */
const IN_USE = ['PUBLISHED', 'PENDING', 'SUSPENDED'] as const;

export interface CatalogueServiceEntry {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  /** Published, suspended or pending listings offering it. */
  listings: number;
}

export interface CatalogueCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  applicableTo: EntityType | null;
  isActive: boolean;
  /** The same, in it (a parent: its subcategories too). */
  listings: number;
  /** First level only: its subcategories and services, in order. */
  children: CatalogueCategory[];
  services: CatalogueServiceEntry[];
}

@Injectable()
export class CatalogueService {
  constructor(@Inject(KYSELY) private readonly db: Kysely<Database>) {}

  /** The whole catalogue, inactive entries included, in display order. */
  async list(): Promise<CatalogueCategory[]> {
    const categories = await this.db
      .selectFrom('categories')
      .select((eb) => [
        'categories.id',
        'categories.parent_id',
        'categories.name',
        'categories.slug',
        'categories.applicable_to',
        'categories.is_active',
        eb
          .selectFrom('establishments')
          .leftJoin('categories as own', 'own.id', 'establishments.category_id')
          .select((inner) => inner.fn.countAll<string>().as('count'))
          .where('establishments.publication_status', 'in', IN_USE)
          .where((inner) =>
            inner.or([
              inner(
                'establishments.category_id',
                '=',
                inner.ref('categories.id'),
              ),
              inner('own.parent_id', '=', inner.ref('categories.id')),
            ]),
          )
          .as('listings'),
      ])
      .orderBy('categories.display_order')
      .orderBy('categories.name')
      .execute();
    const services = await this.db
      .selectFrom('services')
      .select((eb) => [
        'services.id',
        'services.category_id',
        'services.name',
        'services.slug',
        'services.is_active',
        eb
          .selectFrom('establishment_services')
          .innerJoin(
            'establishments',
            'establishments.id',
            'establishment_services.establishment_id',
          )
          .select((inner) => inner.fn.countAll<string>().as('count'))
          .whereRef('establishment_services.service_id', '=', 'services.id')
          .where('establishments.publication_status', 'in', IN_USE)
          .as('listings'),
      ])
      .orderBy('services.name')
      .execute();

    const byId = new Map<string, CatalogueCategory>();
    for (const row of categories) {
      byId.set(row.id, {
        id: row.id,
        parentId: row.parent_id,
        name: row.name,
        slug: row.slug,
        applicableTo: row.applicable_to,
        isActive: row.is_active,
        listings: Number(row.listings),
        children: [],
        services: [],
      });
    }
    for (const row of services) {
      byId.get(row.category_id)?.services.push({
        id: row.id,
        name: row.name,
        slug: row.slug,
        isActive: row.is_active,
        listings: Number(row.listings),
      });
    }
    const tree: CatalogueCategory[] = [];
    for (const category of byId.values()) {
      if (category.parentId === null) tree.push(category);
      else byId.get(category.parentId)?.children.push(category);
    }
    return tree;
  }

  async createCategory(input: NewCategoryInput): Promise<CatalogueCategory[]> {
    await this.db.transaction().execute(async (trx) => {
      let applicableTo = input.applicableTo;
      if (input.parentId !== null) {
        const parent = await trx
          .selectFrom('categories')
          .select(['parent_id', 'applicable_to'])
          .where('id', '=', input.parentId)
          .forUpdate()
          .executeTakeFirst();
        if (!parent) {
          throw new NotFoundException({
            message: 'Catégorie parente introuvable.',
          });
        }
        if (parent.parent_id !== null) {
          // Two levels only (ADR-065): services hang on the first.
          throw new UnprocessableEntityException({
            message:
              "Une sous-catégorie ne peut pas en contenir d'autres : choisissez une catégorie du premier niveau.",
            fields: { parentId: 'Catégorie du premier niveau requise.' },
          });
        }
        applicableTo = parent.applicable_to;
      }
      await this.refuseTwin(trx, 'categories', input.name, input.parentId);
      const last = await trx
        .selectFrom('categories')
        .select((eb) => eb.fn.max('display_order').as('max'))
        .where((eb) =>
          input.parentId === null
            ? eb('parent_id', 'is', null)
            : eb('parent_id', '=', input.parentId),
        )
        .executeTakeFirst();
      await trx
        .insertInto('categories')
        .values({
          parent_id: input.parentId,
          name: input.name,
          slug: await this.freeSlug(trx, 'categories', input.name),
          applicable_to: applicableTo,
          display_order: Number(last?.max ?? -1) + 1,
        })
        .execute();
    });
    return this.list();
  }

  async changeCategory(
    id: string,
    change: CatalogueChange,
  ): Promise<CatalogueCategory[]> {
    await this.db.transaction().execute(async (trx) => {
      const category = await trx
        .selectFrom('categories')
        .select(['id', 'parent_id', 'name'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!category) {
        throw new NotFoundException({ message: 'Catégorie introuvable.' });
      }
      if (change.name !== undefined && change.name !== category.name) {
        await this.refuseTwin(
          trx,
          'categories',
          change.name,
          category.parent_id,
          id,
        );
      }
      if (change.isActive === false) {
        const used = await trx
          .selectFrom('establishments')
          .leftJoin('categories as own', 'own.id', 'establishments.category_id')
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('establishments.publication_status', 'in', IN_USE)
          .where((eb) =>
            eb.or([
              eb('establishments.category_id', '=', id),
              eb('own.parent_id', '=', id),
            ]),
          )
          .executeTakeFirstOrThrow();
        this.refuseInUse(Number(used.count), 'cette catégorie');
      }
      await trx
        .updateTable('categories')
        .set({
          ...(change.name !== undefined ? { name: change.name } : {}),
          ...(change.isActive !== undefined
            ? { is_active: change.isActive }
            : {}),
        })
        .where('id', '=', id)
        .execute();
    });
    return this.list();
  }

  /** Swaps a category with its neighbour among its siblings. */
  async moveCategory(
    id: string,
    direction: 'up' | 'down',
  ): Promise<CatalogueCategory[]> {
    await this.db.transaction().execute(async (trx) => {
      const category = await trx
        .selectFrom('categories')
        .select('parent_id')
        .where('id', '=', id)
        .executeTakeFirst();
      if (!category) {
        throw new NotFoundException({ message: 'Catégorie introuvable.' });
      }
      const siblings = await trx
        .selectFrom('categories')
        .select('id')
        .where((eb) =>
          category.parent_id === null
            ? eb('parent_id', 'is', null)
            : eb('parent_id', '=', category.parent_id),
        )
        .orderBy('display_order')
        .orderBy('name')
        .forUpdate()
        .execute();
      const order = siblings.map((row) => row.id);
      const at = order.indexOf(id);
      const to = direction === 'up' ? at - 1 : at + 1;
      if (to < 0 || to >= order.length) return; // Already at the end.
      [order[at], order[to]] = [order[to], order[at]];
      // Renumbered from 0: older rows may share an order.
      for (const [index, siblingId] of order.entries()) {
        await trx
          .updateTable('categories')
          .set({ display_order: index })
          .where('id', '=', siblingId)
          .execute();
      }
    });
    return this.list();
  }

  async createService(
    categoryId: string,
    name: string,
  ): Promise<CatalogueCategory[]> {
    await this.db.transaction().execute(async (trx) => {
      const category = await trx
        .selectFrom('categories')
        .select('parent_id')
        .where('id', '=', categoryId)
        .forUpdate()
        .executeTakeFirst();
      if (!category) {
        throw new NotFoundException({ message: 'Catégorie introuvable.' });
      }
      if (category.parent_id !== null) {
        // A subcategory offers the services of its parent (ADR-065).
        throw new UnprocessableEntityException({
          message:
            'Les services appartiennent aux catégories du premier niveau ; une sous-catégorie propose ceux de sa catégorie.',
          fields: { categoryId: 'Catégorie du premier niveau requise.' },
        });
      }
      await this.refuseTwin(trx, 'services', name, categoryId);
      await trx
        .insertInto('services')
        .values({
          category_id: categoryId,
          name,
          slug: await this.freeSlug(trx, 'services', name),
        })
        .execute();
    });
    return this.list();
  }

  async changeService(
    id: string,
    change: CatalogueChange,
  ): Promise<CatalogueCategory[]> {
    await this.db.transaction().execute(async (trx) => {
      const service = await trx
        .selectFrom('services')
        .select(['category_id', 'name'])
        .where('id', '=', id)
        .forUpdate()
        .executeTakeFirst();
      if (!service) {
        throw new NotFoundException({ message: 'Service introuvable.' });
      }
      if (change.name !== undefined && change.name !== service.name) {
        await this.refuseTwin(
          trx,
          'services',
          change.name,
          service.category_id,
          id,
        );
      }
      if (change.isActive === false) {
        const used = await trx
          .selectFrom('establishment_services')
          .innerJoin(
            'establishments',
            'establishments.id',
            'establishment_services.establishment_id',
          )
          .select((eb) => eb.fn.countAll<string>().as('count'))
          .where('establishment_services.service_id', '=', id)
          .where('establishments.publication_status', 'in', IN_USE)
          .executeTakeFirstOrThrow();
        this.refuseInUse(Number(used.count), 'ce service');
      }
      await trx
        .updateTable('services')
        .set({
          ...(change.name !== undefined ? { name: change.name } : {}),
          ...(change.isActive !== undefined
            ? { is_active: change.isActive }
            : {}),
        })
        .where('id', '=', id)
        .execute();
    });
    return this.list();
  }

  private refuseInUse(count: number, what: string): void {
    if (count === 0) return;
    throw new ConflictException({
      code: 'IN_USE',
      message: `Fiches publiées, suspendues ou en attente qui utilisent encore ${what} : ${count}. Changez d'abord leur catégorie ou leurs services.`,
      count,
    });
  }

  /** Two entries of the same name side by side would confuse everyone. */
  private async refuseTwin(
    trx: Transaction<Database>,
    table: 'categories' | 'services',
    name: string,
    parentId: string | null,
    exceptId?: string,
  ): Promise<void> {
    const column = table === 'categories' ? 'parent_id' : 'category_id';
    const twin = await sql<{ id: string }>`
      SELECT id FROM ${sql.table(table)}
      WHERE search_fold(name) = search_fold(${name})
        AND ${
          parentId === null
            ? sql`${sql.ref(column)} IS NULL`
            : sql`${sql.ref(column)} = ${parentId}`
        }
        ${exceptId ? sql`AND id <> ${exceptId}` : sql``}
      LIMIT 1
    `.execute(trx);
    if (twin.rows.length > 0) {
      throw new ConflictException({
        code: 'NAME_TAKEN',
        message: 'Ce nom existe déjà à cet endroit du catalogue.',
        fields: { name: 'Nom déjà utilisé.' },
      });
    }
  }

  /** The slug of the name, with -2, -3… when it is taken. */
  private async freeSlug(
    trx: Transaction<Database>,
    table: 'categories' | 'services',
    name: string,
  ): Promise<string> {
    const base = slugOf(name);
    const taken = new Set(
      (
        await sql<{ slug: string }>`
          SELECT slug FROM ${sql.table(table)}
          WHERE slug = ${base} OR slug LIKE ${`${base}-%`}
        `.execute(trx)
      ).rows.map((row) => row.slug),
    );
    if (!taken.has(base)) return base;
    for (let n = 2; ; n += 1) {
      if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
    }
  }
}
