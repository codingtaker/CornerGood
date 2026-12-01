import { Logger } from '@nestjs/common';
import type { SmsSender } from './sms.module';

/*
 * Brevo (ADR-057), the provider used first: one HTTPS call per SMS.
 * https://developers.brevo.com/docs/transactional-sms-endpoints
 *
 * Brevo has no test mode for SMS: every send reaches a real phone and uses
 * bought credits. Messages go as "transactional", which Brevo sends at any
 * hour (marketing SMS wait outside night hours and Sundays).
 */

export const BREVO_SEND_URL = 'https://api.brevo.com/v3/transactionalSMS/send';

/** Past this delay the SMS is given up; the person can ask for a new code. */
export const BREVO_TIMEOUT_MS = 10_000;

export class BrevoSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  constructor(
    private readonly apiKey: string,
    private readonly sender: string,
    // The global fetch, looked up at each send; tests give their own.
    private readonly fetchImpl?: typeof fetch,
  ) {}

  async send(to: string, text: string): Promise<void> {
    let response: Response;
    try {
      response = await (this.fetchImpl ?? fetch)(BREVO_SEND_URL, {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: this.sender,
          // Brevo wants the digits with the country code, without "+".
          recipient: to.replace(/^\+/, ''),
          content: text,
          type: 'transactional',
        }),
        signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
      });
    } catch (error) {
      // Network failure or timeout. The message holds neither the number nor
      // the text: the text carries the code.
      throw new Error(`Brevo could not be reached: ${(error as Error).name}`);
    }

    const body = (await response.json().catch(() => null)) as {
      messageId?: unknown;
      code?: unknown;
    } | null;

    if (!response.ok) {
      // Brevo's message may repeat what was sent: only its code is kept.
      const code = typeof body?.code === 'string' ? body.code : 'unknown';
      throw new Error(
        `Brevo refused the SMS: HTTP ${response.status}, ${code}`,
      );
    }

    // Brevo's id finds the message in its logs; no number here.
    const id =
      typeof body?.messageId === 'number' || typeof body?.messageId === 'string'
        ? String(body.messageId)
        : 'unknown';
    this.logger.log(`SMS accepted by Brevo (${id})`);
  }
}
