import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { OTP_TTL_MINUTES } from '../auth/otp.service';
import { tooManyAttemptsMessage } from '../auth/throttle';
import { readLinks } from '../listings/links';
import { englishBody, englishMessage, wantsEnglish } from './english-messages';

/** Every .ts file of the API, tests and scripts left out. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      // Reference data (database), scripts run by hand (admin, in English;
      // evaluation, a report in French for the dissertation) and this folder
      // are not answers.
      return ['database', 'admin', 'evaluation', 'i18n'].includes(name)
        ? []
        : sourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

/** French words stored as data or sent by SMS, not answered to a visitor. */
const NOT_ANSWERS = [
  'Compte supprimé',
  'Compte supprimé par son titulaire',
  'Supprimée par son professionnel',
  'pour débloquer votre connexion',
  'pour changer votre mot de passe',
  // The first half of the answer to a code request, checked whole below.
  'Si ce numéro a un compte, un code vient de lui être envoyé par SMS. ',
  // The e-mails to the team (ADR-082), written in French, not answers.
  'CornerGood · message automatique envoyé à l’équipe.',
  // The message that carries a team sign-in code (ADR-101), in French.
  'Vous n’avez pas encore de phrase secrète : choisissez-la après la connexion.',
  'CornerGood ne vous demandera JAMAIS ce code, votre mot de passe ou une clé, ni par téléphone, ni par message.',
  // The attack alert and the sign-in notice of the team (ADR-102), in French.
  'CornerGood ne vous demandera JAMAIS de code, de mot de passe ou de clé, ni par téléphone, ni par message.',
  'Vous n’avez rien à faire : le site a refusé ces essais et ralentit l’adresse qui les fait. Votre compte n’est pas bloqué.',
  'Si vous pensez que votre mot de passe est connu, ouvrez vous-même le site CornerGood et changez-le dans « Mon compte ».',
  'Si c’est vous, vous n’avez rien à faire.',
  'Si ce n’est pas vous, ouvrez vous-même le site CornerGood, changez votre mot de passe dans « Mon compte », puis votre phrase secrète.',
];

describe('englishMessage', () => {
  it('translates a fixed message', () => {
    expect(englishMessage('Numéro ou mot de passe incorrect.')).toBe(
      'Wrong number or password.',
    );
  });

  it('keeps the numbers of a message built with them', () => {
    expect(englishMessage(tooManyAttemptsMessage(60))).toBe(
      'Too many attempts. Try again in 1 minute.',
    );
    expect(englishMessage(tooManyAttemptsMessage(600))).toBe(
      'Too many attempts. Try again in 10 minutes.',
    );
    expect(
      englishMessage(
        `Si ce numéro a un compte, un code vient de lui être envoyé par SMS. Il est valable ${OTP_TTL_MINUTES} minutes.`,
      ),
    ).toBe(
      `If this number has an account, a code has just been sent to it by SMS. It is valid for ${OTP_TTL_MINUTES} minutes.`,
    );
    expect(englishMessage('Rayon de 100 à 20000 mètres.')).toBe(
      'Radius of 100 to 20000 metres.',
    );
  });

  it('translates the messages of the links, built from their examples', () => {
    const problems: Record<string, string> = {};
    readLinks({ website: 'x', facebook: 'x', tiktok: 'x' }, problems);
    for (const text of Object.values(problems)) {
      expect(englishMessage(text)).not.toBe(text);
    }
  });

  it('leaves an unknown message in French rather than inventing one', () => {
    expect(englishMessage('Un message encore inconnu.')).toBe(
      'Un message encore inconnu.',
    );
  });

  it('has an English version of every French sentence the API answers', () => {
    // A capital letter, at least one space: a sentence, accented or not.
    const sentence = /(['"`])([A-ZÀ-Ý](?:(?!\1).)* (?:(?!\1).)*)\1/g;
    const missing: string[] = [];
    for (const file of sourceFiles(join(__dirname, '..'))) {
      const code = readFileSync(file, 'utf8')
        // Comments say how the code works; they are not answers.
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      for (const [, , text] of code.matchAll(sentence)) {
        // An answer is a sentence; a word alone is a name (data).
        if (!/[.?!:]$/.test(text.trim())) continue;
        if (NOT_ANSWERS.includes(text) || text.includes('${')) continue;
        if (englishMessage(text) === text) missing.push(text);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('englishBody', () => {
  it('translates the message and the field errors, nothing else', () => {
    expect(
      englishBody({
        message: 'Vérifiez les champs indiqués.',
        fields: { phone: 'Numéro invalide. Exemple : 90 12 34 56.' },
        code: 'SUBMISSION_INCOMPLETE',
        name: 'Atelier Koffi',
      }),
    ).toEqual({
      message: 'Check the fields shown.',
      fields: { phone: 'Invalid number. Example: 90 12 34 56.' },
      code: 'SUBMISSION_INCOMPLETE',
      name: 'Atelier Koffi',
    });
  });

  it('passes lists and empty answers through', () => {
    expect(englishBody([{ message: 'Fiche introuvable.' }])).toEqual([
      { message: 'Fiche introuvable.' },
    ]);
    expect(englishBody(undefined)).toBeUndefined();
  });
});

describe('wantsEnglish', () => {
  it('reads the language cookie among the others', () => {
    expect(wantsEnglish('cg_session=abc; cornergood-lang=en')).toBe(true);
    expect(wantsEnglish('cornergood-lang=fr')).toBe(false);
    expect(wantsEnglish('other-cornergood-lang=en')).toBe(false);
    expect(wantsEnglish(undefined)).toBe(false);
  });
});
