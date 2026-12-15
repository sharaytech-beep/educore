import { HttpStatus } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ApiException } from '../errors/api-exception';

const MAX_ROWS = 5_000;
const MAX_COLUMNS = 400;

/** Onglet lu en texte : cellules vides comprises, pour garder les positions des colonnes. */
export interface SheetText {
  name: string;
  rows: string[][];
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('richText' in value)
      return value.richText
        .map((r) => r.text)
        .join('')
        .trim();
    return '';
  }
  return String(value).trim();
}

/** Classeur déposé → onglets en texte (imports : promotions, intitulés des maquettes). */
export async function readWorkbook(buffer: Buffer): Promise<SheetText[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ApiException(
      HttpStatus.BAD_REQUEST,
      'IMPORT_FILE_INVALID',
      'Fichier Excel illisible.',
    );
  }
  return workbook.worksheets.map((ws) => {
    const rows: string[][] = [];
    const last = Math.min(ws.rowCount, MAX_ROWS);
    const width = Math.min(ws.columnCount, MAX_COLUMNS);
    for (let r = 1; r <= last; r++) {
      const row = ws.getRow(r);
      const cells: string[] = [];
      for (let c = 1; c <= width; c++) cells.push(cellText(row.getCell(c).value));
      rows.push(cells);
    }
    return { name: ws.name, rows };
  });
}
