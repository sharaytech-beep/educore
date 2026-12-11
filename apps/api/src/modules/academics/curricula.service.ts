import { HttpStatus, Injectable } from '@nestjs/common';
import type { CurriculumSubject, Prisma, TeachingUnit } from '@educore/database';
import type { GradingPeriod } from '@educore/shared';
import {
  periodLabel,
  type CurriculumDetail,
  type CurriculumInput,
  type CurriculumListQuery,
  type CurriculumSubjectDto,
  type CurriculumSubjectInput,
  type CurriculumSummary,
  type DuplicateCurriculumInput,
  type PaginatedResult,
  type PeriodKind,
  type TeachingUnitDto,
  type TeachingUnitInput,
  type UpdateCurriculumInput,
  type UpdateCurriculumSubjectInput,
  type UpdateTeachingUnitInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { AcademicsEvents } from './academics.events';
import {
  CurriculaRepository,
  curriculumDetailInclude,
  curriculumSummaryInclude,
} from './curricula.repository';
import { levelDto, mismatch, StructureService } from './structure.service';

/** Maquette d'une classe au format des notes et des délibérations (voir `classStructure`). */
export interface ClassStructureUnit {
  id: string;
  code: string;
  name: string;
  credits: number;
  coefficient: number;
  periodIndex: number;
  subjects: {
    lineId: string;
    subjectId: string;
    code: string;
    name: string;
    coefficient: number;
    credits: number;
  }[];
}
export interface ClassStructure {
  curriculumId: string;
  system: string;
  degreeName: string;
  degreeCode: string;
  programName: string;
  levelName: string;
  levelRank: number;
  periods: { index: number; label: string; units: ClassStructureUnit[] }[];
}

type SummaryRow = Prisma.CurriculumGetPayload<{ include: typeof curriculumSummaryInclude }>;
type DetailRow = Prisma.CurriculumGetPayload<{ include: typeof curriculumDetailInclude }>;

const num = (d: Prisma.Decimal | number) => Number(d);

function lineDto(row: CurriculumSubject): CurriculumSubjectDto {
  return {
    id: row.id,
    teachingUnitId: row.teachingUnitId,
    subjectId: row.subjectId,
    code: row.code,
    name: row.name,
    coefficient: num(row.coefficient),
    credits: row.credits,
    lectureHours: row.lectureHours,
    tutorialHours: row.tutorialHours,
    practicalHours: row.practicalHours,
    otherHours: row.otherHours,
    totalHours: row.lectureHours + row.tutorialHours + row.practicalHours + row.otherHours,
    courseTypes: row.courseTypes,
    isOptional: row.isOptional,
    sortOrder: row.sortOrder,
  };
}

function unitDto(row: TeachingUnit & { subjects: CurriculumSubject[] }): TeachingUnitDto {
  const subjects = row.subjects.map(lineDto);
  return {
    id: row.id,
    levelId: row.levelId,
    periodIndex: row.periodIndex,
    code: row.code,
    name: row.name,
    credits: row.credits,
    coefficient: num(row.coefficient),
    isOptional: row.isOptional,
    sortOrder: row.sortOrder,
    subjects,
    subjectCredits: subjects.reduce((s, l) => s + l.credits, 0),
  };
}

function summaryDto(row: SummaryRow): CurriculumSummary {
  return {
    id: row.id,
    programId: row.programId,
    programName: row.program.name,
    academicYearId: row.academicYearId,
    academicYearName: row.academicYear.name,
    specializationId: row.specializationId,
    specializationName: row.specialization?.name ?? null,
    copiedFromId: row.copiedFromId,
    notes: row.notes,
    unitCount: row._count.units,
    subjectCount: row._count.subjects,
    totalCredits: row.units.reduce((s, u) => s + u.credits, 0),
    readOnly: row.academicYear.status === 'closed',
  };
}

function closedYear(): ApiException {
  return conflict(
    'ACADEMIC_YEAR_CLOSED',
    'L’année de cette maquette est clôturée : la maquette est en lecture seule.',
  );
}

/**
 * Maquettes pédagogiques versionnées par année académique (prompt 04) : Diplôme → Formation → Niveau →
 * Période → UE → Matières. Chaque année a sa maquette ; la duplication copie tout vers une autre année sans toucher
 * à l'original. Une maquette d'une année clôturée est en lecture seule.
 */
@Injectable()
export class CurriculaService {
  constructor(
    private readonly repository: CurriculaRepository,
    private readonly structure: StructureService,
    private readonly audit: AuditService,
  ) {}

  async list(query: CurriculumListQuery): Promise<PaginatedResult<CurriculumSummary>> {
    const { total, rows } = await this.repository.list({
      programId: query.programId,
      academicYearId: query.academicYearId,
      ...skipTake(query),
    });
    return paginated(rows.map(summaryDto), total, query);
  }

  async get(id: string): Promise<CurriculumDetail> {
    return this.detail(await this.curriculum(id));
  }

  async create(input: CurriculumInput): Promise<CurriculumDetail> {
    const program = await this.structure.program(input.programId);
    if (program.archivedAt) {
      throw conflict('PROGRAM_ARCHIVED', 'Cette formation est archivée : restaurez-la d’abord.');
    }
    await this.structure.writableYear(input.academicYearId);
    if (input.specializationId) {
      const spec = await this.structure.specialization(input.specializationId);
      if (spec.programId !== input.programId) {
        throw mismatch('Cette spécialité n’appartient pas à la formation.');
      }
    }
    await this.assertFree(input.programId, input.academicYearId, input.specializationId ?? null);
    try {
      const row = await this.repository.create({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.curriculumCreated,
        entity: 'curriculum',
        entityId: row.id,
        after: input,
      });
      return this.get(row.id);
    } catch (error) {
      if (isUniqueViolation(error)) throw curriculumExists();
      throw error;
    }
  }

  async update(id: string, input: UpdateCurriculumInput): Promise<CurriculumDetail> {
    const before = await this.writable(id);
    await this.repository.update(id, { ...input, updatedById: currentUserId() });
    await this.audit.log({
      action: AcademicsEvents.curriculumUpdated,
      entity: 'curriculum',
      entityId: id,
      before: { notes: before.notes },
      after: input,
    });
    return this.get(id);
  }

  /** Copie la maquette vers une autre année (la maquette d'origine reste telle quelle). */
  async duplicate(id: string, input: DuplicateCurriculumInput): Promise<CurriculumDetail> {
    const source = await this.curriculum(id);
    if (source.academicYearId === input.academicYearId) {
      throw conflict('SAME_ACADEMIC_YEAR', 'Choisissez une autre année que celle de la maquette.');
    }
    await this.structure.writableYear(input.academicYearId);
    await this.assertFree(source.programId, input.academicYearId, source.specializationId);
    try {
      const newId = await this.repository.duplicate(source, {
        academicYearId: input.academicYearId,
        institutionId: currentInstitutionId(),
        userId: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.curriculumDuplicated,
        entity: 'curriculum',
        entityId: newId,
        before: { sourceId: source.id, academicYearId: source.academicYearId },
        after: { academicYearId: input.academicYearId },
      });
      return this.get(newId);
    } catch (error) {
      if (isUniqueViolation(error)) throw curriculumExists();
      throw error;
    }
  }

  // ─── UE ───

  async createUnit(curriculumId: string, input: TeachingUnitInput): Promise<TeachingUnitDto> {
    const curriculum = await this.writable(curriculumId);
    this.checkPlacement(curriculum, input.levelId, input.periodIndex);
    try {
      const row = await this.repository.createUnit({
        ...input,
        sortOrder:
          input.sortOrder ??
          (await this.repository.nextUnitOrder(curriculumId, input.levelId, input.periodIndex)),
        curriculumId,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.unitCreated,
        entity: 'teaching_unit',
        entityId: row.id,
        after: { curriculumId, ...input },
      });
      return unitDto({ ...row, subjects: [] });
    } catch (error) {
      if (isUniqueViolation(error)) throw unitCodeTaken();
      throw error;
    }
  }

  async updateUnit(id: string, input: UpdateTeachingUnitInput): Promise<TeachingUnitDto> {
    const unit = await this.unit(id);
    const curriculum = await this.writable(unit.curriculumId);
    if (input.levelId !== undefined || input.periodIndex !== undefined) {
      this.checkPlacement(
        curriculum,
        input.levelId ?? unit.levelId,
        input.periodIndex ?? unit.periodIndex,
      );
    }
    try {
      await this.repository.updateUnit(id, { ...input, updatedById: currentUserId() });
      await this.audit.log({
        action: AcademicsEvents.unitUpdated,
        entity: 'teaching_unit',
        entityId: id,
        before: {
          code: unit.code,
          name: unit.name,
          credits: unit.credits,
          coefficient: num(unit.coefficient),
        },
        after: input,
      });
      return this.unitById(unit.curriculumId, id);
    } catch (error) {
      if (isUniqueViolation(error)) throw unitCodeTaken();
      throw error;
    }
  }

  async deleteUnit(id: string): Promise<void> {
    const unit = await this.unit(id);
    await this.writable(unit.curriculumId);
    await this.repository.deleteUnit(id, currentUserId());
    await this.audit.log({
      action: AcademicsEvents.unitDeleted,
      entity: 'teaching_unit',
      entityId: id,
      before: { code: unit.code, name: unit.name },
    });
  }

  // ─── Matières d'une UE ───

  /** Ajoute une matière du catalogue ; les valeurs non fournies sont reprises du catalogue, puis figées. */
  async addSubject(unitId: string, input: CurriculumSubjectInput): Promise<CurriculumSubjectDto> {
    const unit = await this.unit(unitId);
    await this.writable(unit.curriculumId);
    const subject = await this.structure.usableSubject(input.subjectId);
    try {
      const row = await this.repository.createLine({
        institutionId: currentInstitutionId(),
        curriculumId: unit.curriculumId,
        teachingUnitId: unitId,
        subjectId: subject.id,
        code: input.code ?? subject.code,
        name: input.name ?? subject.name,
        coefficient:
          input.coefficient ?? (subject.defaultCoefficient ? num(subject.defaultCoefficient) : 1),
        credits: input.credits ?? subject.defaultCredits ?? 0,
        lectureHours: input.lectureHours,
        tutorialHours: input.tutorialHours,
        practicalHours: input.practicalHours,
        otherHours: input.otherHours,
        courseTypes: input.courseTypes ?? subject.courseTypes,
        isOptional: input.isOptional,
        sortOrder: input.sortOrder ?? (await this.repository.nextLineOrder(unitId)),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.curriculumSubjectAdded,
        entity: 'curriculum_subject',
        entityId: row.id,
        after: { teachingUnitId: unitId, ...input },
      });
      return lineDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('SUBJECT_ALREADY_IN_UNIT', 'Cette matière figure déjà dans cette UE.');
      }
      throw error;
    }
  }

  async updateSubject(
    id: string,
    input: UpdateCurriculumSubjectInput,
  ): Promise<CurriculumSubjectDto> {
    const line = await this.line(id);
    await this.writable(line.curriculumId);
    if (input.teachingUnitId && input.teachingUnitId !== line.teachingUnitId) {
      const target = await this.unit(input.teachingUnitId);
      if (target.curriculumId !== line.curriculumId) {
        throw mismatch('Une matière ne change d’UE qu’au sein de la même maquette.');
      }
    }
    try {
      const row = await this.repository.updateLine(id, { ...input, updatedById: currentUserId() });
      await this.audit.log({
        action: AcademicsEvents.curriculumSubjectUpdated,
        entity: 'curriculum_subject',
        entityId: id,
        before: lineDto(line),
        after: input,
      });
      return lineDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict('SUBJECT_ALREADY_IN_UNIT', 'Cette matière figure déjà dans cette UE.');
      }
      throw error;
    }
  }

  async removeSubject(id: string): Promise<void> {
    const line = await this.line(id);
    await this.writable(line.curriculumId);
    await this.repository.updateLine(id, { deletedAt: new Date(), updatedById: currentUserId() });
    await this.audit.log({
      action: AcademicsEvents.curriculumSubjectRemoved,
      entity: 'curriculum_subject',
      entityId: id,
      before: lineDto(line),
    });
  }

  /** Structure d'un niveau de la maquette au format du moteur de notes (simulateur, module 13). */
  async gradingStructure(id: string, levelId: string): Promise<GradingPeriod[]> {
    const row = await this.curriculum(id);
    const level = row.program.levels.find((l) => l.id === levelId);
    if (!level) throw mismatch('Ce niveau n’appartient pas à la formation de la maquette.');
    const { periodKind, periodsPerLevel } = row.program.degree;
    return Array.from({ length: periodsPerLevel }, (_, i) => i + 1).map((index) => ({
      id: `p${index}`,
      label: periodLabel(periodKind as PeriodKind, periodsPerLevel, level.rank, index),
      units: row.units
        .filter((u) => u.levelId === levelId && u.periodIndex === index)
        .map((u) => ({
          id: u.id,
          label: `${u.code} — ${u.name}`,
          credits: u.credits,
          coefficient: num(u.coefficient),
          subjects: u.subjects.map((s) => ({
            id: s.id,
            label: s.name,
            coefficient: num(s.coefficient),
            credits: s.credits,
          })),
        })),
    }));
  }

  /**
   * Maquette d'une classe (formation, année, spécialité ; à défaut la maquette sans spécialité), au niveau de la
   * classe : périodes, UE et matières avec leurs coefficients et crédits figés pour l'année. Contrat public utilisé
   * par les notes (évaluations d'UE, module 12) et les délibérations (module 13). null : aucune maquette.
   */
  async classStructure(klass: {
    programId: string;
    academicYearId: string;
    levelId: string;
    specializationId: string | null;
  }): Promise<ClassStructure | null> {
    const found =
      (klass.specializationId
        ? await this.repository.findExisting(
            klass.programId,
            klass.academicYearId,
            klass.specializationId,
          )
        : null) ??
      (await this.repository.findExisting(klass.programId, klass.academicYearId, null));
    if (!found) return null;
    const row = await this.curriculum(found.id);
    const level = row.program.levels.find((l) => l.id === klass.levelId);
    if (!level) return null;
    const { periodKind, periodsPerLevel, system, name, code } = row.program.degree;
    return {
      curriculumId: row.id,
      system,
      degreeName: name,
      degreeCode: code,
      programName: row.program.name,
      levelName: level.name,
      levelRank: level.rank,
      periods: Array.from({ length: periodsPerLevel }, (_, i) => i + 1).map((index) => ({
        index,
        label: periodLabel(periodKind as PeriodKind, periodsPerLevel, level.rank, index),
        units: row.units
          .filter((u) => u.levelId === klass.levelId && u.periodIndex === index)
          .map((u) => ({
            id: u.id,
            code: u.code,
            name: u.name,
            credits: u.credits,
            coefficient: num(u.coefficient),
            periodIndex: index,
            subjects: u.subjects.map((l) => ({
              lineId: l.id,
              subjectId: l.subjectId,
              code: l.code,
              name: l.name,
              coefficient: num(l.coefficient),
              credits: l.credits,
            })),
          })),
      })),
    };
  }

  // ─── Outils ───

  private detail(row: DetailRow): CurriculumDetail {
    const { periodKind, periodsPerLevel, system } = row.program.degree;
    const units = row.units.map(unitDto);
    return {
      ...summaryDto(row),
      periodKind: periodKind as PeriodKind,
      periodsPerLevel,
      system,
      levels: row.program.levels.map((level) => {
        const periods = Array.from({ length: periodsPerLevel }, (_, i) => i + 1).map((index) => {
          const own = units.filter((u) => u.levelId === level.id && u.periodIndex === index);
          return {
            index,
            label: periodLabel(periodKind as PeriodKind, periodsPerLevel, level.rank, index),
            credits: own.reduce((s, u) => s + u.credits, 0),
            hours: own.reduce((s, u) => s + u.subjects.reduce((h, l) => h + l.totalHours, 0), 0),
            units: own,
          };
        });
        return {
          ...levelDto(level),
          credits: periods.reduce((s, p) => s + p.credits, 0),
          periods,
        };
      }),
    };
  }

  private async curriculum(id: string): Promise<DetailRow> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Maquette introuvable.');
    return row;
  }

  private async writable(id: string): Promise<DetailRow> {
    const row = await this.curriculum(id);
    if (row.academicYear.status === 'closed') throw closedYear();
    return row;
  }

  private async unit(id: string) {
    const row = await this.repository.findUnit(id);
    if (!row) throw notFound('Unité d’enseignement introuvable.');
    return row;
  }

  private async unitById(curriculumId: string, id: string): Promise<TeachingUnitDto> {
    const row = await this.curriculum(curriculumId);
    const unit = row.units.find((u) => u.id === id);
    if (!unit) throw notFound('Unité d’enseignement introuvable.');
    return unitDto(unit);
  }

  private async line(id: string) {
    const row = await this.repository.findLine(id);
    if (!row) throw notFound('Matière de maquette introuvable.');
    return row;
  }

  private checkPlacement(curriculum: DetailRow, levelId: string, periodIndex: number): void {
    if (!curriculum.program.levels.some((l) => l.id === levelId)) {
      throw mismatch('Ce niveau n’appartient pas à la formation de la maquette.');
    }
    const max = curriculum.program.degree.periodsPerLevel;
    if (periodIndex > max) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'PERIOD_OUT_OF_RANGE',
        `Ce diplôme compte ${max} période(s) par niveau.`,
      );
    }
  }

  private async assertFree(
    programId: string,
    academicYearId: string,
    specializationId: string | null,
  ): Promise<void> {
    if (await this.repository.findExisting(programId, academicYearId, specializationId)) {
      throw curriculumExists();
    }
  }
}

function curriculumExists(): ApiException {
  return conflict(
    'CURRICULUM_EXISTS',
    'Cette formation a déjà une maquette pour cette année (et cette spécialité).',
  );
}

function unitCodeTaken(): ApiException {
  return conflict('CODE_TAKEN', 'Ce code est déjà utilisé par une autre UE de la maquette.');
}
