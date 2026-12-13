import { PlanLimitsService } from '../plans/plan-limits.service';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { TenantTransactionClient } from '@educore/database';
import { MAX_IMAGE_BYTES } from '@educore/validation';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { requireContext } from '../context/request-context';
import { ApiException } from '../errors/api-exception';
import { detectDocument, detectImage, type FileFormat } from './file-type';
import { FilesRepository } from './files.repository';

export interface UploadedImage {
  buffer: Buffer;
  originalname: string;
  size: number;
}

export interface StoredFileContent {
  buffer: Buffer;
  mimeType: string;
  sha256: string;
}

const MAGIC = Buffer.from('EDC1');

const FORMAT_LABELS: Record<FileFormat, string> = {
  pdf: 'PDF',
  jpeg: 'JPEG',
  png: 'PNG',
  webp: 'WebP',
  docx: 'Word',
  pptx: 'PowerPoint',
  xlsx: 'Excel',
};

/**
 * Analyse antivirus d'un fichier déposé (prompt 06). Aucune analyse n'est branchée par défaut : un établissement
 * peut fournir un service (ClamAV…) en remplaçant le jeton FILE_SCANNER.
 */
export interface FileScanner {
  scan(buffer: Buffer): Promise<'clean' | 'infected'>;
}
export const FILE_SCANNER = Symbol('FILE_SCANNER');
export const NO_SCAN: FileScanner = { scan: () => Promise.resolve('clean') };

