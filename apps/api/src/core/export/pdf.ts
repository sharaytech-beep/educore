import type { Response } from 'express';

/** Envoie un PDF généré : `inline` pour l'aperçu dans le navigateur, `attachment` pour un téléchargement. */
export function sendPdf(
  res: Response,
  doc: { buffer: Buffer; fileName: string },
  disposition: 'inline' | 'attachment' = 'attachment',
): void {
  const safe = doc.fileName.normalize('NFD').replace(/[^\w.-]+/g, '-');
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': String(doc.buffer.length),
    'Content-Disposition': `${disposition}; filename="${safe}"`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.status(200).end(doc.buffer);
}
