import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  PaginatedResult,
  TeacherAvailabilityDto,
  TeacherContractDto,
  TeacherContractInput,
  TeacherDetailDto,
  TeacherDocumentKind,
  TeacherInput,
  TeacherListQuery,
  TeacherSummaryDto,
  UnavailabilityInput,
  UpdateTeacherInput,
  WeeklyAvailabilityInput,
} from '@educore/validation';
import type { Prisma, TeacherContract } from '@educore/database';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  isUniqueViolation,
  notFound,
  orderByFrom,
  paginated,
  skipTake,
  toIsoDate,
  violatedConstraint,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { TeachersAccess } from './teachers.access';
import { TeachersAudit as A, TeachersPermissions as P } from './teachers.permissions';
import { TeachersRepository, type TeacherRow } from './teachers.repository';

const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

const minutesToHhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function teacherName(t: { title?: string | null; firstName: string; lastName: string }) {
  return [t.title, t.firstName, t.lastName].filter(Boolean).join(' ');
}

function summary(row: TeacherRow): TeacherSummaryDto {
  return {
    id: row.id,
    employeeNumber: row.employeeNumber,
    title: row.title,
    firstName: row.firstName,
    lastName: row.lastName,
    fullName: teacherName(row),
    email: row.email,
    phone: row.phone,
    status: row.status,
    specialties: row.specialties,
    departmentId: row.departmentId,
    departmentName: row.department?.name ?? null,
    userId: row.userId,
    hasAccount: row.userId !== null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

function detail(row: TeacherRow): TeacherDetailDto {
  return {
    ...summary(row),
    sex: (row.sex as 'F' | 'M' | null) ?? null,
    highestDegree: row.highestDegree,
    experienceYears: row.experienceYears,
    notes: row.notes,
    userEmail: row.user?.email ?? null,
    createdAt: row.createdAt.toISOString(),
    documents: row.documents.map((d) => ({
      id: d.id,
      kind: d.kind as TeacherDocumentKind,
      label: d.label,
      fileId: d.fileId,
      createdAt: d.createdAt.toISOString(),
    })),
  };
}

export function contractDto(c: TeacherContract, today = toIsoDate(new Date())): TeacherContractDto {
  const start = toIsoDate(c.startDate);
  const end = c.endDate ? toIsoDate(c.endDate) : null;
  return {
    id: c.id,
    type: c.type,
    startDate: start,
    endDate: end,
    hourlyRate: c.hourlyRate === null ? null : Number(c.hourlyRate),
    annualHours: c.annualHours,
    reference: c.reference,
    notes: c.notes,
    active: start <= today && (!end || end >= today),
  };
}

/**
 * Module 09 — profils enseignants, pièces, contrats et disponibilités. Contrat public : `TeachersService.get`,
 * `availabilityOf` (lu par les contrôles de conflits du module 10).
 */
@Injectable()
export class TeachersService {
  constructor(
    private readonly repository: TeachersRepository,
    private readonly access: TeachersAccess,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  // ─── Profils ───

  async list(query: TeacherListQuery): Promise<PaginatedResult<TeacherSummaryDto>> {
    const own = await this.access.restriction(P.read);
    const where: Prisma.TeacherWhereInput = {};
    if (own) where.id = own === 'none' ? { in: [] } : own;
    if (!query.includeArchived) where.archivedAt = null;
    if (query.status) where.status = query.status;
    if (query.departmentId) where.departmentId = query.departmentId;
    if (query.q) {
      const q = query.q;
      where.OR = [
        { firstName: { contains: q, mode: 'insensitive' } },
        { lastName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { employeeNumber: { contains: q, mode: 'insensitive' } },
        { specialties: { has: q } },
      ];
    }
    const [rows, total] = await this.repository.listTeachers(
      where,
      orderByFrom(
        query.sort,
        ['lastName', 'firstName', 'createdAt', 'status'],
        [{ lastName: 'asc' }, { firstName: 'asc' }],
      ),
      skipTake(query),
    );
    return paginated(rows.map(summary), total, query);
  }

  /** Profil visible par l'utilisateur courant ; un profil hors de sa portée répond 404. */
  async visible(id: string, permission: string = P.read): Promise<TeacherRow> {
    const own = await this.access.restriction(permission);
    if (own && own !== id) throw notFound('Enseignant introuvable.');
    const row = await this.repository.findTeacher(id);
    if (!row) throw notFound('Enseignant introuvable.');
    return row;
  }

  async get(id: string): Promise<TeacherDetailDto> {
    return detail(await this.visible(id));
  }

  /** Nom affiché d'un enseignant (contrat public, sans contrôle de portée : messages de conflit du module 10). */
  async nameOf(id: string): Promise<string> {
    const row = await this.repository.findTeacher(id);
    if (!row) throw notFound('Enseignant introuvable.');
    return teacherName(row);
  }

  /** Profil de l'utilisateur connecté (espace enseignant). */
  async me(): Promise<TeacherDetailDto> {
    const id = await this.access.ownTeacherId();
    if (!id) throw notFound('Aucun profil enseignant n’est lié à votre compte.');
    return this.get(id);
  }

  private async checkLinks(input: Partial<TeacherInput>, excludeId?: string): Promise<void> {
    if (input.departmentId && !(await this.repository.departmentExists(input.departmentId))) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'Département inconnu.', [
        { path: 'departmentId', message: 'Département inconnu.' },
      ]);
    }
    if (input.employeeNumber) {
      const taken = await this.repository.findByEmployeeNumber(input.employeeNumber);
      if (taken && taken.id !== excludeId) {
        throw conflict('EMPLOYEE_NUMBER_TAKEN', 'Ce matricule enseignant est déjà utilisé.');
      }
    }
    if (input.userId) {
      if (!(await this.repository.isMember(input.userId))) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Ce compte n’est pas membre de l’établissement.',
          [{ path: 'userId', message: 'Ce compte n’est pas membre de l’établissement.' }],
        );
      }
      const existing = await this.repository.findByUser(input.userId);
      if (existing && existing.id !== excludeId) {
        throw conflict('USER_ALREADY_TEACHER', 'Ce compte est déjà lié à un autre enseignant.');
      }
    }
  }

  private uniqueError(error: unknown): never {
    if (violatedConstraint(error, ['teachers_employee_number_unique', 'employee_number'])) {
      throw conflict('EMPLOYEE_NUMBER_TAKEN', 'Ce matricule enseignant est déjà utilisé.');
    }
    if (violatedConstraint(error, ['teachers_user_unique']) || isUniqueViolation(error)) {
      throw conflict('USER_ALREADY_TEACHER', 'Ce compte est déjà lié à un autre enseignant.');
    }
    throw error;
  }

  async create(input: TeacherInput): Promise<TeacherDetailDto> {
    await this.checkLinks(input);
    const row = await this.repository
      .createTeacher({
        ...input,
        userId: input.userId ?? null,
        institutionId: currentInstitutionId(),
        createdById: currentUserId(),
      })
      .catch((e: unknown) => this.uniqueError(e));
    await this.audit.log({ action: A.created, entity: 'teacher', entityId: row.id, after: input });
    return detail(row);
  }

  async update(id: string, input: UpdateTeacherInput): Promise<TeacherDetailDto> {
    const before = await this.visible(id, P.manage);
    await this.checkLinks(input, id);
    const row = await this.repository
      .updateTeacher(id, { ...input, updatedById: currentUserId() })
      .catch((e: unknown) => this.uniqueError(e));
    const changed = Object.keys(input) as (keyof UpdateTeacherInput)[];
    await this.audit.log({
      action: A.updated,
      entity: 'teacher',
      entityId: id,
      before: Object.fromEntries(changed.map((k) => [k, before[k] ?? null])),
      after: input,
    });
    return detail(row);
  }

  async archive(id: string, archived: boolean): Promise<TeacherDetailDto> {
    await this.visible(id, P.manage);
    const row = await this.repository.updateTeacher(id, {
      archivedAt: archived ? new Date() : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: archived ? A.archived : A.restored,
      entity: 'teacher',
      entityId: id,
    });
    return detail(row);
  }

  // ─── Pièces ───

  async addDocument(
    id: string,
    fields: { kind: TeacherDocumentKind; label: string },
    upload: UploadedImage | undefined,
  ): Promise<TeacherDetailDto> {
    await this.visible(id, P.manage);
    const file = await this.storage.saveDocument(upload, {
      purpose: 'teacher_document',
      formats: ['pdf', 'jpeg', 'png', 'webp'],
      maxBytes: DOCUMENT_MAX_BYTES,
    });
    const doc = await this.repository.createDocument({
      institutionId: currentInstitutionId(),
      teacherId: id,
      kind: fields.kind,
      label: fields.label,
      fileId: file.id,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.documentAdded,
      entity: 'teacher_document',
      entityId: doc.id,
      after: { teacherId: id, ...fields },
    });
    return this.get(id);
  }

  async documentFile(id: string, documentId: string): Promise<StoredFileContent> {
    await this.visible(id);
    const doc = await this.repository.findDocument(id, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    const file = await this.storage.read(doc.fileId);
    if (!file) throw notFound('Pièce introuvable.');
    return file;
  }

  async removeDocument(id: string, documentId: string): Promise<TeacherDetailDto> {
    await this.visible(id, P.manage);
    const doc = await this.repository.findDocument(id, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    await this.repository.removeDocument(doc.id);
    await this.audit.log({
      action: A.documentRemoved,
      entity: 'teacher_document',
      entityId: doc.id,
      before: { teacherId: id, label: doc.label },
    });
    return this.get(id);
  }

  // ─── Contrats ───

  async contracts(id: string): Promise<TeacherContractDto[]> {
    await this.visible(id, P.payroll);
    return (await this.repository.listContracts(id)).map((c) => contractDto(c));
  }

  /** Contrats bruts (calcul des vacations, service dû). */
  async rawContracts(id: string): Promise<TeacherContract[]> {
    return this.repository.listContracts(id);
  }

  private contractError(error: unknown): never {
    if (violatedConstraint(error, ['teacher_contracts_no_overlap'])) {
      throw conflict(
        'CONTRACT_OVERLAP',
        'Ce contrat chevauche un autre contrat de l’enseignant : terminez d’abord le contrat en cours.',
      );
    }
    throw error;
  }

  private contractData(input: TeacherContractInput) {
    return {
      type: input.type,
      startDate: fromIsoDate(input.startDate),
      endDate: input.endDate ? fromIsoDate(input.endDate) : null,
      hourlyRate:
        input.hourlyRate === null || input.hourlyRate === undefined
          ? null
          : BigInt(input.hourlyRate),
      annualHours: input.annualHours ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
    };
  }

  async createContract(id: string, input: TeacherContractInput): Promise<TeacherContractDto> {
    await this.visible(id, P.contracts);
    const row = await this.repository
      .createContract({
        ...this.contractData(input),
        institutionId: currentInstitutionId(),
        teacherId: id,
        createdById: currentUserId(),
      })
      .catch((e: unknown) => this.contractError(e));
    await this.audit.log({
      action: A.contractCreated,
      entity: 'contract',
      entityId: row.id,
      after: { teacherId: id, ...input },
    });
    return contractDto(row);
  }

  async updateContract(
    id: string,
    contractId: string,
    input: TeacherContractInput,
  ): Promise<TeacherContractDto> {
    await this.visible(id, P.contracts);
    const before = await this.repository.findContract(id, contractId);
    if (!before) throw notFound('Contrat introuvable.');
    const row = await this.repository
      .updateContract(contractId, { ...this.contractData(input), updatedById: currentUserId() })
      .catch((e: unknown) => this.contractError(e));
    await this.audit.log({
      action: A.contractUpdated,
      entity: 'contract',
      entityId: contractId,
      before: contractDto(before),
      after: input,
    });
    return contractDto(row);
  }

  /** Suppression (logique) d'un contrat saisi par erreur : refusée s'il couvre déjà des heures validées. */
  async deleteContract(id: string, contractId: string): Promise<void> {
    await this.visible(id, P.contracts);
    const row = await this.repository.findContract(id, contractId);
    if (!row) throw notFound('Contrat introuvable.');
    if (await this.repository.countValidatedHoursBetween(id, row.startDate, row.endDate)) {
      throw conflict(
        'CONTRACT_IN_USE',
        'Des heures validées relèvent de ce contrat : modifiez sa date de fin au lieu de le supprimer.',
      );
    }
    await this.repository.updateContract(contractId, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.contractDeleted,
      entity: 'contract',
      entityId: contractId,
      before: contractDto(row),
    });
  }

  // ─── Disponibilités ───

  async availability(id: string): Promise<TeacherAvailabilityDto> {
    await this.visible(id);
    return this.availabilityOf(id);
  }

  /** Disponibilités d'un enseignant (contrat public, sans contrôle de portée : module 10). */
  async availabilityOf(id: string): Promise<TeacherAvailabilityDto> {
    const [slots, unavailable] = await Promise.all([
      this.repository.listSlots(id),
      this.repository.listUnavailabilities(id, new Date(Date.now() - 90 * 86_400_000)),
    ]);
    return {
      slots: slots.map((s) => ({
        id: s.id,
        weekday: s.weekday,
        start: minutesToHhmm(s.startMinute),
        end: minutesToHhmm(s.endMinute),
      })),
      unavailabilities: unavailable.map((u) => ({
        id: u.id,
        startsAt: u.startsAt.toISOString(),
        endsAt: u.endsAt.toISOString(),
        reason: u.reason,
      })),
    };
  }

  async setWeekly(id: string, input: WeeklyAvailabilityInput): Promise<TeacherAvailabilityDto> {
    await this.visible(id, P.availability);
    const sorted = [...input.slots].sort((a, b) => a.weekday - b.weekday || a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (prev.weekday === cur.weekday && cur.start < prev.end) {
        throw new ApiException(
          HttpStatus.BAD_REQUEST,
          'VALIDATION_ERROR',
          'Deux créneaux du même jour se chevauchent.',
          [{ path: 'slots', message: 'Deux créneaux du même jour se chevauchent.' }],
        );
      }
    }
    const before = await this.availabilityOf(id);
    await this.repository.replaceSlots(
      id,
      sorted.map((s) => ({
        institutionId: currentInstitutionId(),
        weekday: s.weekday,
        startMinute: s.start,
        endMinute: s.end,
        createdById: currentUserId(),
      })),
    );
    const after = await this.availabilityOf(id);
    await this.audit.log({
      action: A.availabilityUpdated,
      entity: 'availability',
      entityId: id,
      before: before.slots,
      after: after.slots,
    });
    return after;
  }

  async addUnavailability(id: string, input: UnavailabilityInput): Promise<TeacherAvailabilityDto> {
    await this.visible(id, P.availability);
    const row = await this.repository.createUnavailability({
      institutionId: currentInstitutionId(),
      teacherId: id,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      reason: input.reason ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.unavailabilityCreated,
      entity: 'unavailability',
      entityId: row.id,
      after: { teacherId: id, ...input },
    });
    return this.availabilityOf(id);
  }

  async removeUnavailability(
    id: string,
    unavailabilityId: string,
  ): Promise<TeacherAvailabilityDto> {
    await this.visible(id, P.availability);
    const row = await this.repository.findUnavailability(id, unavailabilityId);
    if (!row) throw notFound('Indisponibilité introuvable.');
    await this.repository.removeUnavailability(row.id);
    await this.audit.log({
      action: A.unavailabilityDeleted,
      entity: 'unavailability',
      entityId: row.id,
      before: { startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() },
    });
    return this.availabilityOf(id);
  }
}