/**
 * Stockage des fichiers sur disque (DECISIONS D-10), seul point d'accès aux fichiers pour tous les modules :
 *  - un dossier par établissement, des noms aléatoires (jamais le nom d'origine, aucun chemin fourni par le client) ;
 *  - format réel vérifié, taille limitée ; écriture atomique (fichier temporaire puis renommage) ;
 *  - chiffrement AES-256-GCM des fichiers sensibles (signatures, cachets) ;
 *  - aucune URL publique : les modules servent le contenu après leur propre contrôle de permission.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly root: string;
  private readonly key: Buffer;

  constructor(
    @Inject(ENV) env: Env,
    private readonly files: FilesRepository,
    @Inject(FILE_SCANNER) private readonly scanner: FileScanner,
    private readonly limits: PlanLimitsService,
  ) {
    this.root = resolve(env.FILES_STORAGE_DIR);
    this.key = Buffer.from(env.FILES_ENCRYPTION_KEY, 'base64');
  }

  /** Vérifie et enregistre une image (PNG, JPEG, WebP) de l'établissement courant. */
  async saveImage(
    upload: UploadedImage | undefined,
    options: {
      purpose: string;
      encrypt?: boolean;
      client?: Pick<TenantTransactionClient, 'storedFile' | 'subscription' | '$queryRaw'>;
    },
  ) {
    if (!upload || upload.size === 0 || upload.buffer.length === 0) {
      throw new ApiException(
        HttpStatus.BAD_REQUEST,
        'FILE_REQUIRED',
        'Choisissez un fichier image.',
      );
    }
    if (upload.buffer.length > MAX_IMAGE_BYTES) {
      throw new ApiException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FILE_TOO_LARGE',
        `L'image ne doit pas dépasser ${MAX_IMAGE_BYTES / 1024 / 1024} Mo.`,
      );
    }
    const detected = detectImage(upload.buffer);
    if (!detected) {
      throw new ApiException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'FILE_TYPE_NOT_ALLOWED',
        'Format non accepté : utilisez une image PNG, JPEG ou WebP.',
      );
    }

    return this.store(upload.buffer, {
      purpose: options.purpose,
      originalName: upload.originalname,
      mimeType: detected.mimeType,
      encrypt: options.encrypt,
      client: options.client,
    });
  }

  /**
   * Pièce déposée par un utilisateur (PDF ou image) : format réel parmi `formats`, taille limitée, analyse
   * antivirus si un service est branché.
   */
  async saveDocument(
    upload: UploadedImage | undefined,
    options: {
      purpose: string;
      formats: readonly FileFormat[];
      maxBytes: number;
      encrypt?: boolean;
      client?: Pick<TenantTransactionClient, 'storedFile' | 'subscription' | '$queryRaw'>;
    },
  ) {
    if (!upload || upload.size === 0 || upload.buffer.length === 0) {
      throw new ApiException(HttpStatus.BAD_REQUEST, 'FILE_REQUIRED', 'Choisissez un fichier.');
    }
    if (upload.buffer.length > options.maxBytes) {
      throw new ApiException(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FILE_TOO_LARGE',
        `Le fichier ne doit pas dépasser ${Math.floor(options.maxBytes / 1024 / 1024)} Mo.`,
      );
    }
    const detected = detectDocument(upload.buffer);
    if (!detected || !options.formats.includes(detected.format)) {
      throw new ApiException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'FILE_TYPE_NOT_ALLOWED',
        `Format non accepté : ${options.formats.map((f) => FORMAT_LABELS[f]).join(', ')}.`,
      );
    }
    if ((await this.scanner.scan(upload.buffer)) === 'infected') {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'FILE_INFECTED',
        'Ce fichier a été refusé par l’analyse antivirus.',
      );
    }
    return this.store(upload.buffer, {
      purpose: options.purpose,
      originalName: upload.originalname,
      mimeType: detected.mimeType,
      encrypt: options.encrypt,
      client: options.client,
    });
  }

  /** Fichier produit par l'application (PDF généré…), déjà vérifié par l'appelant. */
  saveGenerated(
    buffer: Buffer,
    options: {
      purpose: string;
      fileName: string;
      mimeType: string;
      client?: Pick<TenantTransactionClient, 'storedFile' | 'subscription' | '$queryRaw'>;
    },
  ) {
    return this.store(buffer, {
      purpose: options.purpose,
      originalName: options.fileName,
      mimeType: options.mimeType,
      client: options.client,
    });
  }

  private async store(
    buffer: Buffer,
    options: {
      purpose: string;
      originalName: string;
      mimeType: string;
      encrypt?: boolean;
      client?: Pick<TenantTransactionClient, 'storedFile' | 'subscription' | '$queryRaw'>;
    },
  ) {
    const ctx = requireContext();
    const institutionId = ctx.institutionId;
    if (!institutionId) throw new Error('Stockage sans établissement courant.');
    // Module 19 : limite de stockage de l'offre souscrite.
    await this.limits.assertCanAdd('storage', buffer.length, options.client);

    const id = randomUUID();
    const storageKey = `${institutionId}/${id}.bin`;
    const encrypted = options.encrypt === true;
    const content = encrypted ? this.encrypt(buffer) : buffer;
    await this.writeAtomic(storageKey, content);

    try {
      return await this.files.create(
        {
          id,
          institutionId,
          purpose: options.purpose,
          originalName: sanitizeName(options.originalName),
          mimeType: options.mimeType,
          sizeBytes: buffer.length,
          sha256: createHash('sha256').update(buffer).digest('hex'),
          storageKey,
          encrypted,
          createdById: ctx.userId ?? null,
        },
        options.client,
      );
    } catch (error) {
      // La ligne n'a pas été écrite : on ne laisse pas de fichier orphelin.
      await rm(this.pathOf(storageKey), { force: true });
      throw error;
    }
  }

  /** Contenu d'un fichier de l'établissement courant (null s'il n'existe pas ou a été retiré). */
  async read(fileId: string | null | undefined): Promise<StoredFileContent | null> {
    if (!fileId) return null;
    const row = await this.files.findActive(fileId);
    if (!row) return null;
    let raw: Buffer;
    try {
      raw = await readFile(this.pathOf(row.storageKey));
    } catch (error) {
      this.logger.error(`Fichier ${row.id} absent du disque : ${(error as Error).message}`);
      return null;
    }
    const buffer = row.encrypted ? this.decrypt(raw) : raw;
    return { buffer, mimeType: row.mimeType, sha256: row.sha256 };
  }

  /** Retire un fichier (suppression logique : le contenu reste sur disque pour l'historique). */
  remove(fileId: string, client?: Pick<TenantTransactionClient, 'storedFile'>): Promise<void> {
    return this.files.softDelete(fileId, client);
  }

  private pathOf(storageKey: string): string {
    const full = resolve(join(this.root, storageKey));
    if (!full.startsWith(this.root + sep)) throw new Error('Chemin de stockage invalide.');
    return full;
  }

  private async writeAtomic(storageKey: string, content: Buffer): Promise<void> {
    const target = this.pathOf(storageKey);
    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.${randomBytes(6).toString('hex')}.tmp`;
    await writeFile(temporary, content, { flag: 'wx' });
    await rename(temporary, target);
  }

  /** Format : EDC1 | iv (12) | tag (16) | données chiffrées. */
  private encrypt(plain: Buffer): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain), cipher.final()]);
    return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), data]);
  }

  private decrypt(payload: Buffer): Buffer {
    if (!payload.subarray(0, 4).equals(MAGIC)) throw new Error('Fichier chiffré illisible.');
    const iv = payload.subarray(4, 16);
    const tag = payload.subarray(16, 32);
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(payload.subarray(32)), decipher.final()]);
  }
}

/** Nom d'origine conservé pour information seulement : sans chemin ni caractères de contrôle. */
export function sanitizeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'fichier';
  // eslint-disable-next-line no-control-regex
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (clean || 'fichier').slice(0, 200);
}
