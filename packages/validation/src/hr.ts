import { z } from 'zod';
import { emailSchema, personNameSchema } from './auth';
import { isoDateSchema, uuidSchema } from './institution';
import { listQuerySchema } from './pagination';

// ─── Module 23a — Ressources humaines (PRD module 12) ─────────────────────────

const text = (max: number) => z.string().trim().min(1, 'Champ obligatoire.').max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();
const optionalId = uuidSchema.nullable().optional();
/** Montant en FCFA entiers (jamais de décimales). */
const fcfa = z
  .number({ error: 'Montant obligatoire.' })
  .int('Montant en FCFA entiers, sans décimales.')
  .min(0)
  .max(100_000_000);

export const EMPLOYEE_STATUSES = ['active', 'suspended', 'left'] as const;
export type EmployeeStatusKey = (typeof EMPLOYEE_STATUSES)[number];
export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatusKey, string> = {
  active: 'En poste',
  suspended: 'Suspendu',
  left: 'Sorti',
};

export const EMPLOYMENT_CONTRACT_TYPES = [
  'permanent',
  'fixed_term',
  'internship',
  'service',
] as const;
export type EmploymentContractTypeKey = (typeof EMPLOYMENT_CONTRACT_TYPES)[number];
export const EMPLOYMENT_CONTRACT_TYPE_LABELS: Record<EmploymentContractTypeKey, string> = {
  permanent: 'CDI',
  fixed_term: 'CDD',
  internship: 'Stage',
  service: 'Prestation',
};

export const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'] as const;
export type LeaveStatusKey = (typeof LEAVE_STATUSES)[number];
export const LEAVE_STATUS_LABELS: Record<LeaveStatusKey, string> = {
  pending: 'En attente',
  approved: 'Accordé',
  rejected: 'Refusé',
  cancelled: 'Annulé',
};

export const PAYROLL_ITEM_KINDS = ['earning', 'deduction'] as const;
export type PayrollItemKindKey = (typeof PAYROLL_ITEM_KINDS)[number];
export const PAYROLL_ITEM_KIND_LABELS: Record<PayrollItemKindKey, string> = {
  earning: 'Gain',
  deduction: 'Retenue',
};

export const EMPLOYEE_DOCUMENT_CATEGORIES = [
  'identity',
  'contract',
  'diploma',
  'certificate',
  'medical',
  'other',
] as const;
export type EmployeeDocumentCategoryKey = (typeof EMPLOYEE_DOCUMENT_CATEGORIES)[number];
export const EMPLOYEE_DOCUMENT_CATEGORY_LABELS: Record<EmployeeDocumentCategoryKey, string> = {
  identity: 'Pièce d’identité',
  contract: 'Contrat signé',
  diploma: 'Diplôme',
  certificate: 'Attestation',
  medical: 'Certificat médical',
  other: 'Autre',
};

/** Types de congé proposés à chaque établissement (Code du travail du Sénégal : 2 jours ouvrables par mois). */
export const DEFAULT_LEAVE_TYPES: ReadonlyArray<{
  code: string;
  name: string;
  annualDays: number | null;
  paid: boolean;
  requiresDocument: boolean;
}> = [
  { code: 'ANNUEL', name: 'Congé annuel', annualDays: 24, paid: true, requiresDocument: false },
  { code: 'MALADIE', name: 'Congé maladie', annualDays: null, paid: true, requiresDocument: true },
  {
    code: 'MATERNITE',
    name: 'Congé de maternité',
    annualDays: 98,
    paid: true,
    requiresDocument: true,
  },
  {
    code: 'EVENEMENT',
    name: 'Permission pour événement familial',
    annualDays: 10,
    paid: true,
    requiresDocument: false,
  },
  {
    code: 'SANS_SOLDE',
    name: 'Congé sans solde',
    annualDays: null,
    paid: false,
    requiresDocument: false,
  },
];

/** Fêtes à date fixe du Sénégal ; les fêtes religieuses (Tabaski, Korité…) s'ajoutent chaque année. */
export const FIXED_PUBLIC_HOLIDAYS: ReadonlyArray<{ monthDay: string; name: string }> = [
  { monthDay: '01-01', name: 'Jour de l’An' },
  { monthDay: '04-04', name: 'Fête de l’Indépendance' },
  { monthDay: '05-01', name: 'Fête du Travail' },
  { monthDay: '08-15', name: 'Assomption' },
  { monthDay: '11-01', name: 'Toussaint' },
  { monthDay: '12-25', name: 'Noël' },
];

