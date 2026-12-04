import { readLinks } from './links';

function read(raw: unknown) {
  const problems: Record<string, string> = {};
  return { links: readLinks(raw, problems), problems };
}

describe('listing links', () => {
  it('are optional: nothing, or only empty fields, gives none', () => {
    expect(read(undefined)).toEqual({ links: null, problems: {} });
    expect(read(null)).toEqual({ links: null, problems: {} });
    expect(read({ website: '', tiktok: '   ' })).toEqual({
      links: null,
      problems: {},
    });
  });

  it('turns an account name into the address of its page', () => {
    expect(
      read({
        facebook: 'salon.ama.lome',
        instagram: '@salon_ama',
        tiktok: '@salon.ama',
      }).links,
    ).toEqual({
      facebook: 'https://www.facebook.com/salon.ama.lome',
      instagram: 'https://www.instagram.com/salon_ama',
      tiktok: 'https://www.tiktok.com/@salon.ama',
    });
  });

  it('keeps a pasted address, rewritten on the network site', () => {
    expect(
      read({
        facebook: 'm.facebook.com/profile.php?id=1000123',
        instagram: 'https://instagram.com/salon_ama/?hl=fr',
        tiktok: 'https://www.tiktok.com/@salon.ama?lang=fr',
      }).links,
    ).toEqual({
      facebook: 'https://www.facebook.com/profile.php?id=1000123',
      instagram: 'https://www.instagram.com/salon_ama?hl=fr',
      tiktok: 'https://www.tiktok.com/@salon.ama',
    });
  });

  it('adds https to a website written without it, and keeps http', () => {
    expect(read({ website: 'www.salon-ama.tg' }).links).toEqual({
      website: 'https://www.salon-ama.tg/',
    });
    expect(read({ website: 'http://salon-ama.tg/tarifs#haut' }).links).toEqual({
      website: 'http://salon-ama.tg/tarifs',
    });
  });

  it('refuses what would not lead to the page it claims', () => {
    const { links, problems } = read({
      website: 'javascript:alert(1)',
      facebook: 'https://evil.example/facebook.com/page',
      instagram: 'facebook.com/salon',
      tiktok: 'tiktok.com',
    });
    expect(links).toBeNull();
    expect(Object.keys(problems).sort()).toEqual([
      'links.facebook',
      'links.instagram',
      'links.tiktok',
      'links.website',
    ]);
    expect(problems['links.tiktok']).toMatch(/Exemple : @votrecompte/);
  });

  it('refuses addresses with a password, a port, an IP or spaces', () => {
    for (const website of [
      'https://moi:secret@site.tg',
      'https://site.tg:8080',
      'http://192.168.1.10',
      'http://localhost',
      'site .tg',
      `https://site.tg/${'a'.repeat(300)}`,
    ]) {
      expect(read({ website }).problems['links.website']).toBeDefined();
    }
  });

  it('refuses links that are not an object of texts', () => {
    expect(read('https://site.tg').problems).toEqual({
      links: 'Liens invalides.',
    });
    expect(read({ website: 42 }).problems['links.website']).toBeDefined();
  });

  it('ignores networks it does not know', () => {
    expect(read({ website: 'site.tg', youtube: 'x' }).links).toEqual({
      website: 'https://site.tg/',
    });
  });
});
