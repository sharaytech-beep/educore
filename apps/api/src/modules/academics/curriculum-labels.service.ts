import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  CurriculumLabelChangeDto,
  CurriculumLabelsImportInput,
  CurriculumLabelsResultDto,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentUserId } from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { buildXlsx } from '../../core/export/xlsx';
import { readWorkbook } from '../../core/export/xlsx-read';
import type { UploadedImage } from '../../core/storage/storage.service';
import {
  AcademicsDomainEvents,
  AcademicsEvents,
  type LabelsRenamedPayload,
} from './academics.events';
import { CurriculaRepository } from './curricula.repository';
import {
  isPlaceholder,
  labelSheetRows,
  planLabels,
  readLabelRows,
  suggestUnitCode,
  type LabelTarget,
} from './curriculum-labels';
import { StructureService } from './structure.service';

const MAX_BYTES = 5 * 1024 * 1024;

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

/**
 * Intitulés des UE et des matières d'une formation (D-102), toutes années confondues : fichier Excel à compléter,
 * puis import « code → intitulé ». Corrige les maquettes, les fiches du catalogue qui ne portaient que leur code et,
 * par l'événement `academics.labels_renamed`, les intitulés recopiés dans les délibérations. Seuls les intitulés
 * changent : c'est permis aussi sur une année clôturée (aucune note, aucun calcul n'est touché).
 */
@Injectable()
export class CurriculumLabelsService {
  constructor(
    private readonly repository: CurriculaRepository,
    private readonly structure: StructureService,
    private readonly audit: AuditService,
    private readonly events: DomainEventsService,
  ) {}

  private async targets(programId: string): Promise<LabelTarget[]> {
    await this.structure.program(programId);
    const units = await this.repository.programLabelTargets(programId);
    return units.flatMap((u) => {
      const place = {
        levelRank: u.level.rank,
        levelName: u.level.name,
        periodIndex: u.periodIndex,
        unitCode: u.code,
      };
      return [
        {
          kind: 'unit' as const,
          id: u.id,
          code: u.code,
          name: u.name,
          sortOrder: u.sortOrder,
          curriculumId: u.curriculumId,
          suggestedCode: suggestUnitCode(
            u.code,
            u.subjects.map((s) => s.code),
          ),
          ...place,
        },
        ...u.subjects.map((s) => ({
          kind: 'subject' as const,
          id: s.id,
          code: s.code,
          name: s.name,
          sortOrder: s.sortOrder,
          catalogue: s.subject,
          curriculumId: u.curriculumId,
          ...place,
        })),
      ];
    });
  }

  /** Fichier à compléter : une ligne par code de la formation, intitulé vide s'il n'est pas encore connu. */
  async template(programId: string): Promise<{ fileName: string; buffer: Buffer }> {
    const program = await this.structure.program(programId);
    const rows = labelSheetRows(await this.targets(programId));
    const buffer = await buildXlsx(
      'Intitulés',
      [
        { header: 'Type', width: 10, value: (r) => r.kind },
        { header: 'Niveau', width: 18, value: (r) => r.level },
        { header: 'Semestre', width: 10, value: (r) => r.period },
        { header: 'UE', width: 12, value: (r) => r.unitCode },
        { header: 'Code', width: 14, value: (r) => r.code },
        { header: 'Nouveau code', width: 14, value: (r) => r.newCode },
        { header: 'Intitulé', width: 70, value: (r) => r.name },
      ],
      rows,
    );
    return { fileName: `intitules-${program.code}`, buffer };
  }

