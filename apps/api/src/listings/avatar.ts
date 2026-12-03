import { InvalidInputError } from '../auth/account-input';

/**
 * The CornerGood drawings a listing may take as its icon: the same keys as
 * ART in apps/web/src/components/category-art.tsx (a web test keeps the two
 * lists equal).
 */
export const ART_KEYS = [
  'shop',
  'restaurant',
  'craft',
  'repair',
  'briefcase',
  'moto',
  'school',
  'medicine',
  'bag',
  'schoolhouse',
  'hospital',
  'market',
  'library',
  'football',
  'drum',
  'people',
  'townhall',
  'worship',
  'house',
  'fruit',
  'scissors',
  'phone',
  'car',
  'bread',
] as const;

/** NULL (automatic), 'photo', 'image' or 'art:<key>' (migration 0011). */
export type ListingAvatar =
  null | 'photo' | 'image' | `art:${(typeof ART_KEYS)[number]}`;

/** The icon of a listing: body { avatar }. */
export function readListingAvatar(body: unknown): ListingAvatar {
  const avatar =
    typeof body === 'object' && body !== null
      ? (body as { avatar?: unknown }).avatar
      : undefined;
  if (avatar === null || avatar === 'photo' || avatar === 'image') {
    return avatar;
  }
  if (
    typeof avatar === 'string' &&
    avatar.startsWith('art:') &&
    (ART_KEYS as readonly string[]).includes(avatar.slice(4))
  ) {
    return avatar as ListingAvatar;
  }
  throw new InvalidInputError({ avatar: 'Icône inconnue.' });
}
