import {
  STUDENT_STATUS_TRANSITIONS,
  type EnrollmentDto,
  type GuardianRelationship,
  type StudentDetail,
  type StudentListItem,
} from '@educore/validation';
import type { Student } from '@educore/database';
import { toIsoDate } from '../../core/common';
import type { EnrollmentRow, StudentDetailRow } from './students.repository';

export function toEnrollmentDto(e: EnrollmentRow): EnrollmentDto {
  return {
    id: e.id,
    academicYearId: e.academicYearId,
    academicYearName: e.academicYear.name,
    programId: e.programId,
    programName: e.program.name,
    levelId: e.levelId,
    levelName: e.level.name,
    classId: e.classId,
    className: e.academicClass?.name ?? null,
    campusName: e.campus?.name ?? null,
    type: e.type,
    status: e.status,
    isSecondary: e.isSecondary,
    enrolledOn: toIsoDate(e.enrolledOn),
    notes: e.notes,
    cancelReason: e.cancelReason,
  };
}

export function toListItem(row: Student & { enrollments: EnrollmentRow[] }): StudentListItem {
  const e = row.enrollments[0];
  return {
    id: row.id,
    matricule: row.matricule,
    firstName: row.firstName,
    lastName: row.lastName,
    sex: (row.sex as 'F' | 'M' | null) ?? null,
    birthDate: row.birthDate ? toIsoDate(row.birthDate) : null,
    phone: row.phone,
    email: row.email,
    status: row.status,
    hasPhoto: !!row.photoFileId,
    enrollment: e
      ? {
          id: e.id,
          academicYearName: e.academicYear.name,
          programName: e.program.name,
          levelName: e.level.name,
          className: e.academicClass?.name ?? null,
          type: e.type,
        }
      : null,
  };
}

export function toDetail(
  row: StudentDetailRow,
  files: Map<string, { originalName: string; mimeType: string; sizeBytes: number }>,
  names: Map<string, string>,
): StudentDetail {
  return {
    id: row.id,
    matricule: row.matricule,
    firstName: row.firstName,
    lastName: row.lastName,
    sex: (row.sex as 'F' | 'M' | null) ?? null,
    birthDate: row.birthDate ? toIsoDate(row.birthDate) : null,
    birthPlace: row.birthPlace,
    nationality: row.nationality,
    nationalId: row.nationalId,
    address: row.address,
    phone: row.phone,
    email: row.email,
    emergencyContactName: row.emergencyContactName,
    emergencyContactPhone: row.emergencyContactPhone,
    lastDiploma: row.lastDiploma,
    diplomaYear: row.diplomaYear,
    previousSchool: row.previousSchool,
    category: row.category,
    notes: row.notes,
    status: row.status,
    hasPhoto: !!row.photoFileId,
    photoUrl: row.photoFileId
      ? `/api/v1/students/${row.id}/photo?v=${row.photoFileId.slice(0, 8)}`
      : null,
    applicationId: row.applicationId,
    hasAccount: !!row.userId,
    account: null,
    createdAt: row.createdAt.toISOString(),
    enrollments: row.enrollments.map(toEnrollmentDto),
    guardians: row.guardians.map((l) => ({
      id: l.id,
      guardianId: l.guardianId,
      firstName: l.guardian.firstName,
      lastName: l.guardian.lastName,
      phone: l.guardian.phone,
      email: l.guardian.email,
      address: l.guardian.address,
      profession: l.guardian.profession,
      relationship: l.relationship as GuardianRelationship,
      isPrimary: l.isPrimary,
      canViewResults: l.canViewResults,
      canViewAttendance: l.canViewAttendance,
      canViewFinance: l.canViewFinance,
      otherStudents: l.guardian.students
        .map((s) => s.student)
        .filter((s) => s.id !== row.id && !s.deletedAt)
        .map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` })),
    })),
    documents: row.documents.map((d) => {
      const file = files.get(d.fileId);
      return {
        id: d.id,
        code: d.code,
        label: d.label,
        fileName: file?.originalName ?? 'fichier',
        mimeType: file?.mimeType ?? 'application/octet-stream',
        sizeBytes: file?.sizeBytes ?? 0,
        status: d.status,
        comment: d.comment,
        source: d.source === 'admission' ? 'admission' : 'upload',
        createdAt: d.createdAt.toISOString(),
      };
    }),
    statusHistory: row.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      actorName: h.actorUserId ? (names.get(h.actorUserId) ?? null) : null,
      createdAt: h.createdAt.toISOString(),
    })),
    allowedTransitions: [...STUDENT_STATUS_TRANSITIONS[row.status]],
  };
}
