import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { InvalidInputError } from './account-input';

/*
 * The secret phrase of a team member (ADR-100). It opens every security
 * message (sign-in code, attack alert, new sign-in), so that a message
 * without it, or one asking for a code, is known to be false. Chosen by the
 * member, never shown on the site, never written in the logs.
 */

export const MIN_PHRASE_LENGTH = 8;
export const MAX_PHRASE_LENGTH = 60;

export interface PhraseInput {
  phrase: string;
  password: string;
}

/** Spaces trimmed and joined, letters in one Unicode form. */
export function normalisePhrase(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Body { phrase, password }; 400 field by field. */
export function readPhraseInput(body: unknown): PhraseInput {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as { phrase?: unknown; password?: unknown })
      : {};
  const problems: Record<string, string> = {};
  const phrase =
    typeof raw.phrase === 'string' ? normalisePhrase(raw.phrase) : '';
  const length = Array.from(phrase).length;
  if (length < MIN_PHRASE_LENGTH || length > MAX_PHRASE_LENGTH) {
    problems.phrase = `Écrivez une phrase de ${MIN_PHRASE_LENGTH} à ${MAX_PHRASE_LENGTH} caractères.`;
  } else if (/[\p{Cc}\p{Cf}]/u.test(phrase)) {
    problems.phrase =
      'Utilisez seulement des lettres, des chiffres et des signes.';
  }
  const password = typeof raw.password === 'string' ? raw.password : '';
  if (password === '') {
    problems.password = 'Entrez votre mot de passe pour confirmer.';
  }
  if (Object.keys(problems).length > 0) throw new InvalidInputError(problems);
  return { phrase, password };
}

/** A phrase that holds the password would give it away in every message. */
export function phraseRevealsPassword(
  phrase: string,
  password: string,
): boolean {
  const compact = (text: string) => text.toLowerCase().replace(/\s+/g, '');
  const secret = compact(password);
  return secret.length >= 4 && compact(phrase).includes(secret);
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** AES-256-GCM, with a key derived from OTP_SECRET for this use only. */
export class PhraseSealer {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = Buffer.from(
      hkdfSync('sha256', secret, 'cornergood', 'security-phrase', 32),
    );
  }

  seal(phrase: string): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const body = Buffer.concat([cipher.update(phrase, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  /** Null when it was sealed with another secret or changed since. */
  open(sealed: Buffer): string | null {
    try {
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key,
        sealed.subarray(0, IV_BYTES),
      );
      decipher.setAuthTag(sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      return Buffer.concat([
        decipher.update(sealed.subarray(IV_BYTES + TAG_BYTES)),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      return null;
    }
  }
}
