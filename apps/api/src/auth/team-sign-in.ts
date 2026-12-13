/*
 * The pure parts of the team sign-in (ADR-101): what is read, what is shown
 * of the e-mail and the phone, and the message that carries the code. The
 * secret phrase opens the message (ADR-100), so that a message without it is
 * known to be false.
 */

import { MAX_PASSWORD_LENGTH, normalisePhone } from './account-input';

export const TEAM_STEP_MINUTES = 10;
export const TEAM_CHANNELS = ['EMAIL', 'SMS'] as const;
export type TeamChannel = (typeof TEAM_CHANNELS)[number];

export interface TeamSignInInput {
  email: string;
  phone: string;
  password: string;
}

/** Null when a field is missing or malformed: the same answer as wrong. */
export function readTeamSignIn(body: unknown): TeamSignInInput | null {
  const raw =
    typeof body === 'object' && body !== null
      ? (body as Record<string, unknown>)
      : {};
  const email =
    typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const phone = normalisePhone(raw.phone);
  const password = typeof raw.password === 'string' ? raw.password : '';
  if (
    !/^[^\s@]+@[^\s@]+$/.test(email) ||
    email.length > 254 ||
    !phone ||
    password === '' ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    return null;
  }
  return { email, phone, password };
}

export function readChannel(body: unknown): TeamChannel | null {
  const value =
    typeof body === 'object' && body !== null
      ? (body as { channel?: unknown }).channel
      : undefined;
  return (TEAM_CHANNELS as readonly unknown[]).includes(value)
    ? (value as TeamChannel)
    : null;
}

/** "kodjo@gmail.com" → "k•••@gmail.com". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  return `${email[0]}•••${email.slice(at)}`;
}

/** "+22890123456" → "+228 90 •• •• 56". */
export function maskPhone(phone: string): string {
  const local = phone.startsWith('+228') ? phone.slice(4) : phone;
  if (local.length !== 8) return '•• •• •• ••';
  return `+228 ${local.slice(0, 2)} •• •• ${local.slice(6)}`;
}

/** "482913" → "482 913", easier to read and to type. */
function spaced(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

const NO_PHRASE =
  'Vous n’avez pas encore de phrase secrète : choisissez-la après la connexion.';
const NEVER_ASKED =
  'CornerGood ne vous demandera JAMAIS ce code, votre mot de passe ou une clé, ni par téléphone, ni par message.';

export interface TeamCodeMessage {
  subject: string;
  text: string;
  html: string;
  /** What a log may show: the phrase hidden. */
  logText: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The format of every security message (ADR-100): the phrase first. */
export function teamCodeMessage(
  phrase: string | null,
  code: string,
): TeamCodeMessage {
  const first = phrase ?? NO_PHRASE;
  const codeLine = `Votre code CornerGood : ${spaced(code)} (valable ${TEAM_STEP_MINUTES} minutes).`;
  const text = [first, codeLine, NEVER_ASKED].join('\n');
  return {
    subject: 'Votre code de connexion CornerGood',
    text,
    html: [
      `<p><strong>${escapeHtml(first)}</strong></p>`,
      `<p>${escapeHtml(codeLine)}</p>`,
      `<p>${escapeHtml(NEVER_ASKED)}</p>`,
    ].join('\n'),
    logText: [
      phrase ? '[phrase secrète]' : NO_PHRASE,
      codeLine,
      NEVER_ASKED,
    ].join('\n'),
  };
}