// ─── Postes ───

export const hrPositionSchema = z.object({
  title: text(120),
  departmentId: optionalId,
  description: optional(500),
});
export type HrPositionInput = z.infer<typeof hrPositionSchema>;

export interface HrPositionDto {
  id: string;
  title: string;
  departmentId: string | null;
  departmentName: string | null;
  description: string | null;
  employees: number;
  archived: boolean;
}

// ─── Employés ───

export const employeeSchema = z.object({
  firstName: personNameSchema,
  lastName: personNameSchema,
  gender: z.enum(['F', 'M']).nullable().optional(),
  birthDate: isoDateSchema.nullable().optional(),
  email: emailSchema.nullable().optional(),
  phone: optional(30),
  address: optional(300),
  nationalId: optional(40),
  hireDate: isoDateSchema,
  positionId: optionalId,
  departmentId: optionalId,
  userId: optionalId,
  teacherId: optionalId,
  emergencyContact: optional(200),
  notes: optional(2000),
});
export type EmployeeInput = z.infer<typeof employeeSchema>;

export const employeeListQuerySchema = listQuerySchema.extend({
  status: z.enum(EMPLOYEE_STATUSES).optional(),
  departmentId: uuidSchema.optional(),
  positionId: uuidSchema.optional(),
});
export type EmployeeListQuery = z.infer<typeof employeeListQuerySchema>;

export const employeeStatusSchema = z
  .object({
    status: z.enum(EMPLOYEE_STATUSES),
    date: isoDateSchema.optional(),
    reason: z.string().trim().min(5, 'Motif obligatoire (5 caractères au moins).').max(500),
  })
  .refine((v) => v.status !== 'left' || !!v.date, {
    path: ['date'],
    message: 'Date de sortie obligatoire.',
  });
export type EmployeeStatusInput = z.infer<typeof employeeStatusSchema>;

/** Choix du formulaire d'une fiche employé (lisibles par le responsable RH sans les droits des autres modules). */
export interface HrOptionsDto {
  departments: Array<{ id: string; name: string }>;
  accounts: Array<{ id: string; name: string; email: string }>;
  teachers: Array<{ id: string; name: string }>;
}

export interface EmployeeRowDto {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  positionTitle: string | null;
  departmentName: string | null;
  status: EmployeeStatusKey;
  hireDate: string;
  email: string | null;
  phone: string | null;
  /** Contrat en cours (type), s'il y en a un. */
  contractType: EmploymentContractTypeKey | null;
  onLeaveToday: boolean;
}

export interface EmploymentContractDto {
  id: string;
  type: EmploymentContractTypeKey;
  startDate: string;
  endDate: string | null;
  /** Masqué (null) sans la permission des rémunérations. */
  grossSalary: number | null;
  weeklyHours: number | null;
  reference: string | null;
  notes: string | null;
  hasFile: boolean;
  current: boolean;
}

export interface EmployeeAbsenceDto {
  id: string;
  startDate: string;
  endDate: string;
  justified: boolean;
  reason: string;
  hasFile: boolean;
  createdAt: string;
}

export interface EmployeeDocumentDto {
  id: string;
  category: EmployeeDocumentCategoryKey;
  title: string;
  createdAt: string;
}

export interface EmployeeDetailDto extends Omit<EmployeeRowDto, 'contractType' | 'onLeaveToday'> {
  gender: 'F' | 'M' | null;
  birthDate: string | null;
  address: string | null;
  nationalId: string | null;
  positionId: string | null;
  departmentId: string | null;
  userId: string | null;
  userEmail: string | null;
  teacherId: string | null;
  teacherName: string | null;
  emergencyContact: string | null;
  notes: string | null;
  leftOn: string | null;
  leftReason: string | null;
  contracts: EmploymentContractDto[];
  absences: EmployeeAbsenceDto[];
  documents: EmployeeDocumentDto[];
  balances: LeaveBalanceDto[];
  leaves: LeaveRequestDto[];
  can: { manage: boolean; payroll: boolean; approveLeave: boolean };
}

export const employmentContractSchema = z
  .object({
    type: z.enum(EMPLOYMENT_CONTRACT_TYPES),
    startDate: isoDateSchema,
    endDate: isoDateSchema.nullable().optional(),
    grossSalary: fcfa.nullable().optional(),
    weeklyHours: z.number().int().min(1).max(80).nullable().optional(),
    reference: optional(60),
    notes: optional(1000),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin doit suivre le début.',
  })
  .refine((v) => v.type !== 'fixed_term' || !!v.endDate, {
    path: ['endDate'],
    message: 'Un CDD a une date de fin.',
  });
