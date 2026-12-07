import { Logger } from '@nestjs/common';
import type { SmsSender } from './sms.module';

/*
 * AfricaSMS (ADR-082): one HTTPS call per SMS.
 * https://africasms.com/docs (Envoyer un SMS)
 *
 * The key is a key id and its secret, sent as "Bearer key_id:key_secret".
 * The sender name must be approved by the provider first; otherwise it
 * refuses the message (422). Every SMS sent costs credit.
 */

export const AFRICASMS_SEND_URL =
  'https://server.africasms.com/api/v3/sms/send';

/** Past this delay the SMS is given up; the person can ask for a new code. */
export const AFRICASMS_TIMEOUT_MS = 10_000;

type Answer = {
  success?: unknown;
  error?: unknown;
  data?: { batch_id?: unknown; accepted?: unknown; rejected?: unknown };
} | null;

export class AfricaSmsSender implements SmsSender {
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
      response = await (this.fetchImpl ?? fetch)(AFRICASMS_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to, message: text, sender: this.sender }),
        signal: AbortSignal.timeout(AFRICASMS_TIMEOUT_MS),
      });
    } catch (error) {
      // Network failure or timeout. The message holds neither the number nor
      // the text: the text may carry a code.
      throw new Error(
        `AfricaSMS could not be reached: ${(error as Error).name}`,
      );
    }

    const body = (await response.json().catch(() => null)) as Answer;
    const accepted = Number(body?.data?.accepted ?? 0);
    if (!response.ok || body?.success !== true || accepted < 1) {
      const code = typeof body?.error === 'string' ? body.error : 'unknown';
      throw new Error(
        `AfricaSMS refused the SMS: HTTP ${response.status}, ${code}`,
      );
    }

    // The batch id finds the message in the dashboard; no number here.
    const id =
      typeof body.data?.batch_id === 'string' ? body.data.batch_id : 'unknown';
    this.logger.log(`SMS accepted by AfricaSMS (${id})`);
  }
}
