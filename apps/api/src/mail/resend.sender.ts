import { Logger } from '@nestjs/common';
import type { MailMessage, MailSender } from './mail.module';

/*
 * Resend (ADR-082): one HTTPS call per e-mail.
 * https://resend.com/docs/api-reference/emails/send-email
 *
 * Until a domain of ours is verified on Resend, the sender must be
 * onboarding@resend.dev, and Resend then delivers only to the address of the
 * Resend account itself.
 */

export const RESEND_SEND_URL = 'https://api.resend.com/emails';

/** Past this delay the e-mail is given up. */
export const RESEND_TIMEOUT_MS = 10_000;

export class ResendMailSender implements MailSender {
  private readonly logger = new Logger('Mail');

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    // The global fetch, looked up at each send; tests give their own.
    private readonly fetchImpl?: typeof fetch,
  ) {}

  async send(message: MailMessage): Promise<void> {
    let response: Response;
    try {
      response = await (this.fetchImpl ?? fetch)(RESEND_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
      });
    } catch (error) {
      throw new Error(`Resend could not be reached: ${(error as Error).name}`);
    }

    const body = (await response.json().catch(() => null)) as {
      id?: unknown;
      name?: unknown;
    } | null;
    if (!response.ok) {
      // Resend names the error (validation_error, missing_api_key...); the
      // address and the key stay out of the message.
      const name = typeof body?.name === 'string' ? body.name : 'unknown';
      throw new Error(
        `Resend refused the e-mail: HTTP ${response.status}, ${name}`,
      );
    }
    const id = typeof body?.id === 'string' ? body.id : 'unknown';
    this.logger.log(`E-mail accepted by Resend (${id})`);
  }
}
