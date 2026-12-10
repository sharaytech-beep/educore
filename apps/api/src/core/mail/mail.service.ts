import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Envoi d'e-mails par SMTP (Mailpit en développement : http://localhost:8025).
 * Envoi direct pour l'instant ; il passera par la file BullMQ « notifications » au module 16.
 * Lève une erreur si l'envoi échoue : l'appelant décide s'il la signale ou non.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Transporter;

  constructor(@Inject(ENV) private readonly env: Env) {}

  async send(message: MailMessage): Promise<void> {
    this.transporter ??= createTransport({
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
      secure: this.env.SMTP_PORT === 465,
      auth: this.env.SMTP_USER
        ? { user: this.env.SMTP_USER, pass: this.env.SMTP_PASSWORD }
        : undefined,
    });
    await this.transporter.sendMail({ from: this.env.MAIL_FROM, ...message });
    this.logger.log(`E-mail « ${message.subject} » envoyé.`);
  }
}
