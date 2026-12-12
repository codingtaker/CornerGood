import { InvalidInputError } from './account-input';
import {
  normalisePhrase,
  PhraseSealer,
  phraseRevealsPassword,
  readPhraseInput,
} from './security-phrase';

const SECRET = 'un secret de test assez long pour les codes 123';

describe('the secret phrase (ADR-100)', () => {
  it('is read with its spaces tidied', () => {
    expect(
      readPhraseInput({
        phrase: '  Hello,   administrateur\tfainéant ',
        password: 'x',
      }),
    ).toEqual({ phrase: 'Hello, administrateur fainéant', password: 'x' });
    expect(normalisePhrase('e\u0301te\u0301')).toBe('été');
  });

  it('refuses what is too short, too long, invisible, or without the password', () => {
    const problems = (body: unknown) => {
      try {
        readPhraseInput(body);
        return {};
      } catch (error) {
        return (error as InvalidInputError).problems;
      }
    };
    expect(problems({ phrase: 'Bonjour', password: 'x' })).toHaveProperty(
      'phrase',
    );
    expect(problems({ phrase: 'a'.repeat(61), password: 'x' })).toHaveProperty(
      'phrase',
    );
    expect(
      problems({ phrase: 'Bonjour\u200b chef', password: 'x' }),
    ).toHaveProperty('phrase');
    expect(problems({ phrase: 'Bonjour chef' })).toHaveProperty('password');
    expect(problems(null)).toHaveProperty('phrase');
    // Exactly 8 and 60 characters, accents counted once.
    expect(problems({ phrase: 'éééééééé', password: 'x' })).toEqual({});
    expect(problems({ phrase: 'é'.repeat(60), password: 'x' })).toEqual({});
  });

  it('may not hold the password', () => {
    expect(phraseRevealsPassword('Bonjour Kodjo2026 !', 'kodjo 2026')).toBe(
      true,
    );
    expect(
      phraseRevealsPassword('Hello, administrateur fainéant', 'mot de passe'),
    ).toBe(false);
  });

  it('is sealed, and opened only with the same secret', () => {
    const sealer = new PhraseSealer(SECRET);
    const sealed = sealer.seal('Hello, administrateur fainéant');
    expect(sealed.toString('utf8')).not.toContain('administrateur');
    // A new seal each time: two equal phrases cannot be recognised.
    expect(sealer.seal('Hello, administrateur fainéant').equals(sealed)).toBe(
      false,
    );
    expect(sealer.open(sealed)).toBe('Hello, administrateur fainéant');
    expect(new PhraseSealer(`${SECRET}!`).open(sealed)).toBeNull();
    const changed = Buffer.from(sealed);
    changed[changed.length - 1] ^= 1;
    expect(sealer.open(changed)).toBeNull();
  });
});
