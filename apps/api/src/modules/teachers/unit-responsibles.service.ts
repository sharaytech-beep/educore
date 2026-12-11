import { Injectable } from '@nestjs/common';
import type { UnitResponsibleDto, UnitResponsibleInput } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { conflict, currentInstitutionId, currentUserId, notFound } from '../../core/common';
import { CurriculaService } from '../academics/curricula.service';
import { StructureService } from '../academics/structure.service';
import { TeachersAudit as A } from './teachers.permissions';
import { TeachersRepository } from './teachers.repository';

/**
 * Responsables d'UE par classe (D-52) : l'enseignant désigné saisit les évaluations d'UE (examen d'UE, rattrapage
 * d'UE). Les UE sont celles de la maquette de la classe (module 04).
 */
@Injectable()
export class UnitResponsiblesService {
  constructor(
    private readonly repository: TeachersRepository,
    private readonly structure: StructureService,
    private readonly curricula: CurriculaService,
    private readonly audit: AuditService,
  ) {}

  async list(classId: string): Promise<UnitResponsibleDto[]> {
    const klass = await this.structure.getClass(classId);
    const structure = await this.curricula.classStructure(klass);
    if (!structure) return [];
    const [rows, assignments] = await Promise.all([
      this.repository.unitResponsibles(classId),
      this.repository.classAssignmentsWithTeacher(classId),
    ]);
    const byUnit = new Map(rows.map((r) => [r.teachingUnitId, r.teacherId]));
    const names = await this.repository.teacherNames([
      ...rows.map((r) => r.teacherId),
      ...assignments.map((a) => a.teacherId),
    ]);
    return structure.periods.flatMap((p) =>
      p.units.map((u) => {
        const subjectIds = new Set(u.subjects.map((s) => s.subjectId));
        const candidates = [
          ...new Set(
            assignments.filter((a) => subjectIds.has(a.subjectId)).map((a) => a.teacherId),
          ),
        ].map((id) => ({ id, name: names.get(id) ?? '—' }));
        const teacherId = byUnit.get(u.id) ?? null;
        return {
          classId,
          teachingUnitId: u.id,
          unitCode: u.code,
          unitName: u.name,
          periodIndex: p.index,
          periodLabel: p.label,
          credits: u.credits,
          teacherId,
          teacherName: teacherId ? (names.get(teacherId) ?? null) : null,
          candidates,
        };
      }),
    );
  }

  /** Désigne (ou retire, `teacherId: null`) le responsable d'une UE de la maquette de la classe. */
  async set(input: UnitResponsibleInput): Promise<UnitResponsibleDto[]> {
    const klass = await this.structure.getClass(input.classId);
    const structure = await this.curricula.classStructure(klass);
    const unit = structure?.periods
      .flatMap((p) => p.units)
      .find((u) => u.id === input.teachingUnitId);
    if (!unit) throw notFound('UE introuvable dans la maquette de cette classe.');
    if (input.teacherId) {
      const teacher = await this.repository.findTeacherBasic(input.teacherId);
      if (!teacher) throw notFound('Enseignant introuvable.');
      if (teacher.archivedAt) throw conflict('TEACHER_ARCHIVED', 'Cet enseignant est archivé.');
    }
    const before = await this.repository.findUnitResponsible(input.classId, input.teachingUnitId);
    await this.repository.tx(async (tx) => {
      if (input.teacherId) {
        await tx.unitResponsible.upsert({
          where: {
            classId_teachingUnitId: {
              classId: input.classId,
              teachingUnitId: input.teachingUnitId,
            },
          },
          create: {
            institutionId: currentInstitutionId(),
            classId: input.classId,
            teachingUnitId: input.teachingUnitId,
            teacherId: input.teacherId,
            createdById: currentUserId(),
          },
          update: { teacherId: input.teacherId, updatedById: currentUserId() },
        });
      } else if (before) {
        await tx.unitResponsible.delete({ where: { id: before.id } });
      }
      await this.audit.log(
        {
          action: A.unitResponsibleSet,
          entity: 'unit_responsible',
          entityId: before?.id ?? null,
          before: before ? { teacherId: before.teacherId } : null,
          after: {
            classId: input.classId,
            teachingUnitId: input.teachingUnitId,
            unit: `${unit.code} — ${unit.name}`,
            teacherId: input.teacherId,
          },
        },
        tx,
      );
    });
    return this.list(input.classId);
  }
}
