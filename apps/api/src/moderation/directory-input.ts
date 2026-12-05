import { BadRequestException } from '@nestjs/common';
import type { PublicationStatus } from '../database/database.types';
import { fold } from '../search/search-input';

/** One page of the list of all listings (ADR-077). */
export const DIRECTORY_PAGE_SIZE = 20;
const MAX_NAME_LENGTH = 100;
const MAX_PAGE = 10_000;

/** Drafts are the professional's private work: never listed (ADR-077). */
export const DIRECTORY_STATUSES: readonly PublicationStatus[] = [
  'PENDING',
  'PUBLISHED',
  'SUSPENDED',
  'REJECTED',
  'ARCHIVED',
];

export interface DirectoryQuery {
  status: PublicationStatus | null;
  /** Part of the name, folded (no accents, lowercase); null for none. */
  name: string | null;
  /** A category slug: the category itself or any of its subcategories. */
  category: string | null;
  commune: string | null;
  /** The listings of one account (ADR-078), by its id. */
  owner: string | null;
  page: number;
}

const SLUG = /^[a-z0-9-]{1,80}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function one(value: unknown): string | undefined {
  if (Array.isArray(value)) return one(value[0]);
  return typeof value === 'string' ? value.trim() : undefined;
}

/** ?status=&q=&category=&commune=&page=, each optional; 400 when unreadable. */
export function readDirectoryQuery(
  query: Record<string, unknown>,
): DirectoryQuery {
  const fields: Record<string, string> = {};

  const status = one(query.status) || null;
  if (status && !DIRECTORY_STATUSES.includes(status as PublicationStatus)) {
    fields.status = 'Statut inconnu.';
  }

  const rawName = one(query.q) ?? '';
  if (rawName.length > MAX_NAME_LENGTH) {
    fields.q = 'Nom trop long : 100 caractères au plus.';
  }
  const name = fold(rawName).replace(/\s+/g, ' ').trim() || null;

  const category = one(query.category) || null;
  if (category && !SLUG.test(category)) fields.category = 'Catégorie inconnue.';
  const commune = one(query.commune) || null;
  if (commune && !SLUG.test(commune)) fields.commune = 'Commune inconnue.';
  const owner = one(query.owner) || null;
  if (owner && !UUID.test(owner)) fields.owner = 'Compte inconnu.';

  const rawPage = one(query.page);
  let page = 1;
  if (rawPage) {
    page = /^\d{1,5}$/.test(rawPage) ? Number(rawPage) : 0;
    if (page < 1 || page > MAX_PAGE) fields.page = 'Page invalide.';
  }

  if (Object.keys(fields).length > 0) {
    throw new BadRequestException({
      message: 'Vérifiez les champs indiqués.',
      fields,
    });
  }
  return {
    status: status as PublicationStatus | null,
    name,
    category,
    commune,
    owner,
    page,
  };
}

/** For LIKE: % and _ are letters here, not wildcards. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}
