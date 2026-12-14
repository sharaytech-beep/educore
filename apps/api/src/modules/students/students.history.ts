import { Injectable } from '@nestjs/common';
import type { StudentInput } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentInstitutionId, currentUserId, fromIsoDate } from '../../core/common';
import { AcademicYearsService } from '../institution/academic-years.service';
import { EnrollmentsService } from './enrollments.service';
import { StudentsAudit } from './students.events';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

/** Note portée par les inscriptions créées par l'import : elle permet de les clore en fin d'import. */
export const HISTORY_ENROLLMENT_NOTE = 'Import d’une promotion (historique).';

export interface HistoryStudentRow {
  matricule: string;
  student: StudentInput;
}

export interface HistoryStudentsResult {
  /** Matricule → identifiant de l'étudiant inscrit dans la classe. */
  ids: Record<string, string>;
  created: number;
  enrolled: number;
  skipped: { matricule: string; reason: string }[];
}

/**
 * Étudiants d'une promotion passée (import d'une promotion, docs/modules/24-import-promotions.md) : dossiers retrouvés
 * par matricule ou créés avec leur matricule d'origine, inscrits dans la classe de l'année. Ces inscriptions ne
 * publient pas l'événement « inscription créée » : pas de facture de scolarité ni de notification pour une année
 * passée. Elles restent actives le temps des délibérations, puis sont closes (`complete`).
 */
@Injectable()
export class StudentsHistoryService {
  constructor(
    private readonly repository: StudentsRepository,
    private readonly students: StudentsService,
    private readonly enrollments: EnrollmentsService,
    private readonly years: AcademicYearsService,
    private readonly audit: AuditService,
  ) {}

  async importClass(
    input: { academicYearId: string; programId: string; levelId: string; classId: string },
    rows: HistoryStudentRow[],
    type: 'first' | 're_enrollment',
  ): Promise<HistoryStudentsResult> {
    const placement = await this.enrollments.placement(input);
    const year = await this.years.get(input.academicYearId);
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    const result: HistoryStudentsResult = { ids: {}, created: 0, enrolled: 0, skipped: [] };

    await this.repository.tx(async (tx) => {
      const found = new Map(
        (
          await this.repository.findByMatricules(
            tx,
            rows.map((r) => r.matricule),
          )
        ).map((s) => [s.matricule.toUpperCase(), s]),
      );
      const ids = new Map<string, string>();
      for (const row of rows) {
        const key = row.matricule.toUpperCase();
        let student = found.get(key) ?? null;
        if (!student) {
          const created = await this.students.createHistorical(
            tx,
            row.student,
            row.matricule,
            placement,
          );
          student = { id: created.id, matricule: row.matricule, status: created.status };
          result.created++;
        } else if (student.status === 'pending' || student.status === 'dropped_out') {
          await this.repository.changeStatus(tx, {
            institutionId,
            studentId: student.id,
            from: student.status,
            to: 'active',
            reason: 'Import d’une promotion passée.',
            actorUserId: actor,
          });
        } else if (student.status !== 'active') {
          result.skipped.push({
            matricule: row.matricule,
            reason:
              'Dossier clos (diplômé, exclu ou transféré) : ses notes de cette année ne sont pas importées.',
          });
          continue;
        }
        ids.set(row.matricule, student.id);
      }

      const already = new Set(
        (await this.repository.classEnrollmentsOf(tx, input.classId, [...ids.values()])).map(
          (e) => e.studentId,
        ),
      );
      for (const [matricule, studentId] of ids) {
        result.ids[matricule] = studentId;
        if (already.has(studentId)) continue;
        const other = await this.repository.activeEnrollment(studentId, input.academicYearId, tx);
        if (other) {
          delete result.ids[matricule];
          result.skipped.push({
            matricule,
            reason: 'Déjà inscrit dans une autre classe cette année-là.',
          });
          continue;
        }
        await this.repository.createEnrollment(tx, {
          institutionId,
          studentId,
          ...placement,
          type,
          isSecondary: false,
          enrolledOn: fromIsoDate(year.startDate),
          previousId: (await this.repository.latestEnrollment(studentId, tx))?.id ?? null,
          notes: HISTORY_ENROLLMENT_NOTE,
          createdById: actor,
        });
        result.enrolled++;
      }
      await this.audit.log(
        {
          action: StudentsAudit.enrolled,
          entity: 'class',
          entityId: input.classId,
          after: {
            source: 'history_import',
            academicYearId: input.academicYearId,
            created: result.created,
            enrolled: result.enrolled,
            skipped: result.skipped.length,
          },
        },
        tx,
      );
    });
    return result;
  }

  /** Fin de l'import d'une classe : ses inscriptions historiques sont closes (année terminée). */
  async complete(classId: string): Promise<number> {
    return this.repository.tx(async (tx) => {
      const done = await this.repository.completeImportedEnrollments(
        tx,
        classId,
        HISTORY_ENROLLMENT_NOTE,
        currentUserId(),
      );
      return done.count;
    });
  }
}
