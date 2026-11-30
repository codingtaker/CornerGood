import { Logger } from '@nestjs/common';
import type { SmsSender } from './sms.module';

/*
 * eSMS Africa (ADR-057): one HTTPS call per SMS.
 * https://docs.esmsafrica.io/docs/sms/http-api
 *
 * A test key (esms_test_...) reaches no phone and costs nothing: the provider
 * only simulates the delivery. env.validation.ts refuses one in production.
 * Togo needs a registered sender ID (ESMS_SENDER_ID); without it, the
 * provider refuses live messages (sender_id_required).
 */

export const ESMS_SEND_URL = 'https://sms.esmsafrica.io/api/messages/send';

/** Past this delay the SMS is given up; the person can ask for a new code. */
export const ESMS_TIMEOUT_MS = 10_000;

export class EsmsAfricaSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  constructor(
    private readonly apiKey: string,
    private readonly senderId: string,
    // The global fetch, looked up at each send; tests give their own.
    private readonly fetchImpl?: typeof fetch,
  ) {}

  async send(to: string, text: string): Promise<void> {
    let response: Response;
    try {
      response = await (this.fetchImpl ?? fetch)(ESMS_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to, text, sender_id: this.senderId }),
        signal: AbortSignal.timeout(ESMS_TIMEOUT_MS),
      });
    } catch (error) {
      // Network failure or timeout. The message holds neither the number nor
      // the text: the text carries the code.
      throw new Error(
        `eSMS Africa could not be reached: ${(error as Error).name}`,
      );
    }

    const body = (await response.json().catch(() => null)) as {
      id?: unknown;
      error?: { code?: unknown; request_id?: unknown };
    } | null;

    if (!response.ok) {
      const code =
        typeof body?.error?.code === 'string' ? body.error.code : 'unknown';
      const requestId =
        typeof body?.error?.request_id === 'string'
          ? body.error.request_id
          : (response.headers.get('X-Request-Id') ?? 'none');
      throw new Error(
        `eSMS Africa refused the SMS: HTTP ${response.status}, ${code} (request ${requestId})`,
      );
    }

    // The provider's id finds the message in its dashboard; no number here.
    const id = typeof body?.id === 'string' ? body.id : 'unknown';
    this.logger.log(`SMS accepted by eSMS Africa (${id})`);
  }
}
