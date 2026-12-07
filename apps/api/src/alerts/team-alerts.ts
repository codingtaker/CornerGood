/*
 * What the team is told when something waits for it (ADR-082): the e-mail of
 * each event, and the short SMS that sends people to the back-office. Pure
 * functions, so the wording is tested without a database or a provider.
 */

export type TeamAlert =
  | { kind: 'LISTING_SUBMITTED'; listingId: string; listingName: string }
  | { kind: 'CHANGE_PROPOSED'; listingId: string; listingName: string }
  | { kind: 'DELETION_REQUESTED'; listingId: string; listingName: string }
  | { kind: 'REPORT_RECEIVED'; reportId: string; listingName: string }
  | {
      kind: 'ESCALATED';
      listingId: string;
      listingName: string;
      /** The moderator who hands it over, and what to look at (UC24). */
      by: string;
      note: string;
    };

/** The administrator alone decides on listings (ADR-010); reports are everyone's. */
export function alertRoles(alert: TeamAlert): ('ADMIN' | 'MODERATOR')[] {
  return alert.kind === 'REPORT_RECEIVED' ? ['ADMIN', 'MODERATOR'] : ['ADMIN'];
}

/** At most one SMS per person in this delay; the e-mails always go. */
export const SMS_INTERVAL_MS = 60 * 60 * 1000;

const WORDING: Record<
  TeamAlert['kind'],
  { subject: string; sentence: string; action: string }
> = {
  LISTING_SUBMITTED: {
    subject: 'Nouvelle fiche à valider',
    sentence: 'a été envoyée pour validation par son professionnel.',
    action: 'Examiner la fiche',
  },
  CHANGE_PROPOSED: {
    subject: 'Modification à valider',
    sentence:
      'a reçu une modification de son professionnel, qui attend votre décision.',
    action: 'Examiner la modification',
  },
  DELETION_REQUESTED: {
    subject: 'Demande de suppression',
    sentence: 'fait l’objet d’une demande de suppression de son professionnel.',
    action: 'Examiner la demande',
  },
  ESCALATED: {
    subject: "Transmise à l'administrateur",
    sentence:
      'vous est transmise par un modérateur, qui demande votre décision.',
    action: 'Examiner la fiche',
  },
  REPORT_RECEIVED: {
    subject: 'Nouveau signalement',
    sentence:
      'a été signalée par un visiteur. Ses informations sont à vérifier.',
    action: 'Ouvrir le signalement',
  },
};

export function alertLink(alert: TeamAlert, webOrigin: string): string {
  const base = webOrigin.replace(/\/+$/, '');
  return alert.kind === 'REPORT_RECEIVED'
    ? `${base}/admin/signalements/${alert.reportId}`
    : `${base}/admin/fiches/${alert.listingId}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** The e-mail of one event. The name comes from a professional: escaped. */
export function alertEmail(
  alert: TeamAlert,
  webOrigin: string,
): { subject: string; text: string; html: string } {
  const wording = WORDING[alert.kind];
  const link = alertLink(alert, webOrigin);
  // One line: a name cannot add headers or lines to the subject.
  const name = alert.listingName.replace(/\s+/g, ' ').trim();
  const note =
    alert.kind === 'ESCALATED'
      ? { by: alert.by.replace(/\s+/g, ' ').trim(), text: alert.note.trim() }
      : null;
  const text = [
    'Bonjour,',
    '',
    `La fiche « ${name} » ${wording.sentence}`,
    ...(note ? ['', `Note de ${note.by} :`, note.text] : []),
    '',
    `${wording.action} : ${link}`,
    '',
    'CornerGood · message automatique envoyé à l’équipe.',
  ].join('\n');
  const html = [
    '<p>Bonjour,</p>',
    `<p>La fiche « <strong>${escapeHtml(name)}</strong> » ${escapeHtml(wording.sentence)}</p>`,
    ...(note
      ? [
          `<p>Note de ${escapeHtml(note.by)} :</p>`,
          `<blockquote style="white-space:pre-line">${escapeHtml(note.text)}</blockquote>`,
        ]
      : []),
    `<p><a href="${escapeHtml(link)}">${escapeHtml(wording.action)}</a></p>`,
    '<p style="color:#7a6a5a;font-size:13px">CornerGood · message automatique envoyé à l’équipe.</p>',
  ].join('\n');
  return { subject: `CornerGood · ${wording.subject} : ${name}`, text, html };
}

/** The SMS: how much waits, and where. No listing name: SMS are short. */
export function alertSms(waiting: number, webOrigin: string): string {
  const base = webOrigin.replace(/\/+$/, '');
  const what =
    waiting <= 1 ? '1 élément attend' : `${waiting} éléments attendent`;
  return `CornerGood : ${what} l'équipe (fiches, modifications ou signalements). ${base}/admin`;
}
