import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { KoonexiaSender } from './koonexia.sender';

/*
 * Sending SMS and WhatsApp codes, behind interfaces so the provider can
 * change without touching the code that sends (decided on 2026-11-20).
 * "koonexia" sends for real (ADR-121, in place of AfricaSMS); "console" is
 * for development, and env.validation.ts refuses it in production, because
 * it writes the codes in the logs.
 */

export interface SmsSender {
  /**
   * `to` is an E.164 number; resolves once the provider accepted it.
   * `logText` is what a log may show instead of the text (ADR-100).
   */
  send(to: string, text: string, logText?: string): Promise<void>;
}

/** A one-time code by WhatsApp, through an approved template (ADR-121). */
export interface WhatsappSender {
  /** False when no template is set: WhatsApp is then not offered. */
  readonly whatsappEnabled: boolean;
  /** `to` is an E.164 number; resolves once the provider accepted it. */
  sendCode(to: string, code: string): Promise<void>;
}

export const SMS_SENDER = Symbol('SMS_SENDER');
export const WHATSAPP_SENDER = Symbol('WHATSAPP_SENDER');

/** Development only: writes the SMS in the API logs instead of sending it. */
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  send(to: string, text: string, logText?: string): Promise<void> {
    this.logger.log(`To ${to}: ${logText ?? text}`);
    return Promise.resolve();
  }
}

/** Development only: writes the WhatsApp code in the API logs. */
export class ConsoleWhatsappSender implements WhatsappSender {
  private readonly logger = new Logger('WhatsApp');
  readonly whatsappEnabled = true;

  sendCode(to: string, code: string): Promise<void> {
    this.logger.log(`To ${to}: CornerGood code ${code}`);
    return Promise.resolve();
  }
}

type SenderEnvironment = Pick<
  AppEnvironment,
  | 'SMS_PROVIDER'
  | 'KOONEXIA_API_KEY'
  | 'KOONEXIA_SENDER'
  | 'KOONEXIA_WHATSAPP_TEMPLATE'
  | 'KOONEXIA_WHATSAPP_LANGUAGE'
  | 'KOONEXIA_WHATSAPP_FROM'
>;

/** The senders SMS_PROVIDER names: one object for both with Koonexia. */
export function createSenders(env: SenderEnvironment): {
  sms: SmsSender;
  whatsapp: WhatsappSender;
} {
  switch (env.SMS_PROVIDER) {
    case 'console':
      return {
        sms: new ConsoleSmsSender(),
        whatsapp: new ConsoleWhatsappSender(),
      };
    case 'koonexia': {
      const koonexia = new KoonexiaSender(
        env.KOONEXIA_API_KEY,
        env.KOONEXIA_SENDER,
        {
          template: env.KOONEXIA_WHATSAPP_TEMPLATE,
          language: env.KOONEXIA_WHATSAPP_LANGUAGE,
          from: env.KOONEXIA_WHATSAPP_FROM,
        },
      );
      return { sms: koonexia, whatsapp: koonexia };
    }
  }
}

const SENDERS = Symbol('SENDERS');

@Global()
@Module({
  providers: [
    {
      provide: SENDERS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnvironment, true>) =>
        createSenders({
          SMS_PROVIDER: config.get('SMS_PROVIDER', { infer: true }),
          KOONEXIA_API_KEY: config.get('KOONEXIA_API_KEY', { infer: true }),
          KOONEXIA_SENDER: config.get('KOONEXIA_SENDER', { infer: true }),
          KOONEXIA_WHATSAPP_TEMPLATE: config.get('KOONEXIA_WHATSAPP_TEMPLATE', {
            infer: true,
          }),
          KOONEXIA_WHATSAPP_LANGUAGE: config.get('KOONEXIA_WHATSAPP_LANGUAGE', {
            infer: true,
          }),
          KOONEXIA_WHATSAPP_FROM: config.get('KOONEXIA_WHATSAPP_FROM', {
            infer: true,
          }),
        }),
    },
    {
      provide: SMS_SENDER,
      inject: [SENDERS],
      useFactory: (senders: ReturnType<typeof createSenders>) => senders.sms,
    },
    {
      provide: WHATSAPP_SENDER,
      inject: [SENDERS],
      useFactory: (senders: ReturnType<typeof createSenders>) =>
        senders.whatsapp,
    },
  ],
  exports: [SMS_SENDER, WHATSAPP_SENDER],
})
export class SmsModule {}
