import { HttpStatus, Injectable } from '@nestjs/common';
import type { Degree, Level, Prisma, Specialization, Subject } from '@educore/database';
import type {
  AcademicTreeDegree,
  ArchivableListQuery,
  ClassDto,
  ClassInput,
  ClassListQuery,
  DegreeDto,
  DegreeInput,
  LevelDto,
  LevelInput,
  PaginatedResult,
  ProgramDetail,
  ProgramDto,
  ProgramInput,
  ProgramListQuery,
  SpecializationDto,
  SpecializationInput,
  SubjectDto,
  SubjectInput,
  SubjectListQuery,
  UpdateClassInput,
  UpdateDegreeInput,
  UpdateLevelInput,
  UpdateProgramInput,
  UpdateSpecializationInput,
  UpdateSubjectInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { AcademicYearsService } from '../institution/academic-years.service';
import { SitesService } from '../institution/sites.service';
import { activeCampusId } from '../../core/context/request-context';
import { AcademicsEvents } from './academics.events';
import { CurriculaRepository } from './curricula.repository';
import { classInclude, programInclude, StructureRepository } from './structure.repository';

type DegreeRow = Degree & { _count: { programs: number } };
type ProgramRow = Prisma.ProgramGetPayload<{ include: typeof programInclude }>;
type ClassRow = Prisma.AcademicClassGetPayload<{ include: typeof classInclude }>;
type SubjectRow = Subject & { _count: { curriculumLines: number } };

const iso = (d: Date | null) => d?.toISOString() ?? null;

export function degreeDto(row: DegreeRow): DegreeDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    cycle: row.cycle,
    system: row.system,
    periodKind: row.periodKind,
    periodsPerLevel: row.periodsPerLevel,
    description: row.description,
    archivedAt: iso(row.archivedAt),
    programCount: row._count.programs,
  };
}

export function programDto(row: ProgramRow): ProgramDto {
  return {
    id: row.id,
    degreeId: row.degreeId,
    degreeName: row.degree.name,
    departmentId: row.departmentId,
    departmentName: row.department?.name ?? null,
    code: row.code,
    name: row.name,
    type: row.type,
    description: row.description,
    accreditation: row.accreditation,
    archivedAt: iso(row.archivedAt),
    levelCount: row._count.levels,
  };
}

export function levelDto(row: Level): LevelDto {
  return { id: row.id, programId: row.programId, code: row.code, name: row.name, rank: row.rank };
}

function specializationDto(row: Specialization): SpecializationDto {
  return {
    id: row.id,
    programId: row.programId,
    code: row.code,
    name: row.name,
    archivedAt: iso(row.archivedAt),
  };
}

function subjectDto(row: SubjectRow): SubjectDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    courseTypes: row.courseTypes,
    defaultHours: row.defaultHours,
    defaultCoefficient: row.defaultCoefficient === null ? null : Number(row.defaultCoefficient),
    defaultCredits: row.defaultCredits,
    archivedAt: iso(row.archivedAt),
    usageCount: row._count.curriculumLines,
  };
}

function classDto(row: ClassRow): ClassDto {
  return {
    id: row.id,
    academicYearId: row.academicYearId,
    academicYearName: row.academicYear.name,
    programId: row.programId,
    programName: row.program.name,
    levelId: row.levelId,
    levelName: row.level.name,
    specializationId: row.specializationId,
    specializationName: row.specialization?.name ?? null,
    campusId: row.campusId,
    campusName: row.campus?.name ?? null,
    code: row.code,
    name: row.name,
    capacity: row.capacity,
    archivedAt: iso(row.archivedAt),
  };
}

const CODE_TAKEN = (what: string) =>
  conflict('CODE_TAKEN', `Ce code est déjà utilisé par ${what}.`);

/**
 * Structure académique (PRD module 04, §4.1 à 4.3 et 4.5) : diplômes avec leur propre système et découpage,
 * formations, niveaux, spécialités, catalogue des matières, classes par année. Rien n'est supprimé : on archive.
 */
