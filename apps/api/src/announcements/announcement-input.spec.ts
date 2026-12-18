import { InvalidInputError } from '../auth/account-input';
import { readAnnouncement } from './announcement-input';

function problems(body: unknown): Record<string, string> {
  try {
    readAnnouncement(body);
  } catch (error) {
    if (error instanceof InvalidInputError) return error.problems;
    throw error;
  }
  return {};
}

describe('readAnnouncement (ADR-108)', () => {
  it('keeps a title, a message with its paragraphs and an https link', () => {
    expect(
      readAnnouncement({
        title: '  Coupure   ce soir ',
        body: ' Maintenance de 22 h à 23 h.\n\nMerci  de votre patience. ',
        linkUrl: 'https://cornergoodtg.com/aide',
      }),
    ).toEqual({
      title: 'Coupure ce soir',
      body: 'Maintenance de 22 h à 23 h.\n\nMerci de votre patience.',
      linkUrl: 'https://cornergoodtg.com/aide',
    });
    expect(
      readAnnouncement({ title: 'T', body: 'B', linkUrl: ' ' }).linkUrl,
    ).toBeNull();
  });

  it('refuses an empty or too long title and message, and a link that is not https', () => {
    expect(problems({})).toEqual({
      title: 'Un titre de 1 à 80 caractères.',
      body: 'Un message de 1 à 500 caractères.',
    });
    expect(
      problems({
        title: 'x'.repeat(81),
        body: 'x'.repeat(501),
        linkUrl: 'http://exemple.tg',
      }),
    ).toEqual({
      title: 'Un titre de 1 à 80 caractères.',
      body: 'Un message de 1 à 500 caractères.',
      linkUrl: 'Un lien complet, qui commence par https://.',
    });
    expect(
      problems({ title: 'T', body: 'B', linkUrl: 'javascript:alert(1)' }),
    ).toHaveProperty('linkUrl');
  });
});
