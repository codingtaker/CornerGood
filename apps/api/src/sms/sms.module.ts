import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { BrevoSmsSender } from './brevo.sender';
import { EsmsAfricaSmsSender } from './esms-africa.sender';

/*
 * Sending SMS, behind one interface so the provider can change without
 * touching the code that sends (decided on 2026-11-20). "brevo" sends for
 * real, first; "esmsafrica" is ready for later (ADR-057); "console" is for
 * development, and env.validation.ts
 * refuses it in production, because it writes the codes in the logs.
 */

export interface SmsSender {
  /** `to` is an E.164 number; resolves once the provider accepted it. */
  send(to: string, text: string): Promise<void>;
}

export const SMS_SENDER = Symbol('SMS_SENDER');

/** Development only: writes the SMS in the API logs instead of sending it. */
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  send(to: string, text: string): Promise<void> {
    this.logger.log(`To ${to}: ${text}`);
    return Promise.resolve();
  }
}

/** The sender SMS_PROVIDER names. */
export function createSmsSender(
  env: Pick<
    AppEnvironment,
    | 'SMS_PROVIDER'
    | 'BREVO_API_KEY'
    | 'BREVO_SENDER'
    | 'ESMS_API_KEY'
    | 'ESMS_SENDER_ID'
  >,
): SmsSender {
  switch (env.SMS_PROVIDER) {
    case 'console':
      return new ConsoleSmsSender();
    case 'brevo':
      return new BrevoSmsSender(env.BREVO_API_KEY, env.BREVO_SENDER);
    case 'esmsafrica':
      return new EsmsAfricaSmsSender(env.ESMS_API_KEY, env.ESMS_SENDER_ID);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: SMS_SENDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnvironment, true>): SmsSender =>
        createSmsSender({
          SMS_PROVIDER: config.get('SMS_PROVIDER', { infer: true }),
          BREVO_API_KEY: config.get('BREVO_API_KEY', { infer: true }),
          BREVO_SENDER: config.get('BREVO_SENDER', { infer: true }),
          ESMS_API_KEY: config.get('ESMS_API_KEY', { infer: true }),
          ESMS_SENDER_ID: config.get('ESMS_SENDER_ID', { infer: true }),
        }),
    },
  ],
  exports: [SMS_SENDER],
})
export class SmsModule {}