@Injectable()
export class StructureService {
  constructor(
    private readonly repository: StructureRepository,
    private readonly curricula: CurriculaRepository,
    private readonly years: AcademicYearsService,
    private readonly sites: SitesService,
    private readonly audit: AuditService,
  ) {}

  async tree(): Promise<AcademicTreeDegree[]> {
    const rows = await this.repository.tree();
    return rows.map((d) => ({
      ...degreeDto(d),
      programs: d.programs.map((p) => ({ ...programDto(p), levels: p.levels.map(levelDto) })),
    }));
  }

  // ─── Diplômes ───

  async listDegrees(query: ArchivableListQuery): Promise<PaginatedResult<DegreeDto>> {
    const { total, rows } = await this.repository.listDegrees({
      q: query.q,
      includeArchived: query.includeArchived,
      orderBy: orderByFrom(query.sort, ['name', 'code', 'createdAt'], [{ name: 'asc' }]),
      ...skipTake(query),
    });
    return paginated(rows.map(degreeDto), total, query);
  }

  async getDegree(id: string): Promise<DegreeDto> {
    return degreeDto(await this.degree(id));
  }

  async createDegree(input: DegreeInput): Promise<DegreeDto> {
    try {
      const row = await this.repository.createDegree({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.degreeCreated,
        entity: 'degree',
        entityId: row.id,
        after: input,
      });
      return degreeDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('un autre diplôme');
      throw error;
    }
  }

