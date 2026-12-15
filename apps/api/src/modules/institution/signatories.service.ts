import { Injectable } from '@nestjs/common';
import type { InstitutionSignatory } from '@educore/database';
import type { SignatoryDto, SignatoryInput, UpdateSignatoryInput } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { StorageService, type UploadedImage } from '../../core/storage/storage.service';
import { currentInstitutionId, currentUserId, notFound } from './common';
import { InstitutionEvents } from './institution.events';
import { SignatoriesRepository } from './signatories.repository';

export type SignatoryFileKind = 'signature' | 'stamp';

function toDto(row: InstitutionSignatory): SignatoryDto {
  const base = `/api/v1/institution/signatories/${row.id}`;
  return {
    id: row.id,
    fullName: row.fullName,
    title: row.title,
    qualification: row.qualification,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    signatureUrl: row.signatureFileId ? `${base}/signature?v=${row.signatureFileId}` : null,
    stampUrl: row.stampFileId ? `${base}/stamp?v=${row.stampFileId}` : null,
  };
}

/**
 * Signataires des documents officiels. Les images de signature et de cachet sont chiffrées sur disque et ne
 * sont servies qu'aux titulaires de institution.signatory.manage (le moteur de documents les lira côté serveur).
 */
@Injectable()
export class SignatoriesService {
  constructor(
    private readonly repository: SignatoriesRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<SignatoryDto[]> {
    return (await this.repository.list()).map(toDto);
  }

  async create(input: SignatoryInput): Promise<SignatoryDto> {
    const row = await this.repository.create({
      ...input,
      institutionId: currentInstitutionId(),
      createdById: currentUserId(),
    });
    await this.audit.log({
      action: InstitutionEvents.signatoryCreated,
      entity: 'institution_signatory',
      entityId: row.id,
      after: input,
    });
    return toDto(row);
  }

  async update(id: string, input: UpdateSignatoryInput): Promise<SignatoryDto> {
    const before = await this.get(id);
    const row = await this.repository.update(id, { ...input, updatedById: currentUserId() });
    await this.audit.log({
      action: InstitutionEvents.signatoryUpdated,
      entity: 'institution_signatory',
      entityId: id,
      before: { fullName: before.fullName, title: before.title, isActive: before.isActive },
      after: input,
    });
    return toDto(row);
  }

  async setFile(
    id: string,
    kind: SignatoryFileKind,
    upload: UploadedImage | undefined,
  ): Promise<SignatoryDto> {
    const before = await this.get(id);
    const file = await this.storage.saveImage(upload, {
      purpose: `signatory_${kind}`,
      encrypt: true,
    });
    const field = kind === 'signature' ? 'signatureFileId' : 'stampFileId';
    const row = await this.repository.update(id, {
      [field]: file.id,
      updatedById: currentUserId(),
    });
    const previous = before[field];
    if (previous) await this.storage.remove(previous);
    await this.audit.log({
      action: InstitutionEvents.signatoryFileUpdated,
      entity: 'institution_signatory',
      entityId: id,
      before: { [field]: previous },
      after: { [field]: file.id, sha256: file.sha256 },
    });
    return toDto(row);
  }

  async removeFile(id: string, kind: SignatoryFileKind): Promise<SignatoryDto> {
    const before = await this.get(id);
    const field = kind === 'signature' ? 'signatureFileId' : 'stampFileId';
    const previous = before[field];
    if (!previous) return toDto(before);
    const row = await this.repository.update(id, { [field]: null, updatedById: currentUserId() });
    await this.storage.remove(previous);
    await this.audit.log({
      action: InstitutionEvents.signatoryFileUpdated,
      entity: 'institution_signatory',
      entityId: id,
      before: { [field]: previous },
      after: { [field]: null },
    });
    return toDto(row);
  }

  async file(id: string, kind: SignatoryFileKind) {
    const row = await this.get(id);
    const content = await this.storage.read(
      kind === 'signature' ? row.signatureFileId : row.stampFileId,
    );
    if (!content) throw notFound(kind === 'signature' ? 'Aucune signature.' : 'Aucun cachet.');
    return content;
  }

  /** Suppression logique : les documents déjà émis gardent la trace de leur signataire. */
  async remove(id: string): Promise<void> {
    const before = await this.get(id);
    await this.repository.update(id, { deletedAt: new Date(), updatedById: currentUserId() });
    await this.audit.log({
      action: InstitutionEvents.signatoryDeleted,
      entity: 'institution_signatory',
      entityId: id,
      before: { fullName: before.fullName, title: before.title },
    });
  }

  private async get(id: string): Promise<InstitutionSignatory> {
    const row = await this.repository.find(id);
    if (!row) throw notFound('Signataire introuvable.');
    return row;
  }
}
