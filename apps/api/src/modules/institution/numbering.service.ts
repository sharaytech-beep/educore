import { Injectable } from '@nestjs/common';
import type { NumberingSequence, TenantTransactionClient } from '@educore/database';
import {
  DEFAULT_NUMBERING,
  NUMBERING_TYPES,
  NUMBERING_TYPE_LABELS,
  formatNumber,
  numberingPeriodKey,
  yearInTimeZone,
  type NumberingType,
} from '@educore/shared';
import type { NumberingSequenceDto, NumberingSequenceInput } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { AcademicYearsRepository } from './academic-years.repository';
import { AcademicYearsService } from './academic-years.service';
import { currentInstitutionId, currentUserId, notFound } from './common';
import { InstitutionEvents } from './institution.events';
import { NumberingRepository } from './numbering.repository';
import { SettingsRepository } from './settings.repository';

type SequenceSettings = Pick<NumberingSequence, 'prefix' | 'format' | 'reset'>;

export interface NextNumberOptions {
  /** Transaction de l'opération qui consomme le numéro : en cas d'annulation, le numéro n'est pas perdu. */
  client?: TenantTransactionClient;
  /** Année académique concernée (sinon : année choisie dans le header, puis année courante). */
  academicYearId?: string | null;
  /** Date de référence (sinon : maintenant). */
  at?: Date;
}

/**
 * Numérotation des matricules, factures, reçus et documents (contrat public du module, utilisé par les modules
 * 06, 07, 08, 14 et 15). Sans doublon possible en accès concurrent (compteur verrouillé par PostgreSQL).
 */
@Injectable()
export class NumberingService {
  constructor(
    private readonly repository: NumberingRepository,
    private readonly settings: SettingsRepository,
    private readonly years: AcademicYearsService,
    private readonly yearsRepository: AcademicYearsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Attribue le prochain numéro de `type` dans l'établissement courant. */
  async next(type: NumberingType, options: NextNumberOptions = {}): Promise<string> {
    const institutionId = currentInstitutionId();
    const run = async (tx: TenantTransactionClient) => {
      const sequence = await this.repository.ensure(
        tx,
        institutionId,
        type,
        DEFAULT_NUMBERING[type],
      );
      const { year, academicYear } = await this.period(institutionId, sequence, options, tx);
      const key = numberingPeriodKey(sequence.reset, year, academicYear?.id);
      const value = await this.repository.increment(tx, institutionId, sequence.id, key);
      return formatNumber(sequence.format, {
        prefix: sequence.prefix,
        seq: value,
        year,
        academicYear: academicYear?.name,
      });
    };
    return options.client ? run(options.client) : this.repository.tx(run);
  }

  /** Séquences de l'établissement (paramétrées ou par défaut), avec un aperçu du prochain numéro. */
  async list(): Promise<NumberingSequenceDto[]> {
    const institutionId = currentInstitutionId();
    const rows = await this.repository.list();
    return Promise.all(
      NUMBERING_TYPES.map(async (type) => {
        const row = rows.find((r) => r.type === type);
        return this.describe(institutionId, type, row ?? null);
      }),
    );
  }

  async configure(
    type: NumberingType,
    input: NumberingSequenceInput,
  ): Promise<NumberingSequenceDto> {
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(type);
    const row = await this.repository.upsert(institutionId, type, input, currentUserId());
    await this.audit.log({
      action: InstitutionEvents.numberingUpdated,
      entity: 'numbering_sequence',
      entityId: row.id,
      before: before ? { prefix: before.prefix, format: before.format, reset: before.reset } : null,
      after: { type, ...input },
    });
    return this.describe(institutionId, type, row);
  }

  private async describe(
    institutionId: string,
    type: NumberingType,
    row: NumberingSequence | null,
  ): Promise<NumberingSequenceDto> {
    const settings: SequenceSettings = row ?? DEFAULT_NUMBERING[type];
    const { year, academicYear } = await this.period(institutionId, settings, {});
    const currentValue = row
      ? await this.repository.counterValue(
          row.id,
          numberingPeriodKey(row.reset, year, academicYear?.id),
        )
      : 0;
    return {
      type,
      label: NUMBERING_TYPE_LABELS[type],
      configured: row !== null,
      prefix: settings.prefix,
      format: settings.format,
      reset: settings.reset,
      currentValue,
      preview: formatNumber(settings.format, {
        prefix: settings.prefix,
        seq: currentValue + 1,
        year,
        academicYear: academicYear?.name ?? '',
      }),
    };
  }

  /** Année civile (fuseau de l'établissement) et année académique utiles au format et au compteur. */
  private async period(
    institutionId: string,
    sequence: SequenceSettings,
    options: NextNumberOptions,
    client?: TenantTransactionClient,
  ) {
    const timezone = await this.settings.timezone(institutionId, client);
    const year = yearInTimeZone(options.at ?? new Date(), timezone);
    const needsAcademicYear =
      sequence.reset === 'academic_year' || sequence.format.includes('{AY}');
    if (!needsAcademicYear) return { year, academicYear: null };

    const academicYear = options.academicYearId
      ? await this.yearsRepository.findPlain(options.academicYearId, client)
      : await this.years.resolveActive(client);
    if (options.academicYearId && !academicYear) throw notFound('Année académique introuvable.');
    // Remise à zéro par année académique : {YY}/{YYYY} désignent l'année de début de l'année académique (2026-2027
    // → 26), sinon deux années académiques commencées la même année civile produiraient les mêmes numéros.
    if (academicYear && sequence.reset === 'academic_year') {
      return { year: academicYear.startDate.getUTCFullYear(), academicYear };
    }
    return { year, academicYear };
  }
}