  async updateDegree(id: string, input: UpdateDegreeInput): Promise<DegreeDto> {
    const before = await this.degree(id);
    if (input.periodsPerLevel !== undefined && input.periodsPerLevel < before.periodsPerLevel) {
      const used = await this.curricula.maxPeriodIndexForDegree(id);
      if (used > input.periodsPerLevel) {
        throw conflict(
          'PERIODS_IN_USE',
          `Des maquettes utilisent déjà ${used} périodes par niveau : réduisez-les d’abord.`,
        );
      }
    }
    try {
      const row = await this.repository.updateDegree(id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.degreeUpdated,
        entity: 'degree',
        entityId: id,
        before: degreeDto(before),
        after: input,
      });
      return degreeDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('un autre diplôme');
      throw error;
    }
  }

  async archiveDegree(id: string, archived: boolean): Promise<DegreeDto> {
    const before = await this.degree(id);
    if (archived) {
      const programs = await this.repository.listPrograms({
        degreeId: id,
        includeArchived: false,
        orderBy: [],
        skip: 0,
        take: 1,
      });
      if (programs.total > 0) {
        throw conflict(
          'HAS_ACTIVE_PROGRAMS',
          'Ce diplôme a encore des formations actives : archivez-les d’abord.',
        );
      }
    }
    const row = await this.repository.updateDegree(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? AcademicsEvents.degreeArchived : AcademicsEvents.degreeRestored,
      entity: 'degree',
      entityId: id,
      before: { archivedAt: iso(before.archivedAt) },
    });
    return degreeDto(row);
  }

  // ─── Formations ───

  async listPrograms(query: ProgramListQuery): Promise<PaginatedResult<ProgramDto>> {
    const { total, rows } = await this.repository.listPrograms({
      q: query.q,
      includeArchived: query.includeArchived,
      degreeId: query.degreeId,
      departmentId: query.departmentId,
      orderBy: orderByFrom(query.sort, ['name', 'code', 'type', 'createdAt'], [{ name: 'asc' }]),
      ...skipTake(query),
    });
    return paginated(rows.map(programDto), total, query);
  }

  async getProgram(id: string): Promise<ProgramDetail> {
    const row = await this.repository.findProgram(id);
    if (!row) throw notFound('Formation introuvable.');
    return {
      ...programDto(row),
      degree: row.degree,
      levels: row.levels.map(levelDto),
      specializations: row.specializations.map(specializationDto),
    };
  }

  async createProgram(input: ProgramInput): Promise<ProgramDto> {
    await this.usableDegree(input.degreeId);
    if (input.departmentId) await this.sites.getDepartment(input.departmentId);
    try {
      const row = await this.repository.createProgram({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.programCreated,
        entity: 'program',
        entityId: row.id,
        after: input,
      });
      return programDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre formation');
      throw error;
    }
  }

  async updateProgram(id: string, input: UpdateProgramInput): Promise<ProgramDto> {
    const before = await this.program(id);
    if (input.degreeId && input.degreeId !== before.degreeId) {
      await this.usableDegree(input.degreeId);
      if ((await this.curricula.countForProgram(id)) > 0) {
        throw conflict(
          'PROGRAM_HAS_CURRICULA',
          'Cette formation a déjà des maquettes : son diplôme ne peut plus changer.',
        );
      }
    }
    if (input.departmentId) await this.sites.getDepartment(input.departmentId);
    try {
      const row = await this.repository.updateProgram(id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.programUpdated,
        entity: 'program',
        entityId: id,
        before: programDto(before),
        after: input,
      });
      return programDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre formation');
      throw error;
    }
  }

  async archiveProgram(id: string, archived: boolean): Promise<ProgramDto> {
    await this.program(id);
    const row = await this.repository.updateProgram(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? AcademicsEvents.programArchived : AcademicsEvents.programRestored,
      entity: 'program',
      entityId: id,
    });
    return programDto(row);
  }

  // ─── Niveaux ───

  async createLevel(programId: string, input: LevelInput): Promise<LevelDto> {
    await this.program(programId);
    try {
      const row = await this.repository.createLevel({
        ...input,
        programId,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.levelCreated,
        entity: 'level',
        entityId: row.id,
        after: { programId, ...input },
      });
      return levelDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          'LEVEL_TAKEN',
          'Un autre niveau de cette formation a déjà ce code ou ce rang.',
        );
      }
      throw error;
    }
  }

  async updateLevel(id: string, input: UpdateLevelInput): Promise<LevelDto> {
    const before = await this.level(id);
    try {
      const row = await this.repository.updateLevel(id, { ...input, updatedById: currentUserId() });
      await this.audit.log({
        action: AcademicsEvents.levelUpdated,
        entity: 'level',
        entityId: id,
        before: levelDto(before),
        after: input,
      });
      return levelDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          'LEVEL_TAKEN',
          'Un autre niveau de cette formation a déjà ce code ou ce rang.',
        );
      }
      throw error;
    }
  }

  /** Suppression logique, seulement si aucune maquette ni classe n'utilise le niveau. */
  async deleteLevel(id: string): Promise<void> {
    const before = await this.level(id);
    if ((await this.repository.levelUsage(id)) > 0) {
      throw conflict(
        'LEVEL_IN_USE',
        'Ce niveau est utilisé par des maquettes ou des classes : il ne peut pas être supprimé.',
      );
    }
    await this.repository.updateLevel(id, { deletedAt: new Date(), updatedById: currentUserId() });
    await this.audit.log({
      action: AcademicsEvents.levelDeleted,
      entity: 'level',
      entityId: id,
      before: levelDto(before),
    });
  }

  // ─── Spécialités ───

  async createSpecialization(
    programId: string,
    input: SpecializationInput,
  ): Promise<SpecializationDto> {
    await this.program(programId);
    try {
      const row = await this.repository.createSpecialization({
        ...input,
        programId,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.specializationCreated,
        entity: 'specialization',
        entityId: row.id,
        after: { programId, ...input },
      });
      return specializationDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre spécialité de cette formation');
      throw error;
    }
  }

  async updateSpecialization(
    id: string,
    input: UpdateSpecializationInput,
  ): Promise<SpecializationDto> {
    const before = await this.specialization(id);
    try {
      const row = await this.repository.updateSpecialization(id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.specializationUpdated,
        entity: 'specialization',
        entityId: id,
        before: specializationDto(before),
        after: input,
      });
      return specializationDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre spécialité de cette formation');
      throw error;
    }
  }

  async archiveSpecialization(id: string, archived: boolean): Promise<SpecializationDto> {
    await this.specialization(id);
    const row = await this.repository.updateSpecialization(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived
        ? AcademicsEvents.specializationArchived
        : AcademicsEvents.specializationRestored,
      entity: 'specialization',
      entityId: id,
    });
    return specializationDto(row);
  }

  // ─── Catalogue des matières ───

  async listSubjects(query: SubjectListQuery): Promise<PaginatedResult<SubjectDto>> {
    const { total, rows } = await this.repository.listSubjects({
      q: query.q,
      includeArchived: query.includeArchived,
      courseType: query.courseType,
      orderBy: orderByFrom(query.sort, ['name', 'code', 'createdAt'], [{ name: 'asc' }]),
      ...skipTake(query),
    });
    return paginated(rows.map(subjectDto), total, query);
  }

  async getSubject(id: string): Promise<SubjectDto> {
    return subjectDto(await this.subject(id));
  }

  async createSubject(input: SubjectInput): Promise<SubjectDto> {
    try {
      const row = await this.repository.createSubject({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.subjectCreated,
        entity: 'subject',
        entityId: row.id,
        after: input,
      });
      return subjectDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre matière');
      throw error;
    }
  }

  /** Modifier le catalogue ne change aucune maquette : elles gardent leurs valeurs figées. */
  async updateSubject(id: string, input: UpdateSubjectInput): Promise<SubjectDto> {
    const before = await this.subject(id);
    try {
      const row = await this.repository.updateSubject(id, {
        ...input,
        updatedById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.subjectUpdated,
        entity: 'subject',
        entityId: id,
        before: subjectDto(before),
        after: input,
      });
      return subjectDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre matière');
      throw error;
    }
  }

  async archiveSubject(id: string, archived: boolean): Promise<SubjectDto> {
    await this.subject(id);
    const row = await this.repository.updateSubject(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? AcademicsEvents.subjectArchived : AcademicsEvents.subjectRestored,
      entity: 'subject',
      entityId: id,
    });
    return subjectDto(row);
  }

  /** Matière active du catalogue (ajout dans une maquette). */
  async usableSubject(id: string): Promise<SubjectRow> {
    const row = await this.subject(id);
    if (row.archivedAt) {
      throw conflict('SUBJECT_ARCHIVED', 'Cette matière est archivée : restaurez-la d’abord.');
    }
    return row;
  }

  // ─── Classes ───

  async listClasses(query: ClassListQuery): Promise<PaginatedResult<ClassDto>> {
    const { total, rows } = await this.repository.listClasses({
      q: query.q,
      includeArchived: query.includeArchived,
      academicYearId: query.academicYearId,
      programId: query.programId,
      levelId: query.levelId,
      campusId: query.campusId ?? activeCampusId(),
      orderBy: orderByFrom(query.sort, ['name', 'code', 'createdAt'], [{ name: 'asc' }]),
      ...skipTake(query),
    });
    return paginated(rows.map(classDto), total, query);
  }

  async getClass(id: string): Promise<ClassDto> {
    return classDto(await this.academicClass(id));
  }

  async createClass(input: ClassInput): Promise<ClassDto> {
    await this.writableYear(input.academicYearId);
    await this.checkClassLinks(
      input.programId,
      input.levelId,
      input.specializationId,
      input.campusId,
    );
    try {
      const row = await this.repository.createClass({
        ...input,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      });
      await this.audit.log({
        action: AcademicsEvents.classCreated,
        entity: 'class',
        entityId: row.id,
        after: input,
      });
      return classDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre classe de cette année');
      throw error;
    }
  }

  async updateClass(id: string, input: UpdateClassInput): Promise<ClassDto> {
    const before = await this.academicClass(id);
    await this.writableYear(before.academicYearId);
    await this.checkClassLinks(
      input.programId ?? before.programId,
      input.levelId ?? before.levelId,
      input.specializationId === undefined ? before.specializationId : input.specializationId,
      input.campusId === undefined ? before.campusId : input.campusId,
    );
    try {
      const row = await this.repository.updateClass(id, { ...input, updatedById: currentUserId() });
      await this.audit.log({
        action: AcademicsEvents.classUpdated,
        entity: 'class',
        entityId: id,
        before: classDto(before),
        after: input,
      });
      return classDto(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw CODE_TAKEN('une autre classe de cette année');
      throw error;
    }
  }

  async archiveClass(id: string, archived: boolean): Promise<ClassDto> {
    await this.academicClass(id);
    const row = await this.repository.updateClass(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? AcademicsEvents.classArchived : AcademicsEvents.classRestored,
      entity: 'class',
      entityId: id,
    });
    return classDto(row);
  }

  /** Contrat public pour les autres modules (portée « classe » des rôles, module 03). */
  async classNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.repository.classNames([...new Set(ids)]);
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** Contrat public : noms des formations (bibliothèque numérique, module 22), archivées comprises. */
  async programNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.repository.programNames([...new Set(ids)]);
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** Contrat public : noms des matières (statistiques de présence, module 11), archivées comprises. */
  async subjectNames(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.repository.subjectNames([...new Set(ids)]);
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  async classExists(id: string): Promise<boolean> {
    return (await this.repository.findClass(id)) !== null;
  }

  // ─── Contrôles communs ───

  async degree(id: string): Promise<DegreeRow> {
    const row = await this.repository.findDegree(id);
    if (!row) throw notFound('Diplôme introuvable.');
    return row;
  }

  async program(id: string): Promise<ProgramRow> {
    const row = await this.repository.findProgram(id);
    if (!row) throw notFound('Formation introuvable.');
    return row;
  }

  async level(id: string): Promise<Level> {
    const row = await this.repository.findLevel(id);
    if (!row) throw notFound('Niveau introuvable.');
    return row;
  }

  async specialization(id: string): Promise<Specialization> {
    const row = await this.repository.findSpecialization(id);
    if (!row) throw notFound('Spécialité introuvable.');
    return row;
  }

  private async subject(id: string): Promise<SubjectRow> {
    const row = await this.repository.findSubject(id);
    if (!row) throw notFound('Matière introuvable.');
    return row;
  }

  private async academicClass(id: string): Promise<ClassRow> {
    const row = await this.repository.findClass(id);
    if (!row) throw notFound('Classe introuvable.');
    return row;
  }

  private async usableDegree(id: string): Promise<void> {
    const row = await this.degree(id);
    if (row.archivedAt) {
      throw conflict('DEGREE_ARCHIVED', 'Ce diplôme est archivé : restaurez-le d’abord.');
    }
  }

  /** Année accessible en écriture (sinon `409 ACADEMIC_YEAR_CLOSED`). Renvoie son nom. */
  async writableYear(id: string): Promise<{ name: string }> {
    const year = await this.years.get(id);
    if (year.status === 'closed') {
      throw conflict(
        'ACADEMIC_YEAR_CLOSED',
        'Cette année académique est clôturée : elle est en lecture seule.',
      );
    }
    return year;
  }

  private async checkClassLinks(
    programId: string,
    levelId: string,
    specializationId: string | null | undefined,
    campusId: string | null | undefined,
  ): Promise<void> {
    const program = await this.program(programId);
    if (program.archivedAt) {
      throw conflict('PROGRAM_ARCHIVED', 'Cette formation est archivée : restaurez-la d’abord.');
    }
    const level = await this.level(levelId);
    if (level.programId !== programId) throw mismatch('Ce niveau n’appartient pas à la formation.');
    if (specializationId) {
      const spec = await this.specialization(specializationId);
      if (spec.programId !== programId) {
        throw mismatch('Cette spécialité n’appartient pas à la formation.');
      }
    }
    if (campusId) await this.sites.getCampus(campusId);
  }
}

export function mismatch(message: string): ApiException {
  return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'INCONSISTENT_STRUCTURE', message);
}
