/**
 * Reconnaissance du format réel d'un fichier par ses premiers octets (« magic numbers ») : le type annoncé par
 * le navigateur et l'extension du nom ne sont jamais crus.
 */
export type DetectedImage = {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: string;
};

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function detectImage(buffer: Buffer): DetectedImage | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG)) {
    return { mimeType: 'image/png', extension: 'png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }
  return null;
}

export type FileFormat = 'pdf' | 'jpeg' | 'png' | 'webp' | 'docx' | 'pptx' | 'xlsx';

export type DetectedFile = { format: FileFormat; mimeType: string; extension: string };

const OFFICE: Array<{ folder: string; format: FileFormat; mimeType: string }> = [
  {
    folder: 'word/',
    format: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  {
    folder: 'ppt/',
    format: 'pptx',
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  {
    folder: 'xl/',
    format: 'xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  },
];

/**
 * Document Office (Word, PowerPoint, Excel) : archive ZIP contenant `[Content_Types].xml` et le dossier propre au
 * format (les noms des entrées figurent en clair dans l'archive).
 */
function detectOffice(buffer: Buffer): DetectedFile | null {
  if (buffer.length < 30 || buffer.readUInt32LE(0) !== 0x04034b50) return null;
  const text = buffer.toString('latin1');
  if (!text.includes('[Content_Types].xml')) return null;
  const found = OFFICE.find((o) => text.includes(o.folder));
  return found ? { format: found.format, mimeType: found.mimeType, extension: found.format } : null;
}

/** Pièce déposée : PDF, image (PNG, JPEG, WebP) ou document Office, reconnue par son contenu. */
export function detectDocument(buffer: Buffer): DetectedFile | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { format: 'pdf', mimeType: 'application/pdf', extension: 'pdf' };
  }
  const office = detectOffice(buffer);
  if (office) return office;
  const image = detectImage(buffer);
  if (!image) return null;
  const format: FileFormat =
    image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/jpeg' ? 'jpeg' : 'webp';
  return { format, mimeType: image.mimeType, extension: image.extension };
}
