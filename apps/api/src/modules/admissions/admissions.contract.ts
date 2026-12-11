import { Injectable } from '@nestjs/common';
import type { TenantTransactionClient } from '@educore/database';
import { AdmissionsRepository } from './admissions.repository';

/**
 * Contrat public du module 06 pour les autres modules (CLAUDE.md §4 : jamais son repository directement).
 * Le module 07 l'utilise pour relier la candidature à l'étudiant créé à partir de `admission.accepted`.
 */
@Injectable()
export class AdmissionsContract {
  constructor(private readonly repository: AdmissionsRepository) {}

  /** Relie la candidature à l'étudiant créé (une seule fois), dans la transaction de l'abonné. */
  async linkStudent(
    tx: TenantTransactionClient,
    applicationId: string,
    studentId: string,
  ): Promise<void> {
    await this.repository.linkStudent(tx, applicationId, studentId);
  }
}