  /** Aperçu (`apply` faux) ou enregistrement des intitulés du fichier. */
  async import(
    programId: string,
    upload: UploadedImage | undefined,
    input: CurriculumLabelsImportInput,
  ): Promise<CurriculumLabelsResultDto> {
    if (!upload || upload.buffer.length === 0) throw bad('Choisissez un fichier Excel (.xlsx).');
    if (upload.buffer.length > MAX_BYTES) throw bad('Le fichier ne doit pas dépasser 5 Mo.');
    const targets = await this.targets(programId);
    const sheets = await readWorkbook(upload.buffer);
    const labels = sheets.map((s) => readLabelRows(s.rows)).find((m) => m !== null);
    if (!labels) {
      throw bad(
        'Colonnes « Code » et « Intitulé » introuvables : utilisez le fichier téléchargé depuis EDUCORE.',
      );
    }
    if (labels.size === 0) throw bad('Aucun intitulé rempli dans le fichier.');
    const plan = planLabels(targets, labels);
    if (plan.invalidCodes.length > 0) {
      throw bad(
        `Nouveaux codes invalides (20 caractères au plus : lettres, chiffres, points, tirets) : ${plan.invalidCodes.join(', ')}.`,
      );
    }
    // Un code d'UE reste unique dans chaque maquette après les changements.
    const finalCodes = new Map<string, string>();
    const renamedCode = new Map(
      plan.changes.filter((c) => c.code).map((c) => [c.target.id, c.code!.after]),
    );
    for (const t of targets.filter((x) => x.kind === 'unit')) {
      const k = `${t.curriculumId}:${(renamedCode.get(t.id) ?? t.code).toUpperCase()}`;
      const other = finalCodes.get(k);
      if (other) {
        throw new ApiException(
          HttpStatus.CONFLICT,
          'CODE_TAKEN',
          `Deux UE d’une même maquette auraient le code ${renamedCode.get(t.id) ?? t.code} (${other} et ${t.code}).`,
        );
      }
      finalCodes.set(k, t.code);
    }

    // Aperçu : une ligne par code (le même code sur plusieurs années n'est montré qu'une fois).
    const grouped = new Map<string, CurriculumLabelChangeDto>();
    for (const c of plan.changes) {
      const k = `${c.target.kind}:${c.target.code.toUpperCase()}:${c.after}:${c.code?.after ?? ''}`;
      const existing = grouped.get(k);
      if (existing) {
        existing.occurrences++;
        continue;
      }
      grouped.set(k, {
        kind: c.target.kind,
        code: c.target.code,
        level: c.target.levelName,
        periodIndex: c.target.periodIndex,
        before: c.before,
        after: c.after,
        codeAfter: c.code?.after ?? null,
        occurrences: 1,
      });
    }
    const renamed = new Set(plan.changes.map((c) => c.target.id));
    const stillUnnamed = targets.filter((t) => !renamed.has(t.id) && isPlaceholder(t)).length;
    const result: CurriculumLabelsResultDto = {
      applied: false,
      changes: [...grouped.values()],
      catalogueRenamed: plan.catalogue.length,
      unchanged: plan.unchanged,
      unknownCodes: plan.unknownCodes,
      stillUnnamed,
    };
    if (!input.apply || (plan.changes.length === 0 && plan.catalogue.length === 0)) return result;

    const units = plan.changes.filter((c) => c.target.kind === 'unit');
    const lines = plan.changes.filter((c) => c.target.kind === 'subject');
    const payload: LabelsRenamedPayload = {
      programId,
      units: Object.fromEntries(units.map((c) => [c.target.id, c.after])),
      lines: Object.fromEntries(lines.map((c) => [c.target.id, c.after])),
      unitCodes: Object.fromEntries(
        units.filter((c) => c.code).map((c) => [c.target.id, c.code!.after]),
      ),
    };
    await this.repository.applyLabels(
      {
        units: units.map((c) => ({ id: c.target.id, name: c.after, code: c.code?.after })),
        lines: lines.map((c) => ({ id: c.target.id, name: c.after })),
        subjects: plan.catalogue.map((s) => ({ id: s.id, name: s.after })),
      },
      currentUserId(),
      async (tx) => {
        await this.audit.log(
          {
            action: AcademicsEvents.labelsImported,
            entity: 'program',
            entityId: programId,
            before: Object.fromEntries(plan.changes.map((c) => [c.target.code, c.before])),
            after: {
              labels: Object.fromEntries(plan.changes.map((c) => [c.target.code, c.after])),
              codes: payload.unitCodes,
              units: units.length,
              subjects: lines.length,
              catalogue: plan.catalogue.length,
            },
          },
          tx,
        );
        await this.events.publish(tx, AcademicsDomainEvents.labelsRenamed, payload);
      },
    );
    return { ...result, applied: true };
  }
}
