import { HttpStatus, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { decimalText, type GradeEntryInput, type GradeImportResultDto } from '@educore/validation';
import { ApiException } from '../../core/errors/api-exception';
import type { UploadedImage } from '../../core/storage/storage.service';
import { GradesService, gradeText } from './grades.service';

const MAX_BYTES = 2 * 1024 * 1024;
const HEADERS = ['Matricule', 'Nom', 'Prénom', 'Note', 'Commentaire'];

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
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

/**
 * Import et export Excel d'une grille de notes. Colonnes : Matricule, Nom, Prénom, Note, Commentaire. Une note est
 * un nombre (virgule acceptée), ABS (absent), DISP (dispensé) ou un code de niveau ; vide = ligne ignorée.
 */
@Injectable()
export class GradesImport {
  constructor(private readonly grades: GradesService) {}

  async template(assessmentId: string): Promise<{ buffer: Buffer; fileName: string }> {
    const sheet = await this.grades.sheet(assessmentId);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EDUCORE';
    const ws = workbook.addWorksheet('Notes', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = HEADERS.map((header, i) => ({ header, width: i === 4 ? 40 : i === 3 ? 10 : 22 }));
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF142B4A' } };
    for (const s of sheet.students) {
      ws.addRow([
        s.matricule,
        s.lastName,
        s.firstName,
        s.state ? gradeText({ state: s.state, value: s.value, levelCode: s.levelCode }) : '',
        s.comment ?? '',
      ]);
    }
    const help = workbook.addWorksheet('Aide');
    help.addRow(['Barème', sheet.assessment.gradeScale.label]);
    help.addRow(['Absent', 'ABS']);
    help.addRow(['Dispensé', 'DISP']);
    help.addRow(['Laisser vide', 'Note non modifiée']);
    const a = sheet.assessment;
    const slug = `${a.className}-${a.subjectName}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
      fileName: `notes-${slug}.xlsx`,
    };
  }

  async import(
    assessmentId: string,
    upload: UploadedImage | undefined,
  ): Promise<GradeImportResultDto> {
    if (!upload || upload.buffer.length === 0) throw bad('Choisissez un fichier Excel (.xlsx).');
    if (upload.buffer.length > MAX_BYTES) throw bad('Le fichier ne doit pas dépasser 2 Mo.');
    if (upload.buffer.subarray(0, 2).toString('latin1') !== 'PK')
      throw bad('Fichier Excel (.xlsx) attendu.');
    const row0 = await this.grades.assertEnter(assessmentId);
    const sheet = await this.grades.sheet(row0.id);
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(upload.buffer as unknown as ArrayBuffer);
    } catch {
      throw bad('Fichier Excel illisible.');
    }
    const ws = workbook.worksheets[0];
    if (!ws) throw bad('Le classeur est vide.');
    const header = (ws.getRow(1).values as ExcelJS.CellValue[])
      .slice(1)
      .map((v) => cellText(v).toLowerCase());
    const col = (name: string) => header.indexOf(name.toLowerCase()) + 1;
    const cMat = col('Matricule');
    const cNote = col('Note');
    const cComment = col('Commentaire');
    if (cMat === 0 || cNote === 0) throw bad('Colonnes « Matricule » et « Note » obligatoires.');
    const byMatricule = new Map(sheet.students.map((s) => [s.matricule.toUpperCase(), s]));
    const levels = sheet.assessment.gradeScale.levels;
    const errors: { row: number; message: string }[] = [];
    const entries: (GradeEntryInput & { row: number })[] = [];
    const seen = new Set<string>();
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const matricule = cellText(row.getCell(cMat).value).toUpperCase();
      const note = cellText(row.getCell(cNote).value).toUpperCase();
      if (!matricule && !note) return;
      if (!note) return;
      const student = byMatricule.get(matricule);
      if (!student) {
        errors.push({
          row: n,
          message: `Matricule inconnu dans la classe : ${matricule || '(vide)'}.`,
        });
        return;
      }
      if (seen.has(student.studentId)) {
        errors.push({ row: n, message: `Matricule en double : ${matricule}.` });
        return;
      }
      seen.add(student.studentId);
      const comment = cComment ? cellText(row.getCell(cComment).value) || null : null;
      const base = { studentId: student.studentId, comment, row: n };
      if (note === 'ABS') entries.push({ ...base, state: 'absent' });
      else if (note === 'DISP') entries.push({ ...base, state: 'exempt' });
      else if (levels) entries.push({ ...base, state: 'graded', levelCode: note });
      else {
        const parsed = decimalText.safeParse(note);
        if (!parsed.success) errors.push({ row: n, message: `Note illisible : ${note}.` });
        else entries.push({ ...base, state: 'graded', value: parsed.data });
      }
    });
    if (entries.length === 0 && errors.length === 0) throw bad('Aucune note dans le fichier.');
    let saved = 0;
    let result = sheet;
    if (entries.length > 0) {
      const res = await this.grades.saveGrades(assessmentId, {
        entries: entries.map(({ row: _row, ...e }) => e),
      });
      saved = res.saved;
      result = res.sheet;
      const rowOf = new Map(entries.map((e) => [e.studentId, e.row]));
      for (const e of res.errors)
        errors.push({ row: rowOf.get(e.studentId) ?? 0, message: e.message });
    }
    return { saved, errors: errors.sort((x, y) => x.row - y.row), sheet: result };
  }
}
