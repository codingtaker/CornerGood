import { UnprocessableEntityException } from '@nestjs/common';
import type { EntityType } from '../database/database.types';

/*
 * What the administrator types on the catalogue screen (UC12, ADR-083),
 * checked before anything is written.
 */

export const MAX_CATALOGUE_NAME = 60;
const ENTITY_TYPES: readonly EntityType[] = ['BUSINESS', 'COMMUNITY'];

function field(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

function invalid(fields: Record<string, string>): UnprocessableEntityException {
  return new UnprocessableEntityException({
    message: 'Vérifiez les champs indiqués.',
    fields,
  });
}

/** A name: 2 to 60 characters, spaces folded. */
export function readCatalogueName(body: unknown): string {
  const raw = field(body, 'name');
  const name = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (name.length < 2 || name.length > MAX_CATALOGUE_NAME) {
    throw invalid({
      name: `Indiquez un nom de 2 à ${MAX_CATALOGUE_NAME} caractères.`,
    });
  }
  return name;
}

export interface NewCategoryInput {
  name: string;
  /** Null for a first-level category. */
  parentId: string | null;
  /** For a first-level category; a subcategory takes its parent's. */
  applicableTo: EntityType | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readNewCategory(body: unknown): NewCategoryInput {
  const name = readCatalogueName(body);
  const rawParent = field(body, 'parentId');
  const parentId =
    typeof rawParent === 'string' && rawParent !== '' ? rawParent : null;
  if (parentId !== null && !UUID.test(parentId)) {
    throw invalid({ parentId: 'Catégorie parente introuvable.' });
  }
  if (parentId !== null) return { name, parentId, applicableTo: null };
  const kind = field(body, 'applicableTo');
  if (!ENTITY_TYPES.includes(kind as EntityType)) {
    throw invalid({
      applicableTo:
        'Choisissez : activités économiques ou structures communautaires.',
    });
  }
  return { name, parentId: null, applicableTo: kind as EntityType };
}

export interface CatalogueChange {
  name?: string;
  isActive?: boolean;
}

/** A rename, a (de)activation, or both. */
export function readCatalogueChange(body: unknown): CatalogueChange {
  const change: CatalogueChange = {};
  if (field(body, 'name') !== undefined) change.name = readCatalogueName(body);
  const active = field(body, 'isActive');
  if (active !== undefined) {
    if (typeof active !== 'boolean') {
      throw invalid({ isActive: 'Valeur invalide.' });
    }
    change.isActive = active;
  }
  if (change.name === undefined && change.isActive === undefined) {
    throw invalid({ name: 'Rien à modifier.' });
  }
  return change;
}

export function readDirection(body: unknown): 'up' | 'down' {
  const direction = field(body, 'direction');
  if (direction !== 'up' && direction !== 'down') {
    throw invalid({ direction: 'Choisissez : monter ou descendre.' });
  }
  return direction;
}

/**
 * The address word of a name: lower case, no accents, hyphens. Fixed at
 * creation: filters and links use it, a rename keeps it.
 */
export function slugOf(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return slug || 'element';
}
