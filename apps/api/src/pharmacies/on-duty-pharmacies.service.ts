import { Inject, Injectable, Logger } from '@nestjs/common';
import type { KondjigbaleClient, OnDutyRoster } from './kondjigbale.client';

/** Null when the keys are not set: the feature is then off. */
export const KONDJIGBALE_CLIENT = Symbol('KONDJIGBALE_CLIENT');

/** A good list is asked again after this, for a correction during the week. */
export const REFRESH_MS = 6 * 60 * 60 * 1000;
/** After a failure, or a list of another week, not before this. */
export const RETRY_MS = 5 * 60 * 1000;

export type OnDutyAnswer =
  | ({ status: 'ok' } & OnDutyRoster)
  /** "off": no keys. "unavailable": no list for today, whatever the reason. */
  | { status: 'off' | 'unavailable' };

/**
 * The on-duty pharmacies, asked at most every few hours whatever the number
 * of visitors, and kept in memory. A list is only given on the days it
 * covers: last week's pharmacies are closed, and saying nothing is safer.
 */
@Injectable()
export class OnDutyPharmaciesService {
  private readonly logger = new Logger('Pharmacies');
  private roster: OnDutyRoster | null = null;
  private nextTry = 0;
  private running: Promise<void> | null = null;

  constructor(
    @Inject(KONDJIGBALE_CLIENT)
    private readonly client: Pick<KondjigbaleClient, 'onDuty'> | null,
  ) {}

  async current(): Promise<OnDutyAnswer> {
    if (!this.client) return { status: 'off' };
    if (Date.now() >= this.nextTry) this.running ??= this.refresh(this.client);
    // With a list for today, the visitor never waits for the next one.
    if (!this.today() && this.running) await this.running;
    const roster = this.today();
    return roster ? { status: 'ok', ...roster } : { status: 'unavailable' };
  }

  private today(): OnDutyRoster | null {
    return this.roster && covers(this.roster, Date.now()) ? this.roster : null;
  }

  private async refresh(
    client: Pick<KondjigbaleClient, 'onDuty'>,
  ): Promise<void> {
    try {
      const roster = await client.onDuty();
      if (covers(roster, Date.now())) {
        this.roster = roster;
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
}

/** Lomé is on UTC all year: its day is the UTC day. */
function covers(roster: OnDutyRoster, now: number): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  return roster.from <= day && day <= roster.to;
}
