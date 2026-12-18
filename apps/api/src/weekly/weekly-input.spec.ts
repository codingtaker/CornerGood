import { InvalidInputError } from '../auth/account-input';
import {
  mondayOf,
  readWeekStart,
  readWeeklyEdition,
  sundayOf,
} from './weekly-input';

describe('the weeks of « Cette semaine » (ADR-106)', () => {
  it('names a week by its Monday, and ends it on Sunday', () => {
    expect(mondayOf(new Date('2026-12-20T23:59:00Z'))).toBe('2026-12-14');
    expect(mondayOf(new Date('2026-12-21T00:00:00Z'))).toBe('2026-12-21');
    expect(sundayOf('2026-12-28')).toBe('2027-01-03');
  });

  it('takes a Monday only, written YYYY-MM-DD', () => {
    expect(readWeekStart('2026-12-14')).toBe('2026-12-14');
    expect(readWeekStart('2026-12-15')).toBeNull();
    expect(readWeekStart('2026-02-30')).toBeNull();
    expect(readWeekStart('14/12/2026')).toBeNull();
  });
});

const ID = '0b7e8a52-4c1d-4f3e-9a6b-2d5c8e1f0a3b';

describe('readWeeklyEdition', () => {
  const news = {
    title: ' Marché  de Noël ',
    body: 'Samedi à Bè.',
    sourceLabel: 'Mairie Golfe 1',
    sourceUrl: 'https://golfe1.tg/agenda',
  };

  it('keeps the text tidy, in order', () => {
    expect(
      readWeeklyEdition({
        intro: '  ',
        discoveries: [{ id: ID.toUpperCase(), note: ' Très bon ' }],
        news: [news],
      }),
    ).toEqual({
      intro: null,
      discoveries: [{ id: ID, note: 'Très bon' }],
      news: [
        { ...news, title: 'Marché de Noël', photoId: null, section: null },
      ],
    });
  });

  it('keeps the photo and the section of a news item (ADR-107)', () => {
    expect(
      readWeeklyEdition({
        news: [{ ...news, photoId: ID.toUpperCase(), section: ' Santé ' }],
      }).news[0],
    ).toMatchObject({ photoId: ID, section: 'Santé' });
  });

  it('refuses a photo that is not an id, and a long section (ADR-107)', () => {
    expect(() =>
      readWeeklyEdition({ news: [{ ...news, photoId: '../../etc/passwd' }] }),
    ).toThrow(InvalidInputError);
    expect(() =>
      readWeeklyEdition({ news: [{ ...news, section: 'x'.repeat(31) }] }),
    ).toThrow(InvalidInputError);
  });

  it('refuses a news item without its source, and a listing twice', () => {
    try {
      readWeeklyEdition({
        discoveries: [{ id: ID }, { id: ID }],
        news: [{ ...news, sourceUrl: 'javascript:alert(1)' }],
      });
      throw new Error('accepted');
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidInputError);
      expect((error as InvalidInputError).problems).toEqual({
        discoveries: 'Choisissez des fiches publiées, chacune une fois.',
        news: 'Chaque actualité nomme sa source et donne son adresse (https://…).',
      });
    }
  });

  it('takes five listings and five news items at most', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({
      id: `${ID.slice(0, -1)}${i}`,
    }));
    expect(() => readWeeklyEdition({ discoveries: six })).toThrow(
      InvalidInputError,
    );
    expect(() =>
      readWeeklyEdition({ news: Array.from({ length: 6 }, () => news) }),
    ).toThrow(InvalidInputError);
  });
});
