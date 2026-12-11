import { Inject, Injectable, Logger } from '@nestjs/common';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@educore/validation';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { MailService } from '../../core/mail/mail.service';
import { message } from '../../core/mail/templates';
import { SettingsService } from '../institution/settings.service';

/** E-mails au candidat à chaque étape visible de son dossier. Un échec d'envoi n'interrompt jamais l'action. */
@Injectable()
export class AdmissionsNotifier {
  private readonly logger = new Logger(AdmissionsNotifier.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly mail: MailService,
    private readonly settings: SettingsService,
  ) {}

  async statusChanged(
    application: { email: string; firstName: string; number: string | null },
    status: ApplicationStatus,
    reason: string | null,
  ): Promise<void> {
    try {
      const institution = await this.settings.get();
      const url = `${this.env.APP_URL}/candidater/${institution.slug}`;
      const subject = `${institution.name} — votre candidature : ${APPLICATION_STATUS_LABELS[status].toLowerCase()}`;
      await this.mail.send(
        message(
          application.email,
          subject,
          [
            `Bonjour ${application.firstName},`,
            `Le statut de votre dossier${application.number ? ` n° ${application.number}` : ''} est désormais : ${APPLICATION_STATUS_LABELS[status]}.`,
            ...(reason ? [`Message de l’établissement : ${reason}`] : []),
          ],
          { label: 'Voir mon dossier', url },
        ),
      );
    } catch (error) {
      this.logger.warn(`Notification de candidature non envoyée : ${(error as Error).message}`);
    }
  }
}
