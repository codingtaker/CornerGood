import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Kysely, sql } from 'kysely';
import { KYSELY } from '../database/database.module';
import type { Database } from '../database/database.types';
import { OtpService } from './otp.service';
import { ProSignInService } from './pro-sign-in.service';
import { TeamSignInService } from './team-sign-in.service';
import { SessionService } from './session.service';
import { ThrottleService } from './throttle.service';

/*
 * Deletes rows that only accumulate: expired sessions, stale sign-in counters
 * and old SMS codes (code review of 2026-11-20: the purge used to run only at
 * sign-in, so a quiet day kept everything). Every instance runs it every hour;
 * the deletes are idempotent, so several instances do not get in each other's
 * way. No scheduler dependency is needed for one hourly job.
 *
 * It also erases the contact a visitor left with a report once the report is
 * 12 months old (ADR-031, the privacy page): the report itself stays.
 */

export const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class MaintenanceService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(MaintenanceService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    private readonly sessions: SessionService,
    private readonly throttle: ThrottleService,
    private readonly otp: OtpService,
    private readonly teamSteps: TeamSignInService,
    private readonly proSteps: ProSignInService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.run(), MAINTENANCE_INTERVAL_MS);
    // Does not keep the process alive on its own (tests, shutdown).
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** One pass; a failure is logged and the next hour tries again. */
  async run(): Promise<void> {
    try {
      await Promise.all([
        this.sessions.purgeExpired(),
        this.throttle.purgeStale(),
        this.otp.purgeExpired(),
        this.teamSteps.purgeExpired(),
        this.proSteps.purgeExpired(),
        this.eraseOldReportContacts(),
      ]);
    } catch (error) {
      this.logger.error(`Maintenance failed: ${(error as Error).message}`);
    }
  }

  private async eraseOldReportContacts(): Promise<void> {
    await this.db
      .updateTable('reports')
      .set({ reporter_contact: null })
      .where('reporter_contact', 'is not', null)
      .where('created_at', '<', sql<Date>`now() - interval '12 months'`)
      .execute();
  }
}
