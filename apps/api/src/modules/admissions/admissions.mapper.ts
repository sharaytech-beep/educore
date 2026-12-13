import type {
  ApplicantApplicationDto,
  ApplicationDocumentDto,
  ApplicationHistoryDto,
  RequiredDocumentDto,
} from '@educore/validation';
import { EDITABLE_BY_APPLICANT, WITHDRAWABLE } from '@educore/validation';
import { toIsoDate } from '../../core/common';
import { isCampaignOpen } from './campaigns.service';
import type { ApplicationRow } from './admissions.repository';

export interface FileInfo {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

type Names = Map<string, string>;

export function toDocumentDto(
  doc: ApplicationRow['documents'][number],
  files: Map<string, FileInfo>,
): ApplicationDocumentDto {
  const file = files.get(doc.fileId);
  return {
    id: doc.id,
    requiredDocumentId: doc.requiredDocumentId,
    label: doc.label,
    fileName: file?.originalName ?? 'fichier',
    mimeType: file?.mimeType ?? 'application/octet-stream',
    sizeBytes: file?.sizeBytes ?? 0,
    status: doc.status,
    comment: doc.comment,
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * Dossier tel que le voit son auteur ou un agent. Pour le candidat (`internal` faux) : seulement l'historique qui
 * lui est destiné, sans le nom des agents.
 */
export function toApplicationDto(
  row: ApplicationRow,
  options: {
    files: Map<string, FileInfo>;
    requiredDocuments: RequiredDocumentDto[];
    internal: boolean;
    names?: Names;
  },
): ApplicantApplicationDto {
  const history: ApplicationHistoryDto[] = row.history
    .filter((h) => options.internal || h.visibleToApplicant)
    .map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      visibleToApplicant: h.visibleToApplicant,
      actorName:
        options.internal && h.actorUserId ? (options.names?.get(h.actorUserId) ?? null) : null,
      createdAt: h.createdAt.toISOString(),
    }));
  const open = isCampaignOpen(row.campaign);
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    campaign: {
      id: row.campaign.id,
      title: row.campaign.title,
      closesOn: row.campaign.closesOn ? toIsoDate(row.campaign.closesOn) : null,
      applicationFee: row.campaign.applicationFee.toString(),
      isOpen: open,
    },
    programId: row.programId,
    programName: row.program?.name ?? null,
    levelName: row.level?.name ?? null,
    campusId: row.campusId,
    campusName: row.campus?.name ?? null,
    consentedAt: row.consentedAt?.toISOString() ?? null,
    firstName: row.firstName,
    lastName: row.lastName,
    birthDate: row.birthDate ? toIsoDate(row.birthDate) : null,
    birthPlace: row.birthPlace,
    sex: (row.sex as 'F' | 'M' | null) ?? null,
    nationality: row.nationality,
    address: row.address,
    phone: row.phone,
    email: row.email,
    lastDiploma: row.lastDiploma,
    diplomaYear: row.diplomaYear,
    previousSchool: row.previousSchool,
    diplomaSeries: row.diplomaSeries,
    diplomaAverage: row.diplomaAverage ? Number(row.diplomaAverage) : null,
    motivation: row.motivation,
    feeAmount: row.feeAmount.toString(),
    feePaid: !!row.feePaidAt,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    documents: row.documents.map((d) => toDocumentDto(d, options.files)),
    requiredDocuments: options.requiredDocuments,
    history,
    canEdit: EDITABLE_BY_APPLICANT.includes(row.status) && (row.status !== 'draft' || open),
    canWithdraw: WITHDRAWABLE.includes(row.status) && !row.convertedAt,
  };
}

export function namesMap(users: { id: string; firstName: string; lastName: string }[]): Names {
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`]));
}
