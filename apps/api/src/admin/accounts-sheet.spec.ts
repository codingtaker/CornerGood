import { crc32 } from 'node:zlib';
import { accountsSheet, formatPhone, welcomeMessage } from './accounts-sheet';
import { ActorSeed, ImportOutcome } from './actors-import';
import { columnName, workbook, zip } from './xlsx';

const actor = (key: string, accountPhone: string | null): ActorSeed => ({
  key,
  name: `Nom ${key}`,
  entityType: 'BUSINESS',
  category: 'commerce',
  subcategory: null,
  services: [],
  description: '',
  accountPhone,
  phone: accountPhone,
  lat: 6.17,
  lng: 1.23,
  photos: [],
});
const outcome = (
  key: string,
  status: ImportOutcome['status'],
  slug: string | null,
): ImportOutcome => ({
  key,
  name: `Nom ${key}`,
  status,
  slug,
  accountPhone: null,
  photos: 0,
  published: true,
  error: null,
});

describe('the accounts document (ADR-090)', () => {
  it('writes a Togolese number by pairs', () => {
    expect(formatPhone('+22892299362')).toBe('+228 92 29 93 62');
    expect(formatPhone('+33612345678')).toBe('+33612345678');
  });

  it('tells the actor where to sign in and how to choose a password', () => {
    const message = welcomeMessage({
      name: 'Coiffure Test',
      listingUrl: 'https://exemple.tg/fiches/coiffure-test-abc123',
      signInUrl: 'https://exemple.tg/connexion',
      phone: '+22892299362',
      password: 'Abcd-Efgh-Jkmn',
    });
    expect(message).toContain('Bonjour Coiffure Test,');
    expect(message).toContain('https://exemple.tg/fiches/coiffure-test-abc123');
    expect(message).toContain('- numéro : +228 92 29 93 62');
    expect(message).toContain('- mot de passe : Abcd-Efgh-Jkmn');
    expect(message).toContain('« Mot de passe oublié ? »');
    expect(message).toContain("conditions d'utilisation");
  });

  it('lists the accounts whose listing is on the site, and only them', () => {
    const sheet = accountsSheet(
      [
        actor('cree', '+22890000001'),
        actor('deja', '+22890000002'),
        actor('pris', '+22890000003'),
        actor('rate', '+22890000004'),
        actor('eglise', null),
      ],
      [
        outcome('cree', 'CREATED', 'nom-cree-a1'),
        outcome('deja', 'ALREADY_IMPORTED', 'nom-deja-b2'),
        outcome('pris', 'PHONE_TAKEN', null),
        outcome('rate', 'FAILED', null),
        outcome('eglise', 'CREATED', 'nom-eglise-c3'),
      ],
      {
        cree: 'Pass-Word-Cree',
        deja: 'Pass-Word-Deja',
        pris: 'Pass-Word-Pris',
        rate: 'Pass-Word-Rate',
      },
      'https://exemple.tg/',
    );
    expect(sheet.rows[0]).toEqual([
      'Entreprise',
      'Numéro de connexion',
      'Mot de passe',
      'Fiche',
      'Message à envoyer',
      'Envoyé le',
    ]);
    expect(sheet.rows.slice(1).map((r) => r.slice(0, 4))).toEqual([
      [
        'Nom cree',
        '+228 90 00 00 01',
        'Pass-Word-Cree',
        'https://exemple.tg/fiches/nom-cree-a1',
      ],
      [
        'Nom deja',
        '+228 90 00 00 02',
        'Pass-Word-Deja',
        'https://exemple.tg/fiches/nom-deja-b2',
      ],
    ]);
  });
});

describe('the xlsx writer', () => {
  it('names the columns as a spreadsheet does', () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(columnName)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
    ]);
  });

  it('writes a readable zip: headers, sizes and checksums agree', () => {
    const data = Buffer.from('bonjour');
    const archive = zip([{ name: 'a.txt', data }]);
    expect(archive.readUInt32LE(0)).toBe(0x04034b50);
    expect(archive.readUInt32LE(14)).toBe(crc32(data));
    expect(archive.readUInt32LE(18)).toBe(data.length);
    expect(archive.subarray(30, 35).toString()).toBe('a.txt');
    expect(archive.subarray(35, 42).toString()).toBe('bonjour');
    const end = archive.subarray(archive.length - 22);
    expect(end.readUInt32LE(0)).toBe(0x06054b50);
    expect(end.readUInt16LE(10)).toBe(1);
    // The central directory starts where the end record says.
    expect(archive.readUInt32LE(end.readUInt32LE(16))).toBe(0x02014b50);
  });

  it('puts every cell in the sheet, escaped', () => {
    const file = workbook({
      name: 'Comptes',
      rows: [
        ['Entreprise', 'Message'],
        ['SYL & JESS <STYLES>', 'ligne 1\nligne 2'],
      ],
      widths: [20, 40],
    }).toString('utf8');
    expect(file).toContain('xl/worksheets/sheet1.xml');
    expect(file).toContain('<c r="A2" t="inlineStr" s="2">');
    expect(file).toContain('SYL &amp; JESS &lt;STYLES&gt;');
    expect(file).toContain('ligne 1\nligne 2');
    expect(file).toContain('<sheet name="Comptes"');
  });
});
