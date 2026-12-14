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
    emblemUrl: row.emblemFileId ? `/api/v1/institution/emblem?v=${row.emblemFileId}` : null,
    cardFrontUrl: row.cardFrontFileId
      ? `/api/v1/institution/card-front?v=${row.cardFrontFileId}`
      : null,
    cardBackUrl: row.cardBackFileId
      ? `/api/v1/institution/card-back?v=${row.cardBackFileId}`
      : null,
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

/**
 * Images de l'établissement : le logo (format libre), l'emblème (version carrée, icône de l'interface) et les
 * fonds de la carte d'étudiant (recto, verso : le modèle vierge de l'établissement, D-99).
 */
export type InstitutionImage = 'logo' | 'emblem' | 'cardFront' | 'cardBack';

const IMAGES = {
  logo: {
    column: 'logoFileId',
    purpose: 'institution_logo',
    updated: InstitutionEvents.logoUpdated,
    removed: InstitutionEvents.logoRemoved,
    missing: "Cet établissement n'a pas de logo.",
  },
  emblem: {
    column: 'emblemFileId',
    purpose: 'institution_emblem',
    updated: InstitutionEvents.emblemUpdated,
    removed: InstitutionEvents.emblemRemoved,
    missing: "Cet établissement n'a pas d'emblème.",
  },
  cardFront: {
    column: 'cardFrontFileId',
    purpose: 'institution_card_front',
    updated: InstitutionEvents.cardFrontUpdated,
    removed: InstitutionEvents.cardFrontRemoved,
    missing: "Cet établissement n'a pas de fond de carte (recto).",
  },
  cardBack: {
    column: 'cardBackFileId',
    purpose: 'institution_card_back',
    updated: InstitutionEvents.cardBackUpdated,
    removed: InstitutionEvents.cardBackRemoved,
    missing: "Cet établissement n'a pas de fond de carte (verso).",
  },
} as const satisfies Record<InstitutionImage, { column: keyof Institution; [key: string]: string }>;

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

  async setImage(
    kind: InstitutionImage,
    upload: UploadedImage | undefined,
  ): Promise<InstitutionSettings> {
    const { column, purpose, updated } = IMAGES[kind];
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(institutionId);
    if (!before) throw notFound('Établissement introuvable.');

    const file = await this.storage.saveImage(upload, { purpose });
    const after = await this.repository.update(institutionId, {
      [column]: file.id,
      updatedById: currentUserId(),
    });
    const previous = before[column];
    if (previous) await this.storage.remove(previous);
    await this.audit.log({
      action: updated,
      entity: 'institution',
      entityId: institutionId,
      before: { [column]: previous },
      after: { [column]: file.id, originalName: file.originalName, sizeBytes: file.sizeBytes },
    });
    return toSettings(after);
  }

  async removeImage(kind: InstitutionImage): Promise<InstitutionSettings> {
    const { column, removed } = IMAGES[kind];
    const institutionId = currentInstitutionId();
    const before = await this.repository.find(institutionId);
    if (!before) throw notFound('Établissement introuvable.');
    const previous = before[column];
    if (!previous) return toSettings(before);

    const after = await this.repository.update(institutionId, {
      [column]: null,
      updatedById: currentUserId(),
    });
    await this.storage.remove(previous);
    await this.audit.log({
      action: removed,
      entity: 'institution',
      entityId: institutionId,
      before: { [column]: previous },
      after: { [column]: null },
    });
    return toSettings(after);
  }

  /** Contenu du logo ou de l'emblème, pour tout membre de l'établissement courant. */
  async image(kind: InstitutionImage) {
    const row = await this.repository.find(currentInstitutionId());
    const content = await this.storage.read(row?.[IMAGES[kind].column]);
    if (!content) throw notFound(IMAGES[kind].missing);
    return content;
  }
}

function pick(row: object, keys: string[]): Record<string, unknown> {
  const source = row as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}
