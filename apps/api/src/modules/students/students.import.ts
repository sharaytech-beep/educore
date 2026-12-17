import { HttpStatus, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  STUDENT_IMPORT_COLUMNS,
  studentSchema,
  type ClassDto,
  type ImportMode,
  type ImportPreview,
  type ImportResult,
  type ImportRowReport,
  type StudentInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import { ApiException } from '../../core/errors/api-exception';
import type { UploadedImage } from '../../core/storage/storage.service';
import { StructureService } from '../academics/structure.service';
import { EnrollmentsService, type Placement } from './enrollments.service';
import { StudentsAudit } from './students.events';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

const MAX_ROWS = 2_000;
const MAX_BYTES = 5 * 1024 * 1024;

type ColumnKey = (typeof STUDENT_IMPORT_COLUMNS)[number]['key'];

interface ParsedRow {
  line: number;
  raw: Record<ColumnKey, string>;
}

interface CheckedRow extends ImportRowReport {
  student: StudentInput | null;
  klass: ClassDto | null;
}

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

/** JJ/MM/AAAA (ou date Excel) → AAAA-MM-JJ ; `undefined` si illisible. */
function isoFromCell(value: string): string | null | undefined {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if (!m) return undefined;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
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
 * Import d'étudiants depuis le fichier modèle (Excel ou CSV) : aperçu avec les erreurs ligne par ligne et les
 * doublons probables, puis import « tout ou rien » ou « ligne par ligne » (les lignes en erreur sont ignorées).
 */
@Injectable()
export class StudentsImportService {
  constructor(
    private readonly students: StudentsService,
    private readonly enrollments: EnrollmentsService,
    private readonly structure: StructureService,
    private readonly repository: StudentsRepository,
    private readonly audit: AuditService,
  ) {}

  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EDUCORE';
    const sheet = workbook.addWorksheet('Étudiants', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = STUDENT_IMPORT_COLUMNS.map((c) => ({ header: c.header, width: 24 }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E0B3D' } };
    sheet.addRow([
      'DIOP',
      'Awa',
      '14/03/2005',
      'Dakar',
      'F',
      'Sénégalaise',
      '+221 77 000 00 00',
      'awa.diop@exemple.sn',
      'Dakar',
      '',
    ]);
    const help = workbook.addWorksheet('Aide');
    help.columns = [{ width: 34 }, { width: 80 }];
    help.addRows([
      ['Colonne', 'Règle'],
      ...STUDENT_IMPORT_COLUMNS.map((c) => [c.header, c.required ? 'Obligatoire' : 'Facultatif']),
      ['', ''],
      [
        'Code de la classe',
        'Code d’une classe de l’année choisie à l’import : l’étudiant y est inscrit (première inscription).',
      ],
      ['Exemple', 'Supprimez la ligne d’exemple avant l’import.'],
    ]);
    help.getRow(1).font = { bold: true };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async parse(upload: UploadedImage | undefined): Promise<ParsedRow[]> {
    if (!upload || upload.buffer.length === 0)
      throw bad('Choisissez un fichier Excel (.xlsx) ou CSV.');
    if (upload.buffer.length > MAX_BYTES) throw bad('Le fichier ne doit pas dépasser 5 Mo.');
    const isXlsx = upload.buffer.subarray(0, 2).toString('latin1') === 'PK';
    let table: string[][];
    if (isXlsx) {
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(upload.buffer as unknown as ArrayBuffer);
      } catch {
        throw bad('Fichier Excel illisible.');
      }
      const sheet = workbook.worksheets[0];
      if (!sheet) throw bad('Le classeur est vide.');
      table = [];
      sheet.eachRow({ includeEmpty: true }, (row, n) => {
        table[n - 1] = STUDENT_IMPORT_COLUMNS.map((_, i) => cellText(row.getCell(i + 1).value));
      });
    } else {
      const text = upload.buffer.toString('utf8').replace(/^\uFEFF/, '');
      const sep = (text.split(/\r?\n/)[0] ?? '').includes(';') ? ';' : ',';
      table = text
        .split(/\r?\n/)
        .map((l) => l.split(sep).map((v) => v.replace(/^"|"$/g, '').trim()));
    }
    const header = (table[0] ?? []).map((h) => (h ?? '').toLowerCase());
    if (!header[0]?.startsWith('nom') || !header[1]?.startsWith('prénom')) {
      throw bad(
        'Utilisez le fichier modèle : la première ligne doit contenir les en-têtes « Nom », « Prénom(s) »…',
      );
    }
    const rows: ParsedRow[] = [];
    for (let i = 1; i < table.length; i++) {
      const cells = table[i] ?? [];
      if (cells.every((c) => !c)) continue;
      rows.push({
        line: i + 1,
        raw: Object.fromEntries(
          STUDENT_IMPORT_COLUMNS.map((c, j) => [c.key, cells[j] ?? '']),
        ) as Record<ColumnKey, string>,
      });
    }
    if (rows.length === 0) throw bad('Le fichier ne contient aucune ligne.');
    if (rows.length > MAX_ROWS) throw bad(`${MAX_ROWS} lignes au plus par import.`);
    return rows;
  }

  private async classesByCode(academicYearId: string | undefined): Promise<Map<string, ClassDto>> {
    if (!academicYearId) return new Map();
    const result = await this.structure.listClasses({
      academicYearId,
      page: 1,
      pageSize: 1000,
      includeArchived: false,
    });
    return new Map(result.data.map((c) => [c.code.toUpperCase(), c]));
  }

  /** Contrôle chaque ligne : champs, date, classe (et sa capacité), doublons en base et dans le fichier. */
  private async check(
    rows: ParsedRow[],
    academicYearId: string | undefined,
    classId?: string,
  ): Promise<CheckedRow[]> {
    const classes = await this.classesByCode(academicYearId);
    const target = classId ? await this.structure.getClass(classId) : null;
    if (target && target.academicYearId !== academicYearId)
      throw bad('La classe choisie n’appartient pas à l’année choisie.');
    if (target) classes.set(target.code.toUpperCase(), target);
    const perClass = new Map<string, number>();
    const seen = new Map<string, number>();
    const checked: CheckedRow[] = [];
    for (const { line, raw } of rows) {
      const errors: string[] = [];
      const birthDate = isoFromCell(raw.birthDate);
      if (birthDate === undefined) errors.push('Date de naissance illisible (JJ/MM/AAAA attendu).');
      const sex = raw.sex.toUpperCase();
      if (sex && sex !== 'F' && sex !== 'M') errors.push('Sexe : F ou M.');
      const parsed = studentSchema.safeParse({
        lastName: raw.lastName,
        firstName: raw.firstName,
        birthDate: birthDate || null,
        birthPlace: raw.birthPlace,
        sex: sex === 'F' || sex === 'M' ? sex : null,
        nationality: raw.nationality,
        phone: raw.phone,
        email: raw.email,
        address: raw.address,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const col = STUDENT_IMPORT_COLUMNS.find((c) => c.key === issue.path[0]);
          errors.push(`${col?.header ?? String(issue.path[0])} : ${issue.message}`);
        }
      }
      let klass: ClassDto | null = null;
      if (raw.classCode) {
        if (!academicYearId)
          errors.push('Choisissez l’année académique pour inscrire dans une classe.');
        else {
          klass = classes.get(raw.classCode.toUpperCase()) ?? null;
          if (!klass) errors.push(`Classe « ${raw.classCode} » inconnue pour cette année.`);
        }
      } else klass = target;
      if (klass) perClass.set(klass.id, (perClass.get(klass.id) ?? 0) + 1);
      const duplicates: string[] = [];
      if (parsed.success) {
        const key =
          `${parsed.data.lastName}|${parsed.data.firstName}|${parsed.data.birthDate ?? ''}`.toLowerCase();
        const previous = seen.get(key);
        if (previous) errors.push(`Même étudiant que la ligne ${previous}.`);
        else seen.set(key, line);
        const found = await this.students.duplicates({
          firstName: parsed.data.firstName,
          lastName: parsed.data.lastName,
          birthDate: parsed.data.birthDate ?? undefined,
          phone: parsed.data.phone ?? undefined,
          email: parsed.data.email ?? undefined,
        });
        duplicates.push(
          ...found.map((d) => `${d.name} (${d.matricule}) : ${d.reasons.join(', ')}`),
        );
        if (found.length > 0) errors.push('Dossier ressemblant déjà enregistré.');
      }
      checked.push({
        line,
        name: `${raw.lastName.toUpperCase()} ${raw.firstName}`.trim(),
        errors,
        duplicates,
        student: parsed.success && errors.length === 0 ? parsed.data : null,
        klass,
      });
    }
    for (const [classId, count] of perClass) {
      const klass = [...classes.values()].find((c) => c.id === classId)!;
      if (klass.capacity === null) continue;
      const free = klass.capacity - (await this.repository.countClassEnrollments(classId));
      if (count > free) {
        for (const row of checked.filter((r) => r.klass?.id === classId)) {
          row.errors.push(
            `Classe ${klass.name} : ${Math.max(free, 0)} place(s) libre(s) pour ${count} ligne(s).`,
          );
          row.student = null;
        }
      }
    }
    return checked;
  }

  private report(rows: CheckedRow[]): ImportRowReport[] {
    return rows.map(({ line, name, errors, duplicates }) => ({ line, name, errors, duplicates }));
  }

  async preview(
    upload: UploadedImage | undefined,
    academicYearId?: string,
    classId?: string,
  ): Promise<ImportPreview> {
    const checked = await this.check(await this.parse(upload), academicYearId, classId);
    const valid = checked.filter((r) => r.student).length;
    return {
      total: checked.length,
      valid,
      invalid: checked.length - valid,
      rows: this.report(checked),
    };
  }

  async commit(
    upload: UploadedImage | undefined,
    mode: ImportMode,
    academicYearId?: string,
    classId?: string,
  ): Promise<ImportResult> {
    const checked = await this.check(await this.parse(upload), academicYearId, classId);
    const invalid = checked.filter((r) => !r.student);
    if (mode === 'all_or_nothing' && invalid.length > 0) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'IMPORT_INVALID',
        `${invalid.length} ligne(s) en erreur : rien n’a été importé. Corrigez le fichier ou importez ligne par ligne.`,
        { rows: this.report(checked) },
      );
    }
    const placements = new Map<string, Placement>();
    for (const row of checked) {
      if (row.student && row.klass && !placements.has(row.klass.id)) {
        placements.set(
          row.klass.id,
          await this.enrollments.placement({
            academicYearId: row.klass.academicYearId,
            programId: row.klass.programId,
            levelId: row.klass.levelId,
            classId: row.klass.id,
            specializationId: row.klass.specializationId,
          }),
        );
      }
    }
    const valid = checked.filter((r) => r.student);
    let created = 0;
    let enrolled = 0;
    const importRow = async (
      row: CheckedRow,
      tx: Parameters<Parameters<StudentsRepository['tx']>[0]>[0],
    ) => {
      const placement = row.klass ? placements.get(row.klass.id) : undefined;
      await this.students.createImported(tx, row.student!, placement ?? null);
      created++;
      if (placement) enrolled++;
    };
    if (mode === 'all_or_nothing') {
      await this.repository.tx(async (tx) => {
        for (const row of valid) await importRow(row, tx);
      });
    } else {
      for (const row of valid) {
        try {
          await this.repository.tx((tx) => importRow(row, tx));
        } catch (error) {
          if (!(error instanceof ApiException)) throw error;
          row.errors.push(error.message);
          row.student = null;
        }
      }
    }
    await this.audit.log({
      action: StudentsAudit.imported,
      entity: 'student',
      after: { mode, created, enrolled, skipped: checked.length - created },
    });
    return { created, enrolled, skipped: checked.length - created, rows: this.report(checked) };
  }
}
