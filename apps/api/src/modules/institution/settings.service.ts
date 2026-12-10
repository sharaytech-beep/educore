import { Injectable } from '@nestjs/common';
import type { Institution } from '@educore/database';
import type { InstitutionSettings, UpdateInstitutionInput } from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { StorageService, type UploadedImage } from '../../core/storage/storage.service';
import { currentInstitutionId, currentUserId, notFound } from './common';
import { InstitutionEvents } from './institution.events';
import { SettingsRepository } from './settings.repository';

const EDITABLE_FIELDS = [
  'name',
  'officialName',
  'acronym',
  'brandPrimaryColor',
  'brandAccentColor',
  'addressLine',
  'city',
  'country',
  'phone',
  'email',
  'website',
  'legalStatus',
  'ninea',
  'rccm',
  'approvalRef',
  'currency',
  'timezone',
  'locale',
] as const;

export function toSettings(row: Institution): InstitutionSettings {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    officialName: row.officialName,
    acronym: row.acronym,
    // ?v= : change à chaque nouveau logo, le navigateur ne garde donc jamais l'ancien en cache.
    logoUrl: row.logoFileId ? `/api/v1/institution/logo?v=${row.logoFileId}` : null,
    brandPrimaryColor: row.brandPrimaryColor,
    brandAccentColor: row.brandAccentColor,
    addressLine: row.addressLine,
    city: row.city,
    country: row.country,
    phone: row.phone,
    email: row.email,
    website: row.website,
    legalStatus: row.legalStatus,
    ninea: row.ninea,
    rccm: row.rccm,
    approvalRef: row.approvalRef,
    currency: row.currency,
    timezone: row.timezone,
    locale: row.locale,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Paramètres de l'établissement courant : identité, coordonnées, informations légales, logo. */
@Injectable()
export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<InstitutionSettings> {
    const row = await this.repository.find(currentInstitutionId());
    if (!row) throw notFound('Établissement introuvable.');
    return toSettings(row);
  }

  async update(input: UpdateInstitutionInput): Promise<InstitutionSettings> {
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(institutionId);
    if (!before) throw notFound('Établissement introuvable.');

    const data: Record<string, unknown> = {};
    for (const field of EDITABLE_FIELDS) {
      if (input[field] !== undefined) data[field] = input[field];
    }
    const after = await this.repository.update(institutionId, {
      ...data,
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: InstitutionEvents.settingsUpdated,
      entity: 'institution',
      entityId: institutionId,
      before: pick(before, Object.keys(data)),
      after: pick(after, Object.keys(data)),
    });
    return toSettings(after);
  }

  async setLogo(upload: UploadedImage | undefined): Promise<InstitutionSettings> {
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(institutionId);
    if (!before) throw notFound('Établissement introuvable.');

    const file = await this.storage.saveImage(upload, { purpose: 'institution_logo' });
    const after = await this.repository.update(institutionId, {
      logoFileId: file.id,
      updatedById: currentUserId(),
    });
    if (before.logoFileId) await this.storage.remove(before.logoFileId);
    await this.audit.log({
      action: InstitutionEvents.logoUpdated,
      entity: 'institution',
      entityId: institutionId,
      before: { logoFileId: before.logoFileId },
      after: { logoFileId: file.id, originalName: file.originalName, sizeBytes: file.sizeBytes },
    });
    return toSettings(after);
  }

  async removeLogo(): Promise<InstitutionSettings> {
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(institutionId);
    if (!before) throw notFound('Établissement introuvable.');
    if (!before.logoFileId) return toSettings(before);

    const after = await this.repository.update(institutionId, {
      logoFileId: null,
      updatedById: currentUserId(),
    });
    await this.storage.remove(before.logoFileId);
    await this.audit.log({
      action: InstitutionEvents.logoRemoved,
      entity: 'institution',
      entityId: institutionId,
      before: { logoFileId: before.logoFileId },
      after: { logoFileId: null },
    });
    return toSettings(after);
  }

  /** Contenu du logo, pour tout membre de l'établissement courant. */
  async logo() {
    const row = await this.repository.find(currentInstitutionId());
    const content = await this.storage.read(row?.logoFileId);
    if (!content) throw notFound("Cet établissement n'a pas de logo.");
    return content;
  }
}

function pick(row: object, keys: string[]): Record<string, unknown> {
  const source = row as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}