export type EmploymentContractInput = z.infer<typeof employmentContractSchema>;

export const employeeAbsenceSchema = z
  .object({
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    // Champ d'un envoi multipart : « true » / « false » arrivent en texte (z.coerce ferait de « false » un vrai).
    justified: z.preprocess((v) => v === true || v === 'true', z.boolean()),
    reason: text(500),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin doit suivre le début.',
  });
export type EmployeeAbsenceInput = z.infer<typeof employeeAbsenceSchema>;

export const employeeDocumentFieldsSchema = z.object({
  category: z.enum(EMPLOYEE_DOCUMENT_CATEGORIES),
  title: text(150),
});

// ─── Congés ───

export const leaveTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,20}$/, 'Code : 2 à 20 lettres, chiffres ou « _ ».'),
  name: text(80),
  annualDays: z.number().int().min(0).max(366).nullable().optional(),
  paid: z.boolean(),
  requiresDocument: z.boolean(),
});
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

export interface LeaveTypeDto extends Required<Omit<LeaveTypeInput, 'annualDays'>> {
  id: string;
  annualDays: number | null;
  archived: boolean;
}

export const publicHolidaySchema = z.object({ date: isoDateSchema, name: text(80) });
export type PublicHolidayInput = z.infer<typeof publicHolidaySchema>;
export interface PublicHolidayDto {
  id: string;
  date: string;
  name: string;
}

/** Champs d'une demande (multipart : le justificatif éventuel est le fichier `file`). */
export const leaveRequestSchema = z
  .object({
    leaveTypeId: uuidSchema,
    startDate: isoDateSchema,
    endDate: isoDateSchema,
    reason: optional(500),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'La fin doit suivre le début.',
  });
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;

export const leaveDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    note: optional(500),
  })
  .refine((v) => v.decision === 'approved' || (v.note && v.note.length >= 5), {
    path: ['note'],
    message: 'Motif du refus obligatoire (5 caractères au moins).',
  });
export type LeaveDecisionInput = z.infer<typeof leaveDecisionSchema>;

export const leaveListQuerySchema = listQuerySchema.extend({
  status: z.enum(LEAVE_STATUSES).optional(),
  employeeId: uuidSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type LeaveListQuery = z.infer<typeof leaveListQuerySchema>;

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  hasFile: boolean;
  status: LeaveStatusKey;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  createdAt: string;
  can: { decide: boolean; cancel: boolean };
}

/** Solde d'un type de congé décompté sur l'année civile. */
export interface LeaveBalanceDto {
  leaveTypeId: string;
  leaveTypeName: string;
  year: number;
  entitlement: number | null;
  taken: number;
  pending: number;
  /** null : type non décompté. */
  remaining: number | null;
}

export interface MyLeavesDto {
  employee: { id: string; name: string; employeeNumber: string } | null;
  balances: LeaveBalanceDto[];
  requests: LeaveRequestDto[];
  types: LeaveTypeDto[];
}

/** Aperçu du nombre de jours ouvrés d'une période (week-ends et jours fériés exclus). */
export interface LeaveDaysPreviewDto {
  days: number;
  holidays: string[];
}

// ─── Rémunérations ───

export const payrollPeriodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois invalide (format AAAA-MM).');

export const payrollItemSchema = z.object({
  employeeId: uuidSchema,
  kind: z.enum(PAYROLL_ITEM_KINDS),
  label: text(80),
  amount: fcfa.min(1, 'Le montant doit être positif.'),
});
export type PayrollItemInput = z.infer<typeof payrollItemSchema>;

export interface PayrollItemDto {
  id: string;
  kind: PayrollItemKindKey;
  label: string;
  amount: number;
  fromContract: boolean;
}

export interface PayrollEmployeeDto {
  employeeId: string;
  employeeNumber: string;
  name: string;
  positionTitle: string | null;
  items: PayrollItemDto[];
  earnings: number;
  deductions: number;
  /** Gains − retenues : indicatif, le net réel est calculé par le logiciel de paie. */
  balance: number;
}

export interface PayrollPeriodDto {
  period: string;
  closed: boolean;
  closedAt: string | null;
  closedBy: string | null;
  employees: PayrollEmployeeDto[];
  totals: { earnings: number; deductions: number; balance: number };
}
