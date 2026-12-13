import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runWithContext } from '../../context/request-context';
import { detectImage } from '../file-type';
import { NO_SCAN, StorageService, sanitizeName, type FileScanner } from '../storage.service';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('reste-du-fichier'),
]);
const INSTITUTION = '11111111-1111-4111-8111-111111111111';

class MemoryFiles {
  rows = new Map<string, Record<string, unknown>>();
  failNext = false;
  async create(data: Record<string, unknown>) {
    if (this.failNext) throw new Error('base indisponible');
    this.rows.set(data.id as string, { ...data, deletedAt: null });
    return data;
  }
  async findActive(id: string) {
    const row = this.rows.get(id);
    return row && !row.deletedAt ? row : null;
  }
  async softDelete(id: string) {
    const row = this.rows.get(id);
    if (row) row.deletedAt = new Date();
  }
}

/** Sans abonnement en cours : aucune limite d'offre (module 19). */
const noLimits = { assertCanAdd: () => Promise.resolve() } as never;

describe('reconnaissance du format', () => {
  it('reconnaît PNG, JPEG et WebP par leur contenu', () => {
    expect(detectImage(PNG)?.mimeType).toBe('image/png');
    expect(detectImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))?.mimeType).toBe('image/jpeg');
    expect(detectImage(Buffer.from('RIFF\0\0\0\0WEBPVP8 '))?.mimeType).toBe('image/webp');
  });

  it('refuse un SVG, un PDF ou un script, quel que soit leur nom', () => {
    expect(detectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImage(Buffer.from('%PDF-1.7'))).toBeNull();
    expect(detectImage(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });

  it('nettoie le nom d’origine', () => {
    expect(sanitizeName('..\\..\\windows\\logo.png')).toBe('logo.png');
    expect(sanitizeName('a/b/c\u0000.png')).toBe('c.png');
    expect(sanitizeName('')).toBe('fichier');
  });
});

describe('StorageService', () => {
  let dir: string;
  let files: MemoryFiles;
  let storage: StorageService;
  let scanner: FileScanner = NO_SCAN;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'educore-storage-'));
    files = new MemoryFiles();
    storage = new StorageService(
      {
        FILES_STORAGE_DIR: dir,
        FILES_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
      } as never,
      files as never,
      scanner,
      noLimits,
    );
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const inTenant = <T>(fn: () => Promise<T>) =>
    runWithContext({ institutionId: INSTITUTION, userId: 'u1' }, fn);

  it('enregistre dans le dossier de l’établissement et relit le contenu', async () => {
    const row = await inTenant(() =>
      storage.saveImage(
        { buffer: PNG, originalname: 'logo.png', size: PNG.length },
        { purpose: 'institution_logo' },
      ),
    );
    expect(row.storageKey).toBe(`${INSTITUTION}/${row.id}.bin`);
    expect(await readdir(join(dir, INSTITUTION))).toEqual([`${row.id}.bin`]);
    const content = await inTenant(() => storage.read(row.id as string));
    expect(content?.buffer.equals(PNG)).toBe(true);
    expect(content?.mimeType).toBe('image/png');
  });

  it('chiffre les fichiers sensibles sur disque', async () => {
    const row = await inTenant(() =>
      storage.saveImage(
        { buffer: PNG, originalname: 'signature.png', size: PNG.length },
        { purpose: 'signatory_signature', encrypt: true },
      ),
    );
    const onDisk = await readFile(join(dir, row.storageKey as string));
    expect(onDisk.includes(Buffer.from('reste-du-fichier'))).toBe(false);
    const content = await inTenant(() => storage.read(row.id as string));
    expect(content?.buffer.equals(PNG)).toBe(true);
  });

  it('accepte une pièce PDF, refuse un format non prévu et un fichier signalé par l’antivirus', async () => {
    const pdf = Buffer.from('%PDF-1.7\n%contenu');
    const row = await inTenant(() =>
      storage.saveDocument(
        { buffer: pdf, originalname: 'diplome.pdf', size: pdf.length },
        { purpose: 'application_document', formats: ['pdf'], maxBytes: 1024 },
      ),
    );
    expect(row.mimeType).toBe('application/pdf');
    await expect(
      inTenant(() =>
        storage.saveDocument(
          { buffer: PNG, originalname: 'photo.png', size: PNG.length },
          { purpose: 'p', formats: ['pdf'], maxBytes: 1024 },
        ),
      ),
    ).rejects.toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });
    scanner = { scan: () => Promise.resolve('infected') };
    storage = new StorageService(
      {
        FILES_STORAGE_DIR: dir,
        FILES_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
      } as never,
      files as never,
      scanner,
      noLimits,
    );
    await expect(
      inTenant(() =>
        storage.saveDocument(
          { buffer: pdf, originalname: 'x.pdf', size: pdf.length },
          { purpose: 'p', formats: ['pdf'], maxBytes: 1024 },
        ),
      ),
    ).rejects.toMatchObject({ code: 'FILE_INFECTED' });
    scanner = NO_SCAN;
  });

  it('refuse un format non image et un fichier trop lourd', async () => {
    const svg = Buffer.from('<svg/>');
    await expect(
      inTenant(() =>
        storage.saveImage(
          { buffer: svg, originalname: 'x.png', size: svg.length },
          { purpose: 'p' },
        ),
      ),
    ).rejects.toMatchObject({ code: 'FILE_TYPE_NOT_ALLOWED' });
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    await expect(
      inTenant(() =>
        storage.saveImage(
          { buffer: big, originalname: 'x.png', size: big.length },
          { purpose: 'p' },
        ),
      ),
    ).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });

  it('ne laisse pas de fichier orphelin si la base refuse la ligne', async () => {
    files.failNext = true;
    await expect(
      inTenant(() =>
        storage.saveImage(
          { buffer: PNG, originalname: 'l.png', size: PNG.length },
          { purpose: 'p' },
        ),
      ),
    ).rejects.toThrow('base indisponible');
    expect(await readdir(join(dir, INSTITUTION))).toEqual([]);
  });

  it('un fichier retiré n’est plus servi', async () => {
    const row = await inTenant(() =>
      storage.saveImage({ buffer: PNG, originalname: 'l.png', size: PNG.length }, { purpose: 'p' }),
    );
    await storage.remove(row.id as string);
    expect(await inTenant(() => storage.read(row.id as string))).toBeNull();
  });
});
