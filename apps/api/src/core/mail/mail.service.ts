import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';

export interface MailMessage {
  to: string | { name: string; address: string };
  subject: string;
  text: string;
  html: string;
  /** Pièces jointes ; `cid` : image intégrée au corps HTML (logo). */
  attachments?: { filename: string; content: Buffer; cid?: string; contentType?: string }[];
}

/**
 * Envoi d'e-mails par SMTP (Mailpit en développement : http://localhost:8025).
 * Envoi direct : appelé par la file d'envoi du module 16 (notifications) et pour les e-mails de compte
 * (mot de passe, vérification, invitation), qui partent aussitôt.
 * Lève une erreur si l'envoi échoue : l'appelant décide s'il la signale ou non.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Transporter;

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Renvoie l'identifiant du message attribué par le serveur SMTP. */
  async send(message: MailMessage): Promise<string | null> {
    this.transporter ??= createTransport({
      host: this.env.SMTP_HOST,
      port: this.env.SMTP_PORT,
      secure: this.env.SMTP_PORT === 465,
      auth: this.env.SMTP_USER
        ? { user: this.env.SMTP_USER, pass: this.env.SMTP_PASSWORD }
        : undefined,
    });
    const info = (await this.transporter.sendMail({ from: this.env.MAIL_FROM, ...message })) as {
      messageId?: string;
    };
    this.logger.log(`E-mail « ${message.subject} » envoyé.`);
    return info.messageId ?? null;
  }
}
