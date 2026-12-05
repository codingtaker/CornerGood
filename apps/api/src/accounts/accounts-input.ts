import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { fold } from '../search/search-input';

/** One page of the list of accounts (ADR-078). */
export const ACCOUNTS_PAGE_SIZE = 20;
export const MAX_ACCOUNT_REASON_LENGTH = 500;
const MAX_QUERY_LENGTH = 100;

export interface AccountsQuery {
  status: 'active' | 'inactive' | null;
  /** The query folded (no accents, lowercase), matched against the name. */
  name: string | null;
  /** Its digits, matched against the phone number when there are 4 or more. */
  digits: string | null;
  page: number;
}

function one(value: unknown): string | undefined {
  if (Array.isArray(value)) return one(value[0]);
  return typeof value === 'string' ? value.trim() : undefined;
}

/** ?q=&status=active|inactive&page=, each optional; 400 when unreadable. */
export function readAccountsQuery(
  query: Record<string, unknown>,
): AccountsQuery {
  const fields: Record<string, string> = {};

  const status = one(query.status) || null;
  if (status && status !== 'active' && status !== 'inactive') {
    fields.status = 'Statut inconnu.';
  }

  const raw = one(query.q) ?? '';
  if (raw.length > MAX_QUERY_LENGTH) {
    fields.q = 'Recherche trop longue : 100 caractères au plus.';
  }
  const name = fold(raw).replace(/\s+/g, ' ').trim() || null;
  const onlyDigits = raw.replace(/\D/g, '');
  const digits = onlyDigits.length >= 4 ? onlyDigits : null;

  const rawPage = one(query.page);
  let page = 1;
  if (rawPage) {
    page = /^\d{1,5}$/.test(rawPage) ? Number(rawPage) : 0;
    if (page < 1) fields.page = 'Page invalide.';
  }

  if (Object.keys(fields).length > 0) {
    throw new BadRequestException({
      message: 'Vérifiez les champs indiqués.',
      fields,
    });
  }
  return {
    status: status as AccountsQuery['status'],
    name,
    digits,
    page,
  };
}

function rawReason(body: unknown): string {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { reason?: unknown }).reason
      : undefined;
  return typeof raw === 'string' ? raw.trim() : '';
}

function reasonTooLong() {
  return new UnprocessableEntityException({
    code: 'REASON_REQUIRED',
    message: `Expliquez la désactivation en 1 à ${MAX_ACCOUNT_REASON_LENGTH} caractères.`,
    fields: { reason: 'Motif requis.' },
  });
}

/** Why the account is deactivated: required, 1 to 500 characters. */
export function readDeactivationReason(body: unknown): string {
  const reason = rawReason(body);
  if (reason.length === 0 || reason.length > MAX_ACCOUNT_REASON_LENGTH) {
    throw reasonTooLong();
  }
  return reason;
}

/** Why it is reactivated: optional, 500 characters at most. */
export function readReactivationReason(body: unknown): string | null {
  const reason = rawReason(body);
  if (reason.length > MAX_ACCOUNT_REASON_LENGTH) {
    throw new UnprocessableEntityException({
      message: `Motif trop long : ${MAX_ACCOUNT_REASON_LENGTH} caractères au plus.`,
      fields: { reason: 'Motif trop long.' },
    });
  }
  return reason || null;
}
