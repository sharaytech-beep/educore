import { HttpStatus, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { HistoryAnalysisDto, HistoryImportAnalyzeInput } from '@educore/validation';
import { ApiException } from '../../core/errors/api-exception';
import type { UploadedImage } from '../../core/storage/storage.service';
import { GradingRulesService } from '../academics/grading-rules.service';
import { analyzeHistory, detectMapping, type SheetData } from './history-import.analysis';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 5_000;
const MAX_COLUMNS = 400;

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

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

const trimEnd = (cells: string[]) => {
  let n = cells.length;
  while (n > 0 && cells[n - 1] === '') n--;
  return cells.slice(0, n);
};

/** Classeur → onglets en texte (cellules vides comprises, pour garder les positions des colonnes). */
export async function readWorkbook(buffer: Buffer): Promise<SheetData[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw bad('Fichier Excel illisible.');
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

/**
 * Import d'une promotion (docs/modules/24-import-promotions.md). Étape 1 : analyse du classeur (aucune écriture) :
 * onglets, correspondance proposée, maquette déduite, anomalies et comparaison avec le recalcul d'EDUCORE.
 */
@Injectable()
export class HistoryImportService {
  constructor(private readonly rules: GradingRulesService) {}

  async analyze(
    upload: UploadedImage | undefined,
    input: HistoryImportAnalyzeInput,
  ): Promise<HistoryAnalysisDto> {
    if (!upload || upload.buffer.length === 0) throw bad('Choisissez un fichier Excel (.xlsx).');
    if (upload.buffer.length > MAX_BYTES) throw bad('Le fichier ne doit pas dépasser 10 Mo.');
    if (upload.buffer.subarray(0, 2).toString('latin1') !== 'PK')
      throw bad('Fichier Excel (.xlsx) attendu.');
    const sheets = await readWorkbook(upload.buffer);
    const rule = input.gradingRuleId ? await this.rules.get(input.gradingRuleId) : null;
    const mapping = input.mapping ?? detectMapping(sheets);
    const headerRow = mapping?.headerRow ?? 1;
    const sheetDtos = sheets.map((s) => ({
      name: s.name,
      rows: s.rows.slice(headerRow).filter((r) => r.some((c) => c !== '')).length,
      headers: trimEnd(s.rows[headerRow - 1] ?? []),
    }));
    if (!mapping) {
      return {
        sheets: sheetDtos,
        mapping: null,
        semesters: [],
        students: [],
        anomalies: [],
        comparison: null,
      };
    }
    return {
      sheets: sheetDtos,
      mapping,
      ...analyzeHistory(sheets, mapping, rule ? { name: rule.name, config: rule.config } : null),
    };
  }
}
