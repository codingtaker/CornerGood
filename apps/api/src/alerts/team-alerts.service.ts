import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql, type Kysely } from 'kysely';
import type { AppEnvironment } from '../config/env.validation';
import type { Database } from '../database/database.types';
import { KYSELY } from '../database/database.module';
import { MAIL_SENDER, type MailSender } from '../mail/mail.module';
import { SMS_SENDER, type SmsSender } from '../sms/sms.module';
import {
  SMS_INTERVAL_MS,
  alertEmail,
  alertRoles,
  alertSms,
  type TeamAlert,
} from './team-alerts';

/**
 * Tells the team that something waits for it (ADR-082): an e-mail to each
 * member concerned who has an address, and an SMS at most once an hour per
 * person. Called once the change is saved; a provider that fails never
 * undoes it, nor delays the professional or the visitor.
 */
@Injectable()
export class TeamAlertsService implements OnModuleDestroy {
  private readonly logger = new Logger('TeamAlerts');
  /**
   * When each member last got an SMS. In memory: a restart may send one SMS
   * sooner, which costs less than a column written at each alert.
   */
  private readonly lastSms = new Map<string, number>();
  /** Alerts on their way, awaited before the database closes. */
  private readonly inFlight = new Set<Promise<void>>();

  constructor(
    @Inject(KYSELY) private readonly db: Kysely<Database>,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    private readonly config: ConfigService<AppEnvironment, true>,
  ) {}

  /** Fire and forget: the caller's answer never waits for the providers. */
  notify(alert: TeamAlert): void {
    const delivery = this.deliver(alert)
      .catch((error: unknown) =>
        this.logger.error(
          `Alert ${alert.kind} not delivered: ${String(error)}`,
        ),
      )
      .finally(() => this.inFlight.delete(delivery));
    this.inFlight.add(delivery);
  }

  /** Every alert under way: called on shutdown, and by the tests. */
  async settled(): Promise<void> {
    await Promise.all([...this.inFlight]);
  }

  async onModuleDestroy(): Promise<void> {
    await this.settled();
  }

  /** Sends the alert; resolves once every message was tried. */
  async deliver(alert: TeamAlert, now = Date.now()): Promise<void> {
    const webOrigin = this.config.get('WEB_ORIGIN', { infer: true });
    const members = await this.db
      .selectFrom('users')
      .select(['id', 'role', 'phone', 'email'])
      .where('role', 'in', alertRoles(alert))
      .where('is_active', '=', true)
      .where('deleted_at', 'is', null)
      .execute();

    const email = alertEmail(alert, webOrigin);
    const tries: Promise<void>[] = [];
    for (const member of members) {
      if (member.email) {
        tries.push(
          this.mail
            .send({ to: member.email, ...email })
            .catch((error: unknown) => this.failed('e-mail', member.id, error)),
        );
      }
      const last = this.lastSms.get(member.id);
      if (
        member.phone &&
        (last === undefined || now - last >= SMS_INTERVAL_MS)
      ) {
        // Taken before sending: two alerts at once give one SMS, not two.
        this.lastSms.set(member.id, now);
        const phone = member.phone;
        tries.push(
          this.waitingFor(member.role)
            .then((waiting) =>
              this.sms.send(phone, alertSms(waiting, webOrigin)),
            )
            .catch((error: unknown) => this.failed('SMS', member.id, error)),
        );
      }
    }
    await Promise.all(tries);
  }

  /** What waits for this member: all of it for the administrator. */
  private async waitingFor(role: string): Promise<number> {
    const { rows } = await sql<{ waiting: string }>`
      SELECT (SELECT count(*) FROM reports WHERE status = 'OPEN')
        + CASE WHEN ${role} = 'ADMIN' THEN
            (SELECT count(*) FROM establishments WHERE publication_status = 'PENDING')
            + (SELECT count(*) FROM establishment_revisions WHERE status = 'PENDING')
          ELSE 0 END AS waiting
    `.execute(this.db);
    return Math.max(1, Number(rows[0]?.waiting ?? 1));
  }

  /** The member's id only: neither the address nor the number in the logs. */
  private failed(channel: string, memberId: string, error: unknown): void {
    this.logger.error(
      `Alert ${channel} to member ${memberId} failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}
