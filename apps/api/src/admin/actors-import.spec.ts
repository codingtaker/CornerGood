import {
  ActorSeed,
  ActorsFileError,
  completeCredentials,
  generatePassword,
  readActorsFile,
} from './actors-import';

const actor = (overrides: Partial<ActorSeed> = {}): ActorSeed => ({
  key: 'boutique',
  name: 'Boutique',
  entityType: 'BUSINESS',
  category: 'commerce',
  subcategory: null,
  services: [],
  description: 'Une boutique.',
  accountPhone: '+22890000001',
  phone: '+22890000001',
  lat: 6.17,
  lng: 1.23,
  photos: [],
  ...overrides,
});

describe('generatePassword (ADR-090)', () => {
  it('gives 12 characters in groups of 4, none read alike', () => {
    for (let i = 0; i < 200; i += 1) {
      const password = generatePassword();
      expect(password).toMatch(
        /^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/,
      );
      expect(password).not.toMatch(/[01OIl]/);
    }
  });

  it('draws each character from the random source', () => {
    expect(generatePassword(() => 0)).toBe('AAAA-AAAA-AAAA');
  });
});

describe('readActorsFile', () => {
  it('returns the actors of a correct file', () => {
    expect(readActorsFile({ actors: [actor()] })).toHaveLength(1);
  });

  it('lists every problem at once', () => {
    let message = '';
    try {
      readActorsFile({
        actors: [
          actor(),
          actor({ accountPhone: '90000002' }),
          actor({ key: 'autre', accountPhone: '+22890000001' }),
          actor({
            key: 'eglise',
            entityType: 'COMMUNITY',
            accountPhone: '+22890000003',
          }),
          actor({ key: 'Mauvaise Clé', accountPhone: null }),
          actor({
            key: 'trop',
            accountPhone: null,
            photos: ['1', '2', '3', '4', '5', '6', '7'],
          }),
        ],
      });
    } catch (error) {
      expect(error).toBeInstanceOf(ActorsFileError);
      message = (error as Error).message;
    }
    expect(message).toMatch(/actor 2 \(boutique\): key used twice/);
    expect(message).toMatch(
      /actor 2 \(boutique\): accountPhone must be written/,
    );
    expect(message).toMatch(/actor 3 \(autre\): accountPhone used twice/);
    expect(message).toMatch(
      /actor 4 \(eglise\): a community place has no account/,
    );
    expect(message).toMatch(/actor 5 .*: key must be/);
    expect(message).toMatch(/actor 6 \(trop\): at most 6 photos/);
  });

  it('refuses a file without actors', () => {
    expect(() => readActorsFile({})).toThrow(ActorsFileError);
  });
});

describe('completeCredentials', () => {
  it('keeps the passwords already chosen and adds the missing ones', () => {
    const credentials = completeCredentials(
      [
        actor({ key: 'a', accountPhone: '+22890000001' }),
        actor({ key: 'b', accountPhone: '+22890000002' }),
        actor({ key: 'sans-compte', accountPhone: null }),
      ],
      { a: 'Deja-Choi-siAA', ancien: 'Plus-Dans-Fich' },
      () => 'Neuf-Neuf-Neuf',
    );
    expect(credentials).toEqual({ a: 'Deja-Choi-siAA', b: 'Neuf-Neuf-Neuf' });
  });
});
