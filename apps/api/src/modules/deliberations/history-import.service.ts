import { HttpStatus, Injectable } from '@nestjs/common';
import type { HistoryAnalysisDto, HistoryImportAnalyzeInput } from '@educore/validation';
import { ApiException } from '../../core/errors/api-exception';
import { readWorkbook } from '../../core/export/xlsx-read';
import type { UploadedImage } from '../../core/storage/storage.service';
import { GradingRulesService } from '../academics/grading-rules.service';
import { analyzeHistory, detectMapping } from './history-import.analysis';

const MAX_BYTES = 10 * 1024 * 1024;

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

const trimEnd = (cells: string[]) => {
  let n = cells.length;
  while (n > 0 && cells[n - 1] === '') n--;
  return cells.slice(0, n);
};

export { readWorkbook };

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
