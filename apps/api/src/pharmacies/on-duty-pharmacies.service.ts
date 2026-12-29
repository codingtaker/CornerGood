import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { cleanPhoto } from '../media/photo-processor';
import type {
  KondjigbaleClient,
  OnDutyPharmacy,
  OnDutyRoster,
} from './kondjigbale.client';

/** Null when the keys are not set: the feature is then off. */
export const KONDJIGBALE_CLIENT = Symbol('KONDJIGBALE_CLIENT');

/** A good list is asked again after this, for a correction during the week. */
export const REFRESH_MS = 6 * 60 * 60 * 1000;
/** After a failure, or a list of another week, not before this. */
export const RETRY_MS = 5 * 60 * 1000;

/** Longest side of a pharmacy's photo: a card on a phone, no more. */
const PHOTO_SIDE = 640;
/** Photos read at the same time. */
const PHOTO_WORKERS = 4;

type Source = Pick<KondjigbaleClient, 'onDuty' | 'photo'>;

/** What a visitor gets: the photo is ours, never an address of the source. */
export type PublicPharmacy = Omit<OnDutyPharmacy, 'photo'> & {
  photoUrl: string | null;
};

export type OnDutyAnswer =
  | {
      status: 'ok';
      from: string;
      to: string;
      pharmacies: PublicPharmacy[];
    }
  /** "off": no keys. "unavailable": no list for today, whatever the reason. */
  | { status: 'off' | 'unavailable' };

/**
 * The on-duty pharmacies, asked at most every few hours whatever the number
 * of visitors, and kept in memory. A list is only given on the days it
 * covers: last week's pharmacies are closed, and saying nothing is safer.
 *
 * The photos follow in the background, made small and clean, and are kept in
 * memory too. A pharmacy names its photo only once we hold it: the list never
 * waits for a picture, and a broken one is never shown.
 */
@Injectable()
export class OnDutyPharmaciesService {
  private readonly logger = new Logger('Pharmacies');
  private roster: OnDutyRoster | null = null;
  private nextTry = 0;
  private running: Promise<void> | null = null;
  /** The photos we hold, by photoId(). */
  private photos = new Map<string, Buffer>();

  constructor(
    @Inject(KONDJIGBALE_CLIENT)
    private readonly client: Source | null,
  ) {}

  async current(): Promise<OnDutyAnswer> {
    if (!this.client) return { status: 'off' };
    if (Date.now() >= this.nextTry) this.running ??= this.refresh(this.client);
    // With a list for today, the visitor never waits for the next one.
    if (!this.today() && this.running) await this.running;
    const roster = this.today();
    if (!roster) return { status: 'unavailable' };
    return {
      status: 'ok',
      from: roster.from,
      to: roster.to,
      pharmacies: roster.pharmacies.map(({ photo, ...pharmacy }) => {
        const id = photo && photoId(photo);
        return {
          ...pharmacy,
          photoUrl:
            id && this.photos.has(id)
              ? `/api/v1/pharmacies/photos/${id}`
              : null,
        };
      }),
    };
  }

  photo(id: string): Buffer | null {
    return this.photos.get(id) ?? null;
  }

  private today(): OnDutyRoster | null {
    return this.roster && covers(this.roster, Date.now()) ? this.roster : null;
  }

  private async refresh(client: Source): Promise<void> {
    try {
      const roster = await client.onDuty();
      if (covers(roster, Date.now())) {
        this.roster = roster;
        void this.loadPhotos(client, roster);
        // The day after the last one, the next week is asked at once.
        const end = Date.parse(`${roster.to}T00:00:00Z`) + 24 * 60 * 60 * 1000;
        this.nextTry = Math.min(Date.now() + REFRESH_MS, end);
      } else {
        this.logger.warn(
          `Kondjigbale gave another period: ${roster.from} to ${roster.to}`,
        );
        this.nextTry = Date.now() + RETRY_MS;
      }
    } catch (error) {
      // The messages of kondjigbale.client.ts hold no key.
      this.logger.warn((error as Error).message);
      this.nextTry = Date.now() + RETRY_MS;
    } finally {
      this.running = null;
    }
  }

  /** Reads the photos we miss, and forgets those of the pharmacies gone. */
  private async loadPhotos(
    client: Source,
    roster: OnDutyRoster,
  ): Promise<void> {
    const urls = [
      ...new Set(roster.pharmacies.flatMap(({ photo }) => photo ?? [])),
    ];
    const wanted = new Set(urls.map(photoId));
    for (const id of this.photos.keys()) {
      if (!wanted.has(id)) this.photos.delete(id);
    }
    const missing = urls.filter((url) => !this.photos.has(photoId(url)));
    let failed = 0;
    const work = async () => {
      for (let url = missing.pop(); url; url = missing.pop()) {
        try {
          const clean = await cleanPhoto(await client.photo(url), PHOTO_SIDE);
          this.photos.set(photoId(url), clean);
        } catch {
          failed += 1; // asked again with the next list
        }
      }
    };
    await Promise.all(Array.from({ length: PHOTO_WORKERS }, work));
    if (failed) this.logger.warn(`${failed} pharmacy photos could not be read`);
  }
}

/** Names a photo without showing where it comes from. */
function photoId(url: string): string {
  return createHash('sha256').update(url).digest('hex').slice(0, 24);
}

/** Lomé is on UTC all year: its day is the UTC day. */
function covers(roster: OnDutyRoster, now: number): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  return roster.from <= day && day <= roster.to;
}
