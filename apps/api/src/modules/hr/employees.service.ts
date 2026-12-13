import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, type EmploymentContract } from '@educore/database';
import type {
  EmployeeAbsenceDto,
  EmployeeAbsenceInput,
  EmployeeDetailDto,
  EmployeeDocumentCategoryKey,
  EmployeeInput,
  EmployeeListQuery,
  EmployeeRowDto,
  EmployeeStatusInput,
  EmploymentContractDto,
  EmploymentContractInput,
  HrOptionsDto,
  HrPositionDto,
  HrPositionInput,
  PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { currentContext } from '../../core/context/request-context';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  paginated,
  skipTake,
  toIsoDate,
  todayIso,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import {
  StorageService,
  type StoredFileContent,
  type UploadedImage,
} from '../../core/storage/storage.service';
import { NumberingService } from '../institution/numbering.service';
import { HrAudit as A, HrPermissions as P } from './hr.permissions';
import { HrRepository } from './hr.repository';
import { currentContract, isOverlap } from './hr.rules';
import { LeavesService } from './leaves.service';

const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
const iso = (d: Date | null) => (d ? toIsoDate(d) : null);
const date = (v: string | null | undefined) => (v ? fromIsoDate(v) : null);

function can(permission: string): boolean {
  return currentContext().permissions?.has(permission) ?? false;
}

function contractDto(
  c: EmploymentContract,
  today: string,
  withSalary: boolean,
): EmploymentContractDto {
  const start = toIsoDate(c.startDate);
  const end = iso(c.endDate);
  return {
    id: c.id,
    type: c.type,
    startDate: start,
    endDate: end,
    grossSalary: withSalary ? c.grossSalary : null,
    weeklyHours: c.weeklyHours,
    reference: c.reference,
    notes: c.notes,
    hasFile: !!c.fileId,
    current: start <= today && (!end || end >= today),
  };
}

/**
 * Employés, postes, contrats, absences et dossier RH (module 23a). Les salaires ne sortent qu'avec
 * `hr.payroll.manage` ; une fiche n'est jamais supprimée : l'employé « sort » avec une date et un motif.
 */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly repository: HrRepository,
    private readonly numbering: NumberingService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly leaves: LeavesService,
  ) {}

  // ─── Postes ───

  async positions(): Promise<HrPositionDto[]> {
    return (await this.repository.positions()).map((p) => ({
      id: p.id,
      title: p.title,
      departmentId: p.departmentId,
      departmentName: p.department?.name ?? null,
      description: p.description,
      employees: p._count.employees,
      archived: p.archivedAt !== null,
    }));
  }

  async savePosition(id: string | null, input: HrPositionInput & { archived?: boolean }) {
    if (input.departmentId && !(await this.repository.findDepartment(input.departmentId))) {
      throw notFound('Département introuvable.');
    }
    const data = {
      title: input.title,
      departmentId: input.departmentId ?? null,
      description: input.description ?? null,
      updatedById: currentUserId(),
    };
    try {
      if (id) {
        const before = await this.repository.findPosition(id);
        if (!before) throw notFound('Poste introuvable.');
        await this.repository.updatePosition(id, {
          ...data,
          ...(input.archived !== undefined
            ? { archivedAt: input.archived ? (before.archivedAt ?? new Date()) : null }
            : {}),
        });
      } else {
        const created = await this.repository.createPosition({
          ...data,
          institutionId: currentInstitutionId(),
          createdById: currentUserId(),
        });
        id = created.id;
      }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('DUPLICATE_POSITION', 'Un poste porte déjà cet intitulé.');
      }
      throw error;
    }
    await this.audit.log({
      action: A.positionSaved,
      entity: 'hr_position',
      entityId: id,
      after: input,
    });
    return (await this.positions()).find((p) => p.id === id)!;
  }

  async options(): Promise<HrOptionsDto> {
    const [departments, accounts, teachers] = await Promise.all([
      this.repository.departments(),
      this.repository.memberAccounts(),
      this.repository.teachers(),
    ]);
    return {
      departments,
      accounts: accounts.map(({ user: u }) => ({
        id: u.id,
        name: `${u.lastName} ${u.firstName}`.trim() || u.email,
        email: u.email,
      })),
      teachers: teachers.map((t) => ({ id: t.id, name: `${t.lastName} ${t.firstName}` })),
    };
  }

  // ─── Employés ───

  async list(query: EmployeeListQuery): Promise<PaginatedResult<EmployeeRowDto>> {
    const where: Prisma.EmployeeWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.positionId ? { positionId: query.positionId } : {}),
      ...(query.q
        ? {
            OR: [
              { lastName: { contains: query.q, mode: 'insensitive' } },
              { firstName: { contains: query.q, mode: 'insensitive' } },
              { employeeNumber: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const sortKey = query.sort?.replace(/^-/, '');
    const direction = query.sort?.startsWith('-') ? 'desc' : 'asc';
    const orderBy: Prisma.EmployeeOrderByWithRelationInput[] =
      sortKey && ['lastName', 'employeeNumber', 'hireDate', 'status'].includes(sortKey)
        ? [{ [sortKey]: direction }]
        : [{ lastName: 'asc' }, { firstName: 'asc' }];
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listEmployees(where, orderBy, skip, take);
    const today = todayIso();
    const onLeave = new Set(
      (
        await this.repository.employeesOnLeave(
          rows.map((r) => r.id),
          fromIsoDate(today),
        )
      ).map((l) => l.employeeId),
    );
    return paginated(
      rows.map((e) => {
        const contract = currentContract(
          e.contracts.map((c) => ({
            type: c.type,
            startDate: toIsoDate(c.startDate),
            endDate: iso(c.endDate),
          })),
          today,
        );
        return {
          id: e.id,
          employeeNumber: e.employeeNumber,
          firstName: e.firstName,
          lastName: e.lastName,
          positionTitle: e.position?.title ?? null,
          departmentName: e.department?.name ?? null,
          status: e.status,
          hireDate: toIsoDate(e.hireDate),
          email: e.email,
          phone: e.phone,
          contractType: contract?.type ?? null,
          onLeaveToday: onLeave.has(e.id),
        };
      }),
      total,
      query,
    );
  }

  async get(id: string): Promise<EmployeeDetailDto> {
    const e = await this.repository.findEmployee(id);
    if (!e) throw notFound('Employé introuvable.');
    const today = todayIso();
    const withSalary = can(P.payroll);
    const [contracts, absences, documents, leaves] = await Promise.all([
      this.repository.contracts(id),
      this.repository.absences(id),
      this.repository.documents(id),
      this.leaves.employeeOverview(id),
    ]);
    return {
      id: e.id,
      employeeNumber: e.employeeNumber,
      firstName: e.firstName,
      lastName: e.lastName,
      positionTitle: e.position?.title ?? null,
      departmentName: e.department?.name ?? null,
      status: e.status,
      hireDate: toIsoDate(e.hireDate),
      email: e.email,
      phone: e.phone,
      gender: (e.gender as 'F' | 'M' | null) ?? null,
      birthDate: iso(e.birthDate),
      address: e.address,
      nationalId: e.nationalId,
      positionId: e.positionId,
      departmentId: e.departmentId,
      userId: e.userId,
      userEmail: e.user?.email ?? null,
      teacherId: e.teacherId,
      teacherName: e.teacher ? `${e.teacher.firstName} ${e.teacher.lastName}` : null,
      emergencyContact: e.emergencyContact,
      notes: e.notes,
      leftOn: iso(e.leftOn),
      leftReason: e.leftReason,
      contracts: contracts.map((c) => contractDto(c, today, withSalary)),
      absences: absences.map(absenceDto),
      documents: documents.map((d) => ({
        id: d.id,
        category: d.category as EmployeeDocumentCategoryKey,
        title: d.title,
        createdAt: d.createdAt.toISOString(),
      })),
      balances: leaves.balances,
      leaves: leaves.requests,
      can: { manage: can(P.manage), payroll: withSalary, approveLeave: can(P.approve) },
    };
  }

  private async checkLinks(input: EmployeeInput): Promise<void> {
    if (input.positionId && !(await this.repository.findPosition(input.positionId))) {
      throw notFound('Poste introuvable.');
    }
    if (input.departmentId && !(await this.repository.findDepartment(input.departmentId))) {
      throw notFound('Département introuvable.');
    }
    if (input.teacherId && !(await this.repository.findTeacher(input.teacherId))) {
      throw notFound('Enseignant introuvable.');
    }
    if (input.userId && !(await this.repository.memberUser(input.userId))) {
      throw notFound('Ce compte ne fait pas partie de l’établissement.');
    }
  }

  private data(input: EmployeeInput) {
    return {
      firstName: input.firstName,
      lastName: input.lastName,
      gender: input.gender ?? null,
      birthDate: date(input.birthDate),
      email: input.email ?? null,
      phone: input.phone ?? null,
      address: input.address ?? null,
      nationalId: input.nationalId ?? null,
      hireDate: fromIsoDate(input.hireDate),
      positionId: input.positionId ?? null,
      departmentId: input.departmentId ?? null,
      userId: input.userId ?? null,
      teacherId: input.teacherId ?? null,
      emergencyContact: input.emergencyContact ?? null,
      notes: input.notes ?? null,
    };
  }

  /** Un compte n'est relié qu'à une fiche (index unique partiel : Prisma n'en donne pas le nom). */
  private linkedAccountTaken(error: unknown, userId: string | null | undefined): boolean {
    return (
      !!userId && error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
    );
  }

  async create(input: EmployeeInput): Promise<EmployeeDetailDto> {
    await this.checkLinks(input);
    let id: string;
    try {
      id = await this.repository.tx(async (tx) => {
        const employeeNumber = await this.numbering.next('employee_number', { client: tx });
        const created = await this.repository.createEmployee(tx, {
          ...this.data(input),
          institutionId: currentInstitutionId(),
          employeeNumber,
          createdById: currentUserId(),
          updatedById: currentUserId(),
        });
        return created.id;
      });
    } catch (error) {
      if (this.linkedAccountTaken(error, input.userId)) {
        throw conflict(
          'ACCOUNT_ALREADY_LINKED',
          'Ce compte est déjà relié à une autre fiche employé.',
        );
      }
      throw error;
    }
    await this.audit.log({
      action: A.employeeCreated,
      entity: 'employee',
      entityId: id,
      after: input,
    });
    return this.get(id);
  }

  async update(id: string, input: EmployeeInput): Promise<EmployeeDetailDto> {
    const before = await this.repository.findEmployee(id);
    if (!before) throw notFound('Employé introuvable.');
    await this.checkLinks(input);
    try {
      await this.repository.updateEmployee(id, {
        ...this.data(input),
        updatedById: currentUserId(),
      });
    } catch (error) {
      if (this.linkedAccountTaken(error, input.userId)) {
        throw conflict(
          'ACCOUNT_ALREADY_LINKED',
          'Ce compte est déjà relié à une autre fiche employé.',
        );
      }
      throw error;
    }
    await this.audit.log({
      action: A.employeeUpdated,
      entity: 'employee',
      entityId: id,
      before: { lastName: before.lastName, positionId: before.positionId, userId: before.userId },
      after: input,
    });
    return this.get(id);
  }

  async changeStatus(id: string, input: EmployeeStatusInput): Promise<EmployeeDetailDto> {
    const before = await this.repository.findEmployee(id);
    if (!before) throw notFound('Employé introuvable.');
    if (before.status === input.status) return this.get(id);
    if (input.status === 'left' && input.date && input.date < toIsoDate(before.hireDate)) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'INVALID_DATE',
        'La date de sortie précède la date d’embauche.',
      );
    }
    await this.repository.updateEmployee(id, {
      status: input.status,
      leftOn: input.status === 'left' ? fromIsoDate(input.date!) : null,
      leftReason: input.status === 'left' ? input.reason : null,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.employeeStatusChanged,
      entity: 'employee',
      entityId: id,
      before: { status: before.status },
      after: input,
    });
    return this.get(id);
  }

  // ─── Contrats ───

  async saveContract(
    employeeId: string,
    contractId: string | null,
    input: EmploymentContractInput,
  ): Promise<EmployeeDetailDto> {
    if (!(await this.repository.findEmployee(employeeId))) throw notFound('Employé introuvable.');
    const withSalary = can(P.payroll);
    const before = contractId ? await this.repository.findContract(employeeId, contractId) : null;
    if (contractId && !before) throw notFound('Contrat introuvable.');
    const data = {
      type: input.type,
      startDate: fromIsoDate(input.startDate),
      endDate: date(input.endDate),
      // Sans le droit des rémunérations, le salaire n'est ni lu ni modifié.
      ...(withSalary ? { grossSalary: input.grossSalary ?? null } : {}),
      weeklyHours: input.weeklyHours ?? null,
      reference: input.reference ?? null,
      notes: input.notes ?? null,
      updatedById: currentUserId(),
    };
    let savedId: string;
    try {
      savedId = before
        ? (await this.repository.updateContract(before.id, data)).id
        : (
            await this.repository.createContract({
              ...data,
              institutionId: currentInstitutionId(),
              employeeId,
              createdById: currentUserId(),
            })
          ).id;
    } catch (error) {
      if (isOverlap(error)) {
        throw conflict('CONTRACT_OVERLAP', 'Ce contrat chevauche un autre contrat de l’employé.');
      }
      throw error;
    }
    await this.audit.log({
      action: A.contractSaved,
      entity: 'employment_contract',
      entityId: savedId,
      before: before ? contractDto(before, todayIso(), withSalary) : undefined,
      after: { ...input, ...(withSalary ? {} : { grossSalary: undefined }) },
    });
    return this.get(employeeId);
  }

  /** Contrat signé (scan), chiffré au repos ; remplace le précédent. */
  async attachContractFile(
    employeeId: string,
    contractId: string,
    upload: UploadedImage | undefined,
  ): Promise<EmployeeDetailDto> {
    const contract = await this.repository.findContract(employeeId, contractId);
    if (!contract) throw notFound('Contrat introuvable.');
    const file = await this.storage.saveDocument(upload, {
      purpose: 'employment_contract',
      formats: ['pdf', 'jpeg', 'png', 'webp'],
      maxBytes: DOCUMENT_MAX_BYTES,
      encrypt: true,
    });
    await this.repository.updateContract(contractId, {
      fileId: file.id,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.contractSaved,
      entity: 'employment_contract',
      entityId: contractId,
      after: { file: true },
    });
    return this.get(employeeId);
  }

  async removeContract(employeeId: string, contractId: string): Promise<EmployeeDetailDto> {
    const before = await this.repository.findContract(employeeId, contractId);
    if (!before) throw notFound('Contrat introuvable.');
    await this.repository.updateContract(contractId, {
      deletedAt: new Date(),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: A.contractRemoved,
      entity: 'employment_contract',
      entityId: contractId,
      before: contractDto(before, todayIso(), can(P.payroll)),
    });
    return this.get(employeeId);
  }

  async contractFile(employeeId: string, contractId: string): Promise<StoredFileContent> {
    const contract = await this.repository.findContract(employeeId, contractId);
    if (!contract?.fileId) throw notFound('Contrat signé introuvable.');
    const file = await this.storage.read(contract.fileId);
    if (!file) throw notFound('Contrat signé introuvable.');
    return file;
  }

  // ─── Absences ───

  async addAbsence(
    employeeId: string,
    input: EmployeeAbsenceInput,
    upload: UploadedImage | undefined,
  ): Promise<EmployeeDetailDto> {
    if (!(await this.repository.findEmployee(employeeId))) throw notFound('Employé introuvable.');
    const file = upload
      ? await this.storage.saveDocument(upload, {
          purpose: 'employee_absence',
          formats: ['pdf', 'jpeg', 'png', 'webp'],
          maxBytes: DOCUMENT_MAX_BYTES,
          encrypt: true,
        })
      : null;
    const absence = await this.repository.createAbsence({
      institutionId: currentInstitutionId(),
      employeeId,
      startDate: fromIsoDate(input.startDate),
      endDate: fromIsoDate(input.endDate),
      justified: input.justified,
      reason: input.reason,
      fileId: file?.id ?? null,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.absenceRecorded,
      entity: 'employee_absence',
      entityId: absence.id,
      after: { employeeId, ...input },
    });
    return this.get(employeeId);
  }

  async removeAbsence(employeeId: string, absenceId: string): Promise<EmployeeDetailDto> {
    const absence = await this.repository.findAbsence(employeeId, absenceId);
    if (!absence) throw notFound('Absence introuvable.');
    await this.repository.softDeleteAbsence(absenceId);
    await this.audit.log({
      action: A.absenceRemoved,
      entity: 'employee_absence',
      entityId: absenceId,
      before: absenceDto(absence),
    });
    return this.get(employeeId);
  }

  async absenceFile(employeeId: string, absenceId: string): Promise<StoredFileContent> {
    const absence = await this.repository.findAbsence(employeeId, absenceId);
    if (!absence?.fileId) throw notFound('Justificatif introuvable.');
    const file = await this.storage.read(absence.fileId);
    if (!file) throw notFound('Justificatif introuvable.');
    return file;
  }

  // ─── Dossier RH ───

  async addDocument(
    employeeId: string,
    fields: { category: EmployeeDocumentCategoryKey; title: string },
    upload: UploadedImage | undefined,
  ): Promise<EmployeeDetailDto> {
    if (!(await this.repository.findEmployee(employeeId))) throw notFound('Employé introuvable.');
    const file = await this.storage.saveDocument(upload, {
      purpose: 'employee_document',
      formats: ['pdf', 'jpeg', 'png', 'webp'],
      maxBytes: DOCUMENT_MAX_BYTES,
      encrypt: true,
    });
    const doc = await this.repository.createDocument({
      institutionId: currentInstitutionId(),
      employeeId,
      category: fields.category,
      title: fields.title,
      fileId: file.id,
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: A.documentAdded,
      entity: 'employee_document',
      entityId: doc.id,
      after: { employeeId, ...fields },
    });
    return this.get(employeeId);
  }

  async removeDocument(employeeId: string, documentId: string): Promise<EmployeeDetailDto> {
    const doc = await this.repository.findDocument(employeeId, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    await this.repository.softDeleteDocument(documentId);
    await this.audit.log({
      action: A.documentRemoved,
      entity: 'employee_document',
      entityId: documentId,
      before: { employeeId, title: doc.title },
    });
    return this.get(employeeId);
  }

  async documentFile(employeeId: string, documentId: string): Promise<StoredFileContent> {
    const doc = await this.repository.findDocument(employeeId, documentId);
    if (!doc) throw notFound('Pièce introuvable.');
    const file = await this.storage.read(doc.fileId);
    if (!file) throw notFound('Pièce introuvable.');
    return file;
  }
}

function absenceDto(a: {
  id: string;
  startDate: Date;
  endDate: Date;
  justified: boolean;
  reason: string;
  fileId: string | null;
  createdAt: Date;
}): EmployeeAbsenceDto {
  return {
    id: a.id,
    startDate: toIsoDate(a.startDate),
    endDate: toIsoDate(a.endDate),
    justified: a.justified,
    reason: a.reason,
    hasFile: !!a.fileId,
    createdAt: a.createdAt.toISOString(),
  };
}
