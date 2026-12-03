import { InvalidInputError } from '../auth/account-input';
import { readListingAvatar } from './avatar';

describe('the icon of a listing', () => {
  it.each([null, 'photo', 'image', 'art:fruit', 'art:shop'])(
    'accepts %p',
    (avatar) => {
      expect(readListingAvatar({ avatar })).toBe(avatar);
    },
  );

  it.each([undefined, '', 'art:', 'art:unicorn', 'ART:shop', 'https://x', 3])(
    'refuses %p',
    (avatar) => {
      expect(() => readListingAvatar({ avatar })).toThrow(InvalidInputError);
    },
  );

  it('refuses a body without an object', () => {
    expect(() => readListingAvatar('photo')).toThrow(InvalidInputError);
  });
});
