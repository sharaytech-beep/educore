import ExcelJS from 'exceljs';
import type { Response } from 'express';

/** Au-delà, l'export est refusé : on demande de filtrer (les gros exports passeront par la file de tâches). */
export const MAX_EXPORT_ROWS = 10_000;

export interface ExportColumn<T> {
  header: string;
  width?: number;
  value: (row: T) => string | number | Date | null | undefined;
  /** Format Excel (ex. '#,##0 "FCFA"' pour un montant, 'dd/mm/yyyy' pour une date). */
  format?: string;
}

/**
 * Classeur Excel d'une liste (export des tableaux, CLAUDE.md §8). En-têtes en gras, ligne figée, filtres
 * automatiques. Les cellules texte commençant par = + - @ sont préfixées d'une apostrophe : pas d'injection de
 * formule à l'ouverture du fichier.
 */
export async function buildXlsx<T>(
  sheetName: string,
  columns: ExportColumn<T>[],
  rows: T[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EDUCORE';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = columns.map((c) => ({
    header: c.header,
    width: c.width ?? 20,
    style: c.format ? { numFmt: c.format } : {},
  }));
  for (const row of rows) {
    sheet.addRow(
      columns.map((c) => {
        const value = c.value(row);
        if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) return `'${value}`;
        return value ?? null;
      }),
    );
  }
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF142B4A' } };
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function sendXlsx<T>(
  res: Response,
  filename: string,
  sheetName: string,
  columns: ExportColumn<T>[],
  rows: T[],
): Promise<void> {
  const buffer = await buildXlsx(sheetName, columns, rows);
  const date = new Date().toISOString().slice(0, 10);
  const safe = filename.normalize('NFD').replace(/[^\w-]+/g, '-');
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader('Content-Disposition', `attachment; filename="${safe}-${date}.xlsx"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buffer);
}
