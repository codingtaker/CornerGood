import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { AfricaSmsSender } from './africasms.sender';

/*
 * Sending SMS, behind one interface so the provider can change without
 * touching the code that sends (decided on 2026-11-20). "africasms" sends
 * for real (ADR-082, in place of Brevo and eSMS Africa, too dear); "console"
 * is for development, and env.validation.ts
 * refuses it in production, because it writes the codes in the logs.
 */

export interface SmsSender {
  /**
   * `to` is an E.164 number; resolves once the provider accepted it.
   * `logText` is what a log may show instead of the text (ADR-100).
   */
  send(to: string, text: string, logText?: string): Promise<void>;
}

export const SMS_SENDER = Symbol('SMS_SENDER');

/** Development only: writes the SMS in the API logs instead of sending it. */
export class ConsoleSmsSender implements SmsSender {
  private readonly logger = new Logger('SMS');

  send(to: string, text: string, logText?: string): Promise<void> {
    this.logger.log(`To ${to}: ${logText ?? text}`);
    return Promise.resolve();
  }
}

/** The sender SMS_PROVIDER names. */
export function createSmsSender(
  env: Pick<
    AppEnvironment,
    'SMS_PROVIDER' | 'AFRICASMS_API_KEY' | 'AFRICASMS_SENDER'
  >,
): SmsSender {
  switch (env.SMS_PROVIDER) {
    case 'console':
      return new ConsoleSmsSender();
    case 'africasms':
      return new AfricaSmsSender(env.AFRICASMS_API_KEY, env.AFRICASMS_SENDER);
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
          AFRICASMS_API_KEY: config.get('AFRICASMS_API_KEY', { infer: true }),
          AFRICASMS_SENDER: config.get('AFRICASMS_SENDER', { infer: true }),
        }),
    },
  ],
  exports: [SMS_SENDER],
})
export class SmsModule {}
