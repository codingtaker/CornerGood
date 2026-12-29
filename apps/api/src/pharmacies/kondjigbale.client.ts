/*
 * Kondjigbale Pharma: the on-duty pharmacies of the week, given by the
 * Togolese start-up Kondjigbale (https://kondjigbale.com/tg).
 * https://documenter.getpostman.com/view/754150/2sAYJ7hKmw
 *
 * One call, POST pharmacies/garde: the API key in the apiKey header, three
 * more keys in the form. A "client" (name and phone) is mandatory: it is
 * always CornerGood itself, never a visitor, and no visitor's position is
 * ever sent. The distances are worked out in the visitor's phone.
 */

import { MAX_PHOTO_BYTES } from '../media/photo-processor';

/** Past this delay the call is given up; the copy we have is served. */
export const KONDJIGBALE_TIMEOUT_MS = 10_000;

export interface KondjigbaleSettings {
  /** Base address, ending with "/". */
  url: string;
  apiKey: string;
  accessToken: string;
  channel: string;
  userKey: string;
  /** CornerGood's own number, E.164. */
  clientPhone: string;
}

export interface OnDutyPharmacy {
  name: string;
  city: string;
  address: string;
  /** E.164, one or two, the main one first; empty when unreadable. */
  phones: string[];
  /** Null when the source has none, or one outside Grand Lomé. */
  position: { lat: number; lng: number } | null;
  /** Its address at the source; null for their stand-in picture. */
  photo: string | null;
}

export interface OnDutyRoster {
  /** First and last day on duty, included, as YYYY-MM-DD. */
  from: string;
  to: string;
  pharmacies: OnDutyPharmacy[];
}

/**
 * The 13 communes, with a margin of about 2 km. The source has points at 0,0
 * or in the sea: sending someone there at night is worse than no point.
 */
const GRAND_LOME = { south: 6.09, north: 6.38, west: 1.06, east: 1.41 };

/** The two prefectures of Grand Lomé, as fold() writes them. */
const PREFECTURES = ['golfe', 'agoenyive'];

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function fold(value: string): string {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

/** "93 08 46 40" → "+22893084640"; null when it is not a Togolese number. */
export function readPhone(value: unknown): string | null {
  const digits = text(value).replace(/\D/g, '');
  const local = /^(?:00228|228)?([279]\d{7})$/.exec(digits)?.[1];
  return local ? `+228${local}` : null;
}

/** "30/12/2024" → "2024-12-30"; null when it is not a real day. */
export function readDay(value: unknown): string | null {
  const parts = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(value));
  if (!parts) return null;
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)
    ? iso
    : null;
}

function readPosition(
  latitude: unknown,
  longitude: unknown,
): OnDutyPharmacy['position'] {
  const lat = Number.parseFloat(text(latitude));
  const lng = Number.parseFloat(text(longitude));
  return lat >= GRAND_LOME.south &&
    lat <= GRAND_LOME.north &&
    lng >= GRAND_LOME.west &&
    lng <= GRAND_LOME.east
    ? { lat, lng }
    : null;
}

/**
 * The address of a real photo. Their stand-in logo is left out, and so is
 * anything but https on a public host name: our server is the one that asks.
 */
export function readPhoto(value: unknown): string | null {
  const raw = text(value);
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  const publicHost = /^([a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname);
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    !publicHost ||
    /\.(local|internal|localhost)$/.test(url.hostname) ||
    url.pathname.endsWith('/default_pharma.jpg')
  ) {
    return null;
  }
  return url.href;
}

/** Reads the answer; throws when nothing in it can be trusted. */
export function readRoster(body: unknown): OnDutyRoster {
  const answer = (body ?? {}) as Record<string, unknown>;
  if (answer.status !== '000') {
    // Their code only (001 to 007, see their documentation), never the text.
    const code =
      typeof answer.status === 'string' && /^\d{3}$/.test(answer.status)
        ? answer.status
        : 'unknown';
    throw new Error(`Kondjigbale refused the request: status ${code}`);
  }
  const from = readDay(answer.date_debut);
  const to = readDay(answer.date_fin);
  if (!from || !to || to < from) {
    throw new Error('Kondjigbale gave no readable period');
  }
  const rows = Array.isArray(answer.pharmacies) ? answer.pharmacies : [];
  const pharmacies: OnDutyPharmacy[] = [];
  for (const raw of rows as unknown[]) {
    const row = (raw ?? {}) as Record<string, unknown>;
    const name = text(row.nom);
    const prefecture = fold(text(row.prefecture));
    if (!name || (prefecture && !PREFECTURES.includes(prefecture))) continue;
    const phones = [readPhone(row.contact_1), readPhone(row.contact_2)].filter(
      (phone) => phone !== null,
    );
    pharmacies.push({
      name,
      city: text(row.ville),
      address: text(row.adresse),
      phones: [...new Set(phones)],
      position: readPosition(row.latitude, row.longitude),
      photo: readPhoto(row.photo),
    });
  }
  if (pharmacies.length === 0) {
    throw new Error('Kondjigbale gave no pharmacy of Grand Lomé');
  }
  return { from, to, pharmacies };
}

export class KondjigbaleClient {
  constructor(
    private readonly settings: KondjigbaleSettings,
    // The global fetch, looked up at each call; tests give their own.
    private readonly fetchImpl?: typeof fetch,
  ) {}

  async onDuty(): Promise<OnDutyRoster> {
    const form = new FormData();
    form.set('access_token', this.settings.accessToken);
    form.set('c_identifiant', this.settings.channel);
    form.set('u_identifiant', this.settings.userKey);
    form.set(
      'client',
      JSON.stringify({
        fullname: 'CornerGood',
        phone: this.settings.clientPhone,
      }),
    );
    let response: Response;
    try {
      response = await (this.fetchImpl ?? fetch)(
        new URL('pharmacies/garde', this.settings.url),
        {
          method: 'POST',
          headers: { apiKey: this.settings.apiKey },
          body: form,
          // The keys go to this address only.
          redirect: 'error',
          signal: AbortSignal.timeout(KONDJIGBALE_TIMEOUT_MS),
        },
      );
    } catch (error) {
      throw new Error(
        `Kondjigbale could not be reached: ${(error as Error).name}`,
      );
    }
    const body = (await response.json().catch(() => null)) as unknown;
    if (!response.ok && !(body as { status?: unknown } | null)?.status) {
      throw new Error(`Kondjigbale answered HTTP ${response.status}`);
    }
    return readRoster(body);
  }

  /** The bytes of a photo, without any key: their files are public. */
  async photo(url: string): Promise<Buffer> {
    const response = await (this.fetchImpl ?? fetch)(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(KONDJIGBALE_TIMEOUT_MS),
    });
    if (!response.ok || !response.body) {
      throw new Error(`HTTP ${response.status}`);
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_PHOTO_BYTES) throw new Error('Photo too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
