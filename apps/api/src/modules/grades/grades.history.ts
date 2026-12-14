import { Injectable } from '@nestjs/common';
import type { GradingConfig } from '@educore/shared';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
} from '../../core/common';
import { StructureService } from '../academics/structure.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsService } from '../students/students.service';
import { GradesAudit as A } from './grades.permissions';
import { GradesRepository } from './grades.repository';
import { GradesService } from './grades.service';

/** Note d'un fichier historique : nombre (texte, point décimal) ou absent (compte 0). */
export type HistoryMark = string | 'ABS';

export interface HistoryAssessmentInput {
  /** Matière (EC) ou UE ciblée. */
  subjectId?: string;
  teachingUnitId?: string;
  /** Composante de la règle (ex. « ef » pour une matière, « es » pour une UE). */
  component: string;
  /** Évaluation de la session de rattrapage. */
  retake: boolean;
  title: string;
  grades: { studentId: string; mark: HistoryMark }[];
}

/**
 * Notes d'une promotion passée (import d'une promotion, docs/modules/24-import-promotions.md, D-100) : évaluations
 * créées directement validées et verrouillées, sans passer par la saisie de l'enseignant affecté (D-51), puisque les
 * notes ont déjà été arrêtées par l'école. Réservé au service d'import (permission deliberations.history.import) ;
 * chaque évaluation est tracée dans le journal d'audit (action « import »). Aucun événement « notes validées » : ces
 * notes anciennes ne déclenchent pas de notification aux étudiants.
 */
@Injectable()
export class GradesHistoryService {
  constructor(
    private readonly repository: GradesRepository,
    private readonly grades: GradesService,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
  ) {}

  /** Barème numérique actif dont la note maximale est celle de la règle (20 en général). */
  async scaleFor(max: number): Promise<string> {
    const scale = (await this.grades.listScales()).find(
      (s) => s.kind === 'numeric' && !s.isPercent && s.max !== null && Number(s.max) === max,
    );
    if (!scale) {
      throw conflict(
        'NO_GRADE_SCALE',
        `Aucun barème sur ${max} : créez-le d’abord (Notes → Barèmes).`,
      );
    }
    return scale.id;
  }

  /**
   * Enregistre les notes d'une classe : évaluations validées (session de rattrapage créée pour l'année si besoin),
   * notes verrouillées, puis moyennes de matière et notes d'UE recalculées par le moteur.
   */
  async importClass(classId: string, items: HistoryAssessmentInput[]): Promise<number> {
    const klass = await this.structure.getClass(classId);
    const year = await this.years.get(klass.academicYearId);
    if (year.status === 'closed') {
      throw conflict(
        'YEAR_CLOSED',
        `L’année ${year.name} est clôturée : rouvrez-la le temps de l’import.`,
      );
    }
    const rule = await this.grades.ruleFor(klass);
    if (!rule) {
      throw conflict('NO_GRADING_RULE', 'Aucune règle de calcul ne s’applique à cette formation.');
    }
    const config = rule.config as GradingConfig;
    const roster = new Set((await this.students.classRoster(classId)).map((s) => s.id));
    for (const item of items) {
      const level = item.teachingUnitId ? 'unit' : 'subject';
      if (
        !config.assessments.some(
          (c) => c.key === item.component && (c.level ?? 'subject') === level,
        )
      ) {
        throw conflict(
          'UNKNOWN_COMPONENT',
          `Composante « ${item.component} » absente de la règle « ${rule.name} ».`,
        );
      }
      if (item.teachingUnitId) await this.grades.classUnit(klass, item.teachingUnitId);
      else if (!item.subjectId) throw notFound('Matière ou UE manquante.');
      for (const g of item.grades) {
        if (!roster.has(g.studentId)) throw notFound('Étudiant absent de la classe.');
      }
    }
    const gradeScaleId = await this.scaleFor(config.scale.max);
    const institutionId = currentInstitutionId();
    const userId = currentUserId();
    const now = new Date();

    await this.repository.tx(async (tx) => {
      let retakeSessionId: string | null = null;
      if (items.some((i) => i.retake)) {
        const session = await this.repository.createExamSession(tx, {
          institutionId,
          academicYearId: klass.academicYearId,
          academicPeriodId: null,
          name: `Rattrapage ${klass.name} (import)`,
          kind: 'retake',
          startDate: fromIsoDate(year.startDate),
          endDate: fromIsoDate(year.endDate),
          excludeUnpaid: false,
          status: 'closed',
          createdById: userId,
        });
        retakeSessionId = session.id;
      }
      for (const item of items) {
        const created = await this.repository.createAssessment(tx, {
          institutionId,
          academicYearId: klass.academicYearId,
          academicPeriodId: null,
          classId: klass.id,
          subjectId: item.subjectId ?? null,
          teachingUnitId: item.teachingUnitId ?? null,
          examSessionId: item.retake ? retakeSessionId : null,
          title: item.title,
          type: item.retake || item.teachingUnitId ? 'exam' : 'continuous',
          component: item.component,
          gradeScaleId,
          coefficient: '1',
          status: 'validated',
          validatedAt: now,
          validatedById: userId,
          notes: 'Notes importées depuis le fichier de l’établissement.',
          createdById: userId,
        });
        for (const g of item.grades) {
          await this.repository.upsertGrade(
            tx,
            { assessmentId: created.id, studentId: g.studentId },
            g.mark === 'ABS'
              ? { state: 'absent', value: null, levelCode: null, comment: null }
              : { state: 'graded', value: g.mark, levelCode: null, comment: null },
            institutionId,
            userId,
          );
        }
        await this.repository.lockGrades(tx, created.id, now);
        await this.audit.log(
          {
            action: A.assessmentImported,
            entity: 'assessment',
            entityId: created.id,
            after: {
              classId,
              title: item.title,
              component: item.component,
              retake: item.retake,
              grades: item.grades.length,
            },
          },
          tx,
        );
      }
    });

    for (const subjectId of new Set(items.flatMap((i) => (i.subjectId ? [i.subjectId] : [])))) {
      await this.grades.recompute(classId, subjectId);
    }
    for (const unitId of new Set(
      items.flatMap((i) => (i.teachingUnitId ? [i.teachingUnitId] : [])),
    )) {
      await this.grades.recomputeUnit(classId, unitId);
    }
    return items.length;
  }
}
