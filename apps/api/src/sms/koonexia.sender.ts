import { Logger } from '@nestjs/common';
import type { SmsSender, WhatsappSender } from './sms.module';

/*
 * Koonexia (ADR-121): SMS and WhatsApp through one API, in place of
 * AfricaSMS (ADR-082). https://api.koonexia.com/api/v1/client/docs
 *
 * The key goes in the X-Api-Key header: sk_live_… sends for real and costs
 * credit, sk_test_… is the sandbox (nothing sent, nothing billed). The SMS
 * sender name must be approved for the account first. On WhatsApp a code
 * goes out through an AUTHENTICATION template approved by Meta, created in
 * the Koonexia dashboard; CornerGood makes and checks the code itself.
 */

export const KOONEXIA_BASE_URL = 'https://api.koonexia.com/api/v1/client';

/** Past this delay the message is given up; the person can ask again. */
export const KOONEXIA_TIMEOUT_MS = 10_000;

export interface KoonexiaWhatsappSettings {
  /** Name of the approved AUTHENTICATION template; "" turns WhatsApp off. */
  template: string;
  /** Its language, as in the dashboard (e.g. "fr"). */
  language: string;
  /** The sending number's id, needed only when the account has several. */
  from: string;
}

type Answer = {
  success?: unknown;
  error?: unknown;
  data?: { messageId?: unknown };
} | null;

export class KoonexiaSender implements SmsSender, WhatsappSender {
  private readonly logger = new Logger('Koonexia');

  constructor(
    private readonly apiKey: string,
    private readonly sender: string,
    private readonly whatsapp: KoonexiaWhatsappSettings,
    // The global fetch, looked up at each send; tests give their own.
    private readonly fetchImpl?: typeof fetch,
  ) {}

  get whatsappEnabled(): boolean {
    return this.whatsapp.template !== '';
  }

  async send(to: string, text: string): Promise<void> {
    await this.post('/messages', 'SMS', {
      sender: this.sender,
      to,
      body: text,
      channel: 'sms',
    });
  }

  async sendCode(to: string, code: string): Promise<void> {
    if (!this.whatsappEnabled) {
      throw new Error('Koonexia WhatsApp is not configured');
    }
    await this.post('/whatsapp/messages', 'WhatsApp', {
      to,
      template: {
        name: this.whatsapp.template,
        language: this.whatsapp.language,
      },
      // The AUTHENTICATION template places the code itself (body and copy
      // button); Koonexia keeps it out of its history.
      otpCode: code,
      ...(this.whatsapp.from ? { from: this.whatsapp.from } : {}),
    });
  }

  private async post(
    path: string,
    what: 'SMS' | 'WhatsApp',
    payload: Record<string, unknown>,
  ): Promise<void> {
    let response: Response;
    try {
      response = await (this.fetchImpl ?? fetch)(
        `${KOONEXIA_BASE_URL}${path}`,
        {
          method: 'POST',
          headers: {
            'X-Api-Key': this.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(KOONEXIA_TIMEOUT_MS),
        },
      );
    } catch (error) {
      // Network failure or timeout. The message holds neither the number nor
      // the text: the text may carry a code.
      throw new Error(
        `Koonexia could not be reached for a ${what}: ${(error as Error).name}`,
      );
    }

    const body = (await response.json().catch(() => null)) as Answer;
    if (!response.ok || body?.success !== true) {
      // Koonexia's stable code (e.g. INSUFFICIENT_CREDIT), never its message,
      // which may repeat the number.
      const code = typeof body?.error === 'string' ? body.error : 'unknown';
      throw new Error(
        `Koonexia refused the ${what}: HTTP ${response.status}, ${code}`,
      );
    }

    // The message id finds it in the dashboard; no number here.
    const id =
      typeof body.data?.messageId === 'string'
        ? body.data.messageId
        : 'unknown';
    this.logger.log(`${what} accepted by Koonexia (${id})`);
  }
}
