import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnvironment } from '../config/env.validation';
import { ResendMailSender } from './resend.sender';

/*
 * Sending e-mails (ADR-082), behind one interface like the SMS: "resend"
 * sends for real, "console" writes them in the API logs (development, or a
 * server not yet set up: an alert holds no secret).
 */

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** What a log may show instead of the text: the secret phrase hidden. */
  logText?: string;
}

export interface MailSender {
  /** Resolves once the provider accepted the e-mail. */
  send(message: MailMessage): Promise<void>;
}

export const MAIL_SENDER = Symbol('MAIL_SENDER');

/** Writes the e-mail in the API logs instead of sending it. */
export class ConsoleMailSender implements MailSender {
  private readonly logger = new Logger('Mail');

  send(message: MailMessage): Promise<void> {
    this.logger.log(
      `To ${message.to}: ${message.subject}\n${message.logText ?? message.text}`,
    );
    return Promise.resolve();
  }
}

/** The sender MAIL_PROVIDER names. */
export function createMailSender(
  env: Pick<AppEnvironment, 'MAIL_PROVIDER' | 'RESEND_API_KEY' | 'MAIL_FROM'>,
): MailSender {
  switch (env.MAIL_PROVIDER) {
    case 'console':
      return new ConsoleMailSender();
    case 'resend':
      return new ResendMailSender(env.RESEND_API_KEY, env.MAIL_FROM);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: MAIL_SENDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnvironment, true>): MailSender =>
        createMailSender({
          MAIL_PROVIDER: config.get('MAIL_PROVIDER', { infer: true }),
          RESEND_API_KEY: config.get('RESEND_API_KEY', { infer: true }),
          MAIL_FROM: config.get('MAIL_FROM', { infer: true }),
        }),
    },
  ],
  exports: [MAIL_SENDER],
})
export class MailModule {}
