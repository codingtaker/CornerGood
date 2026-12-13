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

/** Alerts and notices ask nothing: they only inform (ADR-102). */
const NEVER_ASKED_ANY =
  'CornerGood ne vous demandera JAMAIS de code, de mot de passe ou de clé, ni par téléphone, ni par message.';

export interface SecurityMessage {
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
function securityMessage(
  phrase: string | null,
  subject: string,
  lines: string[],
): SecurityMessage {
  const first = phrase ?? NO_PHRASE;
  return {
    subject,
    text: [first, ...lines].join('\n'),
    html: [
      `<p><strong>${escapeHtml(first)}</strong></p>`,
      ...lines.map((line) => `<p>${escapeHtml(line)}</p>`),
    ].join('\n'),
    logText: [phrase ? '[phrase secrète]' : NO_PHRASE, ...lines].join('\n'),
  };
}

export function teamCodeMessage(
  phrase: string | null,
  code: string,
): SecurityMessage {
  return securityMessage(phrase, 'Votre code de connexion CornerGood', [
    `Votre code CornerGood : ${spaced(code)} (valable ${TEAM_STEP_MINUTES} minutes).`,
    NEVER_ASKED,
  ]);
}

/** Someone keeps failing to enter a team account (ADR-102). */
export function attackAlertMessage(
  phrase: string | null,
  failures: number,
): SecurityMessage {
  return securityMessage(
    phrase,
    'Alerte : quelqu’un essaie d’entrer dans votre compte CornerGood',
    [
      `Quelqu’un a essayé d’entrer dans votre compte CornerGood : ${failures} essais refusés en 24 heures.`,
      'Vous n’avez rien à faire : le site a refusé ces essais et ralentit l’adresse qui les fait. Votre compte n’est pas bloqué.',
      'Si vous pensez que votre mot de passe est connu, ouvrez vous-même le site CornerGood et changez-le dans « Mon compte ».',
      NEVER_ASKED_ANY,
    ],
  );
}

/** "13 décembre 2026 à 02:15", the time of Lomé. */
export function lomeTime(at: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Africa/Lome',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
}

/** Sent after each team sign-in (ADR-102). */
export function signInNoticeMessage(
  phrase: string | null,
  at: Date,
): SecurityMessage {
  return securityMessage(
    phrase,
    'Nouvelle connexion à votre compte CornerGood',
    [
      `Nouvelle connexion à votre compte CornerGood le ${lomeTime(at)} (heure de Lomé).`,
      'Si c’est vous, vous n’avez rien à faire.',
      'Si ce n’est pas vous, ouvrez vous-même le site CornerGood, changez votre mot de passe dans « Mon compte », puis votre phrase secrète.',
      NEVER_ASKED_ANY,
    ],
  );
}
