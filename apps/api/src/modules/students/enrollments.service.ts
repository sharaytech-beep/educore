import { Injectable } from '@nestjs/common';
import type { StudentStatus, TenantTransactionClient } from '@educore/database';
import type {
  BulkReenrollInput,
  ClassDto,
  EnrollmentInput,
  UpdateEnrollmentInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  violatedConstraint,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { StructureService, mismatch } from '../academics/structure.service';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { StudentsAudit, StudentsEvents, type EnrollmentCreatedPayload } from './students.events';
import { StudentsRepository } from './students.repository';
import { todayIso } from './students.util';

/** Placement vérifié d'une inscription : année ouverte, niveau de la formation, classe cohérente. */
export interface Placement {
  academicYearId: string;
  programId: string;
  levelId: string;
  classId: string | null;
  specializationId: string | null;
  campusId: string | null;
}

/** Statuts qui interdisent une nouvelle inscription. */
const NOT_ENROLLABLE: StudentStatus[] = ['excluded', 'transferred'];

const alreadyEnrolled = () =>
  conflict(
    'ALREADY_ENROLLED',
    'Cet étudiant a déjà une inscription active cette année. Pour un double cursus, cochez « inscription secondaire ».',
  );

const enrollmentConflict = (error: unknown) => {
  const constraint = violatedConstraint(error, [
    'student_enrollments_one_active_per_year',
    'student_enrollments_program_unique',
  ]);
  if (constraint === 'student_enrollments_one_active_per_year') return alreadyEnrolled();
  if (constraint === 'student_enrollments_program_unique') {
    return conflict(
      'ALREADY_ENROLLED',
      'Cet étudiant est déjà inscrit dans cette formation cette année.',
    );
  }
  return null;
};

/** Inscriptions annuelles (PRD Module 03) : une seule inscription principale active par étudiant et par année. */
@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly repository: StudentsRepository,
    private readonly structure: StructureService,
    private readonly audit: AuditService,
    private readonly events: DomainEventsService,
  ) {}

  /** Vérifie la cohérence année / formation / niveau / classe / spécialité, et la capacité de la classe. */
  async placement(input: {
    academicYearId: string;
    programId: string;
    levelId: string;
    classId: string | null;
    specializationId?: string | null;
  }): Promise<Placement> {
    await this.structure.writableYear(input.academicYearId);
    const program = await this.structure.program(input.programId);
    if (program.archivedAt) {
      throw conflict('PROGRAM_ARCHIVED', `La formation ${program.name} est archivée.`);
    }
    const level = await this.structure.level(input.levelId);
    if (level.programId !== input.programId) {
      throw mismatch('Ce niveau n’appartient pas à la formation choisie.');
    }
    if (input.specializationId) {
      const spec = await this.structure.specialization(input.specializationId);
      if (spec.programId !== input.programId) {
        throw mismatch('Cette spécialité n’appartient pas à la formation choisie.');
      }
    }
    let klass: ClassDto | null = null;
    if (input.classId) {
      klass = await this.structure.getClass(input.classId);
      if (
        klass.academicYearId !== input.academicYearId ||
        klass.programId !== input.programId ||
        klass.levelId !== input.levelId
      ) {
        throw mismatch(
          'La classe choisie ne correspond pas à l’année, à la formation ou au niveau.',
        );
      }
      if (klass.archivedAt) throw conflict('CLASS_ARCHIVED', 'Cette classe est archivée.');
      if (klass.capacity !== null) {
        const count = await this.repository.countClassEnrollments(klass.id);
        if (count >= klass.capacity) {
          throw conflict(
            'CLASS_FULL',
            `La classe ${klass.name} est complète (${klass.capacity} places).`,
          );
        }
      }
    }
    return {
      academicYearId: input.academicYearId,
      programId: input.programId,
      levelId: input.levelId,
      classId: klass?.id ?? null,
      specializationId: input.specializationId ?? klass?.specializationId ?? null,
      campusId: klass?.campusId ?? null,
    };
  }

  /** Classe unique d'une formation et d'un niveau pour l'année (affectation automatique après une admission). */
  async soleClass(
    academicYearId: string,
    programId: string,
    levelId: string,
  ): Promise<string | null> {
    const classes = await this.structure.listClasses({
      academicYearId,
      programId,
      levelId,
      page: 1,
      pageSize: 2,
      includeArchived: false,
    });
    return classes.data.length === 1 ? classes.data[0]!.id : null;
  }

  /**
   * Crée l'inscription dans la transaction donnée. Changement de filière ou transfert la même année : l'inscription
   * active précédente est close (terminée) et liée. Un dossier en attente devient actif.
   */
  async enrollIn(
    tx: TenantTransactionClient,
    student: { id: string; status: StudentStatus },
    placement: Placement,
    options: {
      type: EnrollmentInput['type'];
      isSecondary: boolean;
      enrolledOn?: string | null;
      notes?: string | null;
      reason?: string;
    },
  ): Promise<string> {
    if (NOT_ENROLLABLE.includes(student.status)) {
      throw conflict(
        'STUDENT_NOT_ENROLLABLE',
        'Ce dossier est clos (exclusion ou transfert) : réintégrez d’abord l’étudiant.',
      );
    }
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    const current = await this.repository.activeEnrollment(
      student.id,
      placement.academicYearId,
      tx,
    );
    let previousId: string | null = null;
    if (options.isSecondary && !current) {
      throw conflict(
        'NO_PRINCIPAL_ENROLLMENT',
        'Une inscription secondaire (double cursus) suppose une inscription principale cette année.',
      );
    }
    if (current && !options.isSecondary) {
      if (options.type === 'program_change' || options.type === 'transfer') {
        await this.repository.updateEnrollment(
          current.id,
          { status: 'completed', updatedById: actor },
          tx,
        );
        previousId = current.id;
      } else {
        throw alreadyEnrolled();
      }
    }
    if (!previousId)
      previousId = (await this.repository.latestEnrollment(student.id, tx))?.id ?? null;
    try {
      const enrollment = await this.repository.createEnrollment(tx, {
        institutionId,
        studentId: student.id,
        ...placement,
        type: options.type,
        isSecondary: options.isSecondary,
        enrolledOn: fromIsoDate(options.enrolledOn ?? todayIso()),
        previousId,
        notes: options.notes ?? null,
        createdById: actor,
      });
      const reactivate =
        student.status === 'pending' ||
        (options.type === 'reinstatement' &&
          (student.status === 'dropped_out' || student.status === 'suspended'));
      if (reactivate) {
        await this.repository.changeStatus(tx, {
          institutionId,
          studentId: student.id,
          from: student.status,
          to: 'active',
          reason: options.reason ?? 'Inscription enregistrée.',
          actorUserId: actor,
        });
      }
      await this.audit.log(
        {
          action: StudentsAudit.enrolled,
          entity: 'student_enrollment',
          entityId: enrollment.id,
          after: {
            studentId: student.id,
            ...placement,
            type: options.type,
            isSecondary: options.isSecondary,
          },
        },
        tx,
      );
      await this.events.publish(tx, StudentsEvents.enrollmentCreated, {
        enrollmentId: enrollment.id,
        studentId: student.id,
        academicYearId: placement.academicYearId,
        programId: placement.programId,
        levelId: placement.levelId,
        type: options.type,
        isSecondary: options.isSecondary,
      } satisfies EnrollmentCreatedPayload);
      return enrollment.id;
    } catch (error) {
      throw enrollmentConflict(error) ?? error;
    }
  }

  async enroll(studentId: string, input: EnrollmentInput): Promise<void> {
    const student = await this.repository.findStudentBasic(studentId);
    if (!student) throw notFound('Étudiant introuvable.');
    const placement = await this.placement(input);
    await this.repository.tx((tx) =>
      this.enrollIn(tx, student, placement, {
        type: input.type,
        isSecondary: input.isSecondary,
        enrolledOn: input.enrolledOn,
        notes: input.notes,
      }),
    );
  }

  /** Étudiant d'une inscription (contrôle de portée avant modification). */
  async studentOf(id: string): Promise<string> {
    const row = await this.repository.findEnrollment(id);
    if (!row) throw notFound('Inscription introuvable.');
    return row.studentId;
  }

  /** Affectation à une classe (ou changement de classe) et notes : la classe doit rester cohérente. */
  async update(id: string, input: UpdateEnrollmentInput): Promise<string> {
    const row = await this.repository.findEnrollment(id);
    if (!row) throw notFound('Inscription introuvable.');
    if (row.status !== 'active') {
      throw conflict('ENROLLMENT_CLOSED', 'Seule une inscription en cours peut être modifiée.');
    }
    let placement: Placement | null = null;
    if (input.classId && input.classId !== row.classId) {
      placement = await this.placement({ ...row, classId: input.classId });
    }
    await this.repository.updateEnrollment(id, {
      ...(placement ? { classId: placement.classId, campusId: placement.campusId } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: StudentsAudit.enrollmentUpdated,
      entity: 'student_enrollment',
      entityId: id,
      before: { classId: row.classId, notes: row.notes },
      after: input,
    });
    return row.studentId;
  }

  async cancel(id: string, reason: string): Promise<string> {
    const row = await this.repository.findEnrollment(id);
    if (!row) throw notFound('Inscription introuvable.');
    if (row.status !== 'active') {
      throw conflict('ENROLLMENT_CLOSED', 'Cette inscription n’est plus en cours.');
    }
    await this.structure.writableYear(row.academicYearId);
    await this.repository.updateEnrollment(id, {
      status: 'cancelled',
      cancelReason: reason,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: StudentsAudit.enrollmentCancelled,
      entity: 'student_enrollment',
      entityId: id,
      before: { status: row.status },
      after: { status: 'cancelled', reason },
    });
    return row.studentId;
  }

  /**
   * Réinscription en masse vers une nouvelle année (manuelle ; le module 13 proposera les passages d'après les
   * délibérations). Tout ou rien : la première erreur annule le lot et indique l'étudiant concerné.
   */
  async bulkReenroll(input: BulkReenrollInput): Promise<{ enrolled: number }> {
    const placements = new Map<string, Placement>();
    for (const item of input.items) {
      const key = `${item.programId}|${item.levelId}|${item.classId}`;
      if (!placements.has(key)) {
        placements.set(
          key,
          await this.placement({ academicYearId: input.academicYearId, ...item }),
        );
      }
    }
    await this.repository.tx(async (tx) => {
      for (const item of input.items) {
        const student = await this.repository.findStudentBasic(item.studentId, tx);
        if (!student) throw notFound('Un des étudiants choisis est introuvable.');
        try {
          await this.enrollIn(
            tx,
            student,
            placements.get(`${item.programId}|${item.levelId}|${item.classId}`)!,
            { type: 're_enrollment', isSecondary: false },
          );
        } catch (error) {
          if (error instanceof ApiException) {
            throw conflict(
              'BULK_REENROLL_FAILED',
              `${student.lastName.toUpperCase()} ${student.firstName} (${student.matricule}) : ${error.message}`,
              { studentId: student.id, code: error.code },
            );
          }
          throw error;
        }
      }
      await this.audit.log(
        {
          action: StudentsAudit.bulkReenrolled,
          entity: 'student_enrollment',
          after: { academicYearId: input.academicYearId, count: input.items.length },
        },
        tx,
      );
    });
    return { enrolled: input.items.length };
  }
}
