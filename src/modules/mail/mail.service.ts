import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { maskEmail } from '../../common/crypto';
import type { EnvVars } from '../../config/env.validation';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Outgoing email. With SMTP_URL set, messages go out over SMTP (any provider: SES,
 * SendGrid, Postmark, Mailgun, Gmail with an app password, or Mailpit locally).
 * Without it, messages are only logged, so development works with no mail server.
 */
@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;
  private readonly isProduction: boolean;

  constructor(config: ConfigService<EnvVars, true>) {
    const url = config.get('SMTP_URL', { infer: true });
    this.transport = url ? nodemailer.createTransport(url) : null;
    this.from = config.get('MAIL_FROM', { infer: true });
    this.isProduction =
      config.get('NODE_ENV', { infer: true }) === 'production';
  }

  onModuleInit(): void {
    if (this.transport) return;
    const msg =
      'SMTP_URL is not set: password-reset and verification emails are logged, not delivered';
    if (this.isProduction) this.logger.warn(msg);
    else this.logger.log(msg);
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transport) {
      this.logger.log({
        msg: 'email not delivered (SMTP_URL not set)',
        to: maskEmail(message.to),
        subject: message.subject,
        // Development convenience: the link is in the log. Never in production, where
        // it would put a live single-use token into the log pipeline.
        ...(this.isProduction ? {} : { body: message.text }),
      });
      return;
    }
    await this.transport.sendMail({ from: this.from, ...message });
    this.logger.log({
      msg: 'email sent',
      to: maskEmail(message.to),
      subject: message.subject,
    });
  }

  onModuleDestroy(): void {
    this.transport?.close();
  }
}
