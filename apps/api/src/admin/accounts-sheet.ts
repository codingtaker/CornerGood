import { ActorSeed, ImportOutcome } from './actors-import';
import { Sheet } from './xlsx';

/*
 * The accounts document of the survey import (ADR-090), for the
 * administrator alone: one row per account, with a message ready to send
 * to the actor. It holds passwords: kept off the repository and off any
 * shared drive, deleted once the messages are sent.
 */

/** "+22892299362" → "+228 92 29 93 62". */
export function formatPhone(phone: string): string {
  const local = phone.replace(/^\+228/, '');
  if (!/^[0-9]{8}$/.test(local)) return phone;
  return `+228 ${local.replace(/(\d{2})(?=\d)/g, '$1 ')}`;
}

export function welcomeMessage(input: {
  name: string;
  listingUrl: string;
  signInUrl: string;
  phone: string;
  password: string;
}): string {
  return [
    `Bonjour ${input.name},`,
    '',
    "Comme convenu lors de notre passage, votre activité est maintenant présentée sur CornerGood, l'annuaire des activités du Grand Lomé :",
    input.listingUrl,
    '',
    'Un compte a été créé pour vous, pour mettre votre fiche à jour vous-même :',
    `- page de connexion : ${input.signInUrl}`,
    `- numéro : ${formatPhone(input.phone)}`,
    `- mot de passe : ${input.password}`,
    '',
    "À votre première connexion, lisez et acceptez les conditions d'utilisation. Pour choisir votre propre mot de passe, touchez « Mot de passe oublié ? » : un code vous sera envoyé par SMS.",
  ].join('\n');
}

/**
 * The sheet: the accounts whose listing is on the site, created now or by
 * an earlier run (same passwords). Refused numbers and failures are left
 * out; the import's report lists them.
 */
export function accountsSheet(
  actors: ActorSeed[],
  outcomes: ImportOutcome[],
  credentials: Record<string, string>,
  siteUrl: string,
): Sheet {
  const site = siteUrl.replace(/\/+$/, '');
  const byKey = new Map(outcomes.map((o) => [o.key, o]));
  const rows: string[][] = [
    [
      'Entreprise',
      'Numéro de connexion',
      'Mot de passe',
      'Fiche',
      'Message à envoyer',
      'Envoyé le',
    ],
  ];
  for (const actor of actors) {
    const outcome = byKey.get(actor.key);
    const password = credentials[actor.key];
    if (
      !actor.accountPhone ||
      !password ||
      !outcome?.slug ||
      (outcome.status !== 'CREATED' && outcome.status !== 'ALREADY_IMPORTED')
    ) {
      continue;
    }
    const listingUrl = `${site}/fiches/${outcome.slug}`;
    rows.push([
      actor.name,
      formatPhone(actor.accountPhone),
      password,
      listingUrl,
      welcomeMessage({
        name: actor.name,
        listingUrl,
        signInUrl: `${site}/connexion`,
        phone: actor.accountPhone,
        password,
      }),
      '',
    ]);
  }
  return {
    name: 'Comptes',
    rows,
    widths: [28, 20, 18, 45, 80, 14],
  };
}
