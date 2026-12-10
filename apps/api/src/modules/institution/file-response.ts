import type { Response } from 'express';
import type { StoredFileContent } from '../../core/storage/storage.service';

/**
 * Envoie un fichier stocké. `nosniff` empêche le navigateur de réinterpréter le contenu ;
 * la politique de sécurité interdit tout script même si un fichier malveillant passait les contrôles.
 */
export function sendFile(
  res: Response,
  file: StoredFileContent,
  cache: 'private' | 'no-store',
): void {
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': String(file.buffer.length),
    'Content-Disposition': 'inline',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox",
    'Cache-Control': cache === 'private' ? 'private, max-age=86400' : 'no-store',
    ETag: `"${file.sha256}"`,
  });
  res.status(200).end(file.buffer);
}
