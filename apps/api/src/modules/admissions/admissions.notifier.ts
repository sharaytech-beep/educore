import { Inject, Injectable, Logger } from '@nestjs/common';
import { APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@educore/validation';
import { ENV } from '../../core/config/config.module';
import type { Env } from '../../core/config/env';
import { MailService } from '../../core/mail/mail.service';
import { applicationReceivedMail } from '../../core/mail/templates';
import { CommunicationService } from '../communication/communication.service';
import { SettingsService } from '../institution/settings.service';
import { AdmissionsPermissions } from './admissions.permissions';

interface NotifiedApplication {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  number: string | null;
  program?: { name: string } | null;
}

/**
 * Messages du suivi de candidature, par le module 16 : le candidat à chaque étape visible de son dossier
 * (`admissions.application_status`, obligatoire) et les responsables des admissions à chaque dossier soumis
 * (`admissions.application_submitted`). Un échec n'interrompt jamais l'action.
 */
@Injectable()
export class AdmissionsNotifier {
  private readonly logger = new Logger(AdmissionsNotifier.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly communication: CommunicationService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
  ) {}

  /**
   * Demande rapide (formulaire du site) : accusé de réception au candidat, avec le lien pour créer son mot de passe
   * (nouveau compte) ou pour se connecter, et alerte des responsables des admissions.
   */
  async quickReceived(application: NotifiedApplication, setupUrl: string | null): Promise<void> {
    try {
      const institution = await this.settings.get();
      const logo = await this.settings.image('logo').catch(() => null);
      const message = applicationReceivedMail(
        application.email,
        institution.name,
        application.number ?? '',
        setupUrl,
        `${this.env.APP_URL}/candidater/${institution.slug}`,
        {
          firstName: application.firstName,
          program: application.program?.name ?? null,
          logoCid: logo ? 'logo-etablissement' : null,
        },
      );
      if (logo) {
        message.attachments = [
          {
            filename: 'logo',
            content: logo.buffer,
            cid: 'logo-etablissement',
            contentType:
              logo.buffer[0] === 0x89
                ? 'image/png'
                : logo.buffer[0] === 0xff
                  ? 'image/jpeg'
                  : 'image/svg+xml',
          },
        ];
      }
      await this.mail.send(message);
      await this.communication.dispatchNow({
        eventKey: 'admissions.application_submitted',
        recipients: await this.communication.staffWith(AdmissionsPermissions.review),
        values: {
          candidat: `${application.firstName} ${application.lastName.toUpperCase()}`,
          numero: application.number ?? '',
          formation: application.program?.name ?? '',
        },
        link: `/admissions/candidatures/${application.id}`,
        sourceId: application.id,
      });
    } catch (error) {
      this.logger.warn(`Accusé de réception non envoyé : ${(error as Error).message}`);
    }
  }

  async statusChanged(
    application: NotifiedApplication,
    status: ApplicationStatus,
    reason: string | null,
  ): Promise<void> {
    try {
      const institution = await this.settings.get();
      const url = `${this.env.APP_URL}/candidater/${institution.slug}`;
      await this.communication.dispatchNow({
        eventKey: 'admissions.application_status',
        recipients: [
          {
            firstName: application.firstName,
            lastName: application.lastName,
            email: application.email,
          },
        ],
        values: {
          numero: application.number ?? '',
          statut: APPLICATION_STATUS_LABELS[status],
          message: reason ? `Message de l’établissement : ${reason}` : '',
          lien: url,
        },
        link: `/candidater/${institution.slug}`,
        sourceId: application.id,
      });
      if (status === 'submitted') {
        await this.communication.dispatchNow({
          eventKey: 'admissions.application_submitted',
          recipients: await this.communication.staffWith(AdmissionsPermissions.review),
          values: {
            candidat: `${application.firstName} ${application.lastName.toUpperCase()}`,
            numero: application.number ?? '',
            formation: application.program?.name ?? '',
          },
          link: `/admissions/candidatures/${application.id}`,
          sourceId: application.id,
        });
      }
    } catch (error) {
      this.logger.warn(`Notification de candidature non envoyée : ${(error as Error).message}`);
    }
  }
}
