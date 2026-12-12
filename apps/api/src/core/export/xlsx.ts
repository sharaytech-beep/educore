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
  return buildWorkbook([sheet(sheetName, columns, rows)]);
}

type Cell = string | number | Date | null;

/** Feuille prête à écrire : en-têtes et valeurs déjà calculées. */
export interface PreparedSheet {
  name: string;
  columns: Array<Pick<ExportColumn<unknown>, 'header' | 'width' | 'format'>>;
  rows: Cell[][];
}

export function sheet<T>(name: string, columns: ExportColumn<T>[], rows: T[]): PreparedSheet {
  return {
    name,
    columns: columns.map(({ header, width, format }) => ({ header, width, format })),
    rows: rows.map((row) =>
      columns.map((c) => {
        const value = c.value(row);
        if (typeof value === 'string' && /^[=+\-@\t\r]/.test(value)) return `'${value}`;
        return value ?? null;
      }),
    ),
  };
}

/** Classeur de plusieurs onglets (rapports du module 18), avec la même mise en forme que les listes. */
export async function buildWorkbook(sheets: PreparedSheet[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EDUCORE';
  workbook.created = new Date();
  const used = new Set<string>();
  for (const { name, columns, rows } of sheets) {
    // Nom d'onglet : 31 caractères au plus, sans caractère interdit, unique.
    const base =
      name
        .replace(/[\\/?*[\]:]/g, ' ')
        .slice(0, 31)
        .trim() || 'Feuille';
    let sheetName = base;
    for (let n = 2; used.has(sheetName.toLowerCase()); n++) {
      sheetName = `${base.slice(0, 27)} (${n})`;
    }
    used.add(sheetName.toLowerCase());
    const ws = workbook.addWorksheet(sheetName, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map((c) => ({
      header: c.header,
      width: c.width ?? 20,
      style: c.format ? { numFmt: c.format } : {},
    }));
    for (const row of rows) ws.addRow(row);
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E0B3D' } };
    if (columns.length > 0) {
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function sendXlsx<T>(
  res: Response,
  filename: string,
  sheetName: string,
  columns: ExportColumn<T>[],
  rows: T[],
): Promise<void> {
  sendXlsxBuffer(res, filename, await buildXlsx(sheetName, columns, rows));
}

/** Envoie un classeur déjà construit, nommé `<filename>-<date>.xlsx`. */
export function sendXlsxBuffer(res: Response, filename: string, buffer: Buffer): void {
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
