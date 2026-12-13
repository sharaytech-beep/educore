import { HttpStatus, Injectable } from '@nestjs/common';
import type { AlumniRecord, Prisma } from '@educore/database';
import ExcelJS from 'exceljs';
import {
  ALUMNI_IMPORT_COLUMNS,
  alumniImportRowSchema,
  type AlumniImportResult,
  type AlumniRecordDto,
  type AlumniRecordListQuery,
  type AlumniRecordUpdateInput,
  type GraduateConfirmInput,
  type GraduateConfirmResult,
  type GraduationCandidateDto,
  type PaginatedResult,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  currentInstitutionId,
  currentUserId,
  notFound,
  paginated,
  skipTake,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import type { UploadedImage } from '../../core/storage/storage.service';
import { DeliberationGraduatesService } from '../deliberations/deliberations.graduates';
import { StudentsService } from '../students/students.service';
import { AlumniAudit } from './alumni.permissions';
import { AlumniRepository } from './alumni.repository';
import { normalizeName } from './alumni.rules';

const MAX_IMPORT_ROWS = 2_000;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const badFile = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return String(value.getUTCFullYear());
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

export function recordDto(row: AlumniRecord, consented: ReadonlySet<string>): AlumniRecordDto {
  return {
    id: row.id,
    studentId: row.studentId,
    firstName: row.firstName,
    lastName: row.lastName,
    matricule: row.matricule,
    email: row.email,
    phone: row.phone,
    programId: row.programId,
    programName: row.programName,
    graduationYear: row.graduationYear,
    mention: row.mention,
    source: row.source,
    hasAccount: row.userId !== null,
    hasProfile: row.userId !== null && consented.has(row.userId),
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Diplômés (module 23c) : les étudiants admis au dernier niveau (ou passés « diplômé » à la main) sont proposés
 * à la scolarité, qui confirme ; la confirmation passe le dossier à « diplômé » (module 07) et crée la fiche
 * d'ancien. Les anciens d'avant EDUCORE s'importent depuis un fichier Excel.
 */
@Injectable()
export class GraduatesService {
  constructor(
    private readonly repository: AlumniRepository,
    private readonly deliberations: DeliberationGraduatesService,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
  ) {}

  async candidates(): Promise<GraduationCandidateDto[]> {
    const institutionId = currentInstitutionId();
    const [fromResults, manual, recorded] = await Promise.all([
      this.deliberations.candidates(),
      this.repository.manualGraduates(institutionId),
      this.repository.recordedPairs(),
    ]);
    const proposals = new Map<
      string,
      Omit<
        GraduationCandidateDto,
        'matricule' | 'firstName' | 'lastName' | 'blocked' | 'studentStatus'
      >
    >();
    for (const c of fromResults) {
      proposals.set(`${c.studentId}|${c.programId}`, {
        studentId: c.studentId,
        programId: c.programId,
        programName: c.programName,
        graduationYear: c.graduationYear,
        mention: c.mention,
        source: 'deliberation',
      });
    }
    for (const m of manual) {
      const key = `${m.student_id}|${m.program_id}`;
      if (!proposals.has(key))
        proposals.set(key, {
          studentId: m.student_id,
          programId: m.program_id,
          programName: m.program_name,
          graduationYear: Number(m.year),
          mention: null,
          source: 'manual',
        });
    }
    const pending = [...proposals.entries()].filter(([key]) => !recorded.has(key));
    if (pending.length === 0) return [];
    const students = new Map(
      (await this.repository.students(pending.map(([, p]) => p.studentId))).map((s) => [s.id, s]),
    );
    return pending
      .flatMap(([, p]) => {
        const s = students.get(p.studentId);
        if (!s) return [];
        return [
          {
            ...p,
            matricule: s.matricule,
            firstName: s.firstName,
            lastName: s.lastName,
            studentStatus: s.status,
            blocked: s.status !== 'active' && s.status !== 'graduated',
          },
        ];
      })
      .sort(
        (a, b) =>
          b.graduationYear - a.graduationYear ||
          a.programName.localeCompare(b.programName, 'fr') ||
          a.lastName.localeCompare(b.lastName, 'fr'),
      );
  }

  /**
   * Confirme les diplômés cochés : chacun doit être un candidat actuel ; un dossier bloqué (suspendu, exclu…) est
   * ignoré avec son motif. Le tout dans une transaction : dossier « diplômé » et fiche d'ancien vont ensemble.
   */
  async confirm(input: GraduateConfirmInput): Promise<GraduateConfirmResult> {
    // Lu avant la transaction : aucune seconde connexion pendant celle-ci.
    const candidates = new Map(
      (await this.candidates()).map((c) => [`${c.studentId}|${c.programId}`, c]),
    );
    const students = new Map(
      (await this.repository.students(input.items.map((i) => i.studentId))).map((s) => [s.id, s]),
    );
    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    const skipped: GraduateConfirmResult['skipped'] = [];
    let graduated = 0;
    await this.repository.tx(async (tx) => {
      const seen = new Set<string>();
      for (const item of input.items) {
        const key = `${item.studentId}|${item.programId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const candidate = candidates.get(key);
        const student = students.get(item.studentId);
        if (!candidate || !student) {
          skipped.push({ studentId: item.studentId, reason: 'N’est plus à diplômer.' });
          continue;
        }
        if (await this.repository.hasRecord(tx, item.studentId, item.programId)) {
          skipped.push({ studentId: item.studentId, reason: 'Déjà enregistré comme diplômé.' });
          continue;
        }
        const outcome = await this.students.markGraduated(
          tx,
          item.studentId,
          `Diplômé : ${candidate.programName} (${candidate.graduationYear})`,
        );
        if (outcome === 'refused') {
          skipped.push({
            studentId: item.studentId,
            reason: 'Le statut du dossier ne permet pas de le passer « diplômé ».',
          });
          continue;
        }
        await this.repository.createRecord(tx, {
          institutionId,
          studentId: student.id,
          userId: student.userId,
          firstName: student.firstName,
          lastName: student.lastName,
          matricule: student.matricule,
          email: student.email,
          phone: student.phone,
          programId: candidate.programId,
          programName: candidate.programName,
          graduationYear: candidate.graduationYear,
          mention: candidate.mention,
          source: candidate.source,
          deliberationId: null,
          createdById: actor,
        });
        graduated += 1;
      }
      await this.audit.log(
        {
          action: AlumniAudit.graduatesConfirmed,
          entity: 'alumni_record',
          entityId: null,
          after: { graduated, skipped: skipped.length },
        },
        tx,
      );
    });
    return { graduated, skipped };
  }

  // ─── Fiches ───

  private where(query: AlumniRecordListQuery): Prisma.AlumniRecordWhereInput {
    return {
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.year ? { graduationYear: query.year } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.q
        ? {
            OR: [
              { lastName: { contains: query.q, mode: 'insensitive' } },
              { firstName: { contains: query.q, mode: 'insensitive' } },
              { matricule: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { programName: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private async consented(rows: AlumniRecord[]): Promise<Set<string>> {
    const userIds = [...new Set(rows.flatMap((r) => (r.userId ? [r.userId] : [])))];
    if (userIds.length === 0) return new Set();
    return new Set((await this.repository.consentedProfiles(userIds)).map((p) => p.userId));
  }

  async list(query: AlumniRecordListQuery): Promise<PaginatedResult<AlumniRecordDto>> {
    const { skip, take } = skipTake(query);
    const [rows, total] = await this.repository.listRecords(this.where(query), skip, take);
    const consented = await this.consented(rows);
    return paginated(
      rows.map((r) => recordDto(r, consented)),
      total,
      query,
    );
  }

  async exportRows(query: AlumniRecordListQuery, max: number): Promise<AlumniRecordDto[]> {
    const [rows] = await this.repository.listRecords(this.where(query), 0, max);
    const consented = await this.consented(rows);
    return rows.map((r) => recordDto(r, consented));
  }

  private async record(id: string): Promise<AlumniRecord> {
    const row = await this.repository.findRecord(id);
    if (!row) throw notFound('Fiche de diplômé introuvable.');
    return row;
  }

  async update(id: string, input: AlumniRecordUpdateInput): Promise<AlumniRecordDto> {
    const before = await this.record(id);
    const row = await this.repository.updateRecord(id, {
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.mention !== undefined ? { mention: input.mention } : {}),
      updatedById: currentUserId(),
    });
    await this.audit.log({
      action: AlumniAudit.recordUpdated,
      entity: 'alumni_record',
      entityId: id,
      before: { email: before.email, phone: before.phone, mention: before.mention },
      after: input,
    });
    return recordDto(row, await this.consented([row]));
  }

  /** Seule une fiche importée se retire (erreur d'import) ; un diplôme confirmé reste dans l'historique. */
  async remove(id: string): Promise<void> {
    const row = await this.record(id);
    if (row.source !== 'import') {
      throw new ApiException(
        HttpStatus.CONFLICT,
        'RECORD_NOT_REMOVABLE',
        'Un diplôme confirmé ne se supprime pas : corrigez la fiche si besoin.',
      );
    }
    await this.repository.updateRecord(id, { deletedAt: new Date(), updatedById: currentUserId() });
    await this.audit.log({
      action: AlumniAudit.recordRemoved,
      entity: 'alumni_record',
      entityId: id,
      before: { firstName: row.firstName, lastName: row.lastName, programName: row.programName },
    });
  }

  // ─── Import des anciens d'avant EDUCORE ───

  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EDUCORE';
    const sheet = workbook.addWorksheet('Anciens', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.columns = ALUMNI_IMPORT_COLUMNS.map((c) => ({ header: c.header, width: 26 }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E0B3D' } };
    sheet.addRow([
      'NDIAYE',
      'Fatou',
      'Licence en soins infirmiers',
      2019,
      'Bien',
      'IUP-2016-0042',
      'fatou.ndiaye@exemple.sn',
      '+221 77 000 00 00',
    ]);
    const help = workbook.addWorksheet('Aide');
    help.columns = [{ width: 34 }, { width: 90 }];
    help.addRows([
      ['Colonne', 'Règle'],
      ...ALUMNI_IMPORT_COLUMNS.map((c) => [c.header, c.required ? 'Obligatoire' : 'Facultatif']),
      ['', ''],
      [
        'Formation',
        'Code ou intitulé d’une formation d’EDUCORE ; une formation qui n’existe plus est gardée telle quelle.',
      ],
      ['Doublons', 'Une ligne déjà présente (même nom, formation et année) est ignorée.'],
      ['Exemple', 'Supprimez la ligne d’exemple avant l’import.'],
    ]);
    help.getRow(1).font = { bold: true };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async table(upload: UploadedImage | undefined): Promise<string[][]> {
    if (!upload || upload.buffer.length === 0)
      throw badFile('Choisissez un fichier Excel (.xlsx) ou CSV.');
    if (upload.buffer.length > MAX_IMPORT_BYTES)
      throw badFile('Le fichier ne doit pas dépasser 5 Mo.');
    if (upload.buffer.subarray(0, 2).toString('latin1') === 'PK') {
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(upload.buffer as unknown as ArrayBuffer);
      } catch {
        throw badFile('Fichier Excel illisible.');
      }
      const sheet = workbook.worksheets[0];
      if (!sheet) throw badFile('Le classeur est vide.');
      const table: string[][] = [];
      sheet.eachRow({ includeEmpty: true }, (row, n) => {
        table[n - 1] = ALUMNI_IMPORT_COLUMNS.map((_, i) => cellText(row.getCell(i + 1).value));
      });
      return table;
    }
    const text = upload.buffer.toString('utf8').replace(/^\uFEFF/, '');
    const sep = (text.split(/\r?\n/)[0] ?? '').includes(';') ? ';' : ',';
    return text.split(/\r?\n/).map((l) => l.split(sep).map((v) => v.replace(/^"|"$/g, '').trim()));
  }

  /** Import ligne par ligne : les lignes en erreur sont signalées, les doublons ignorés, le reste enregistré. */
  async import(upload: UploadedImage | undefined): Promise<AlumniImportResult> {
    const table = await this.table(upload);
    const header = (table[0] ?? []).map((h) => (h ?? '').toLowerCase());
    if (!header[0]?.startsWith('nom') || !header[1]?.startsWith('prénom')) {
      throw badFile(
        'Utilisez le fichier modèle : la première ligne doit contenir les en-têtes « Nom », « Prénom(s) »…',
      );
    }
    const lines = table
      .map((cells, i) => ({ line: i + 1, cells: cells ?? [] }))
      .slice(1)
      .filter((l) => l.cells.some((c) => !!c));
    if (lines.length === 0) throw badFile('Le fichier ne contient aucune ligne.');
    if (lines.length > MAX_IMPORT_ROWS)
      throw badFile(`${MAX_IMPORT_ROWS} lignes au plus par import.`);

    const [programs, existing] = await Promise.all([
      this.repository.programs(),
      this.repository.importKeys(),
    ]);
    const byCode = new Map(programs.map((p) => [normalizeName(p.code), p]));
    const byName = new Map(programs.map((p) => [normalizeName(p.name), p]));
    const key = (last: string, first: string, program: string, year: number) =>
      `${normalizeName(last)}|${normalizeName(first)}|${normalizeName(program)}|${year}`;
    const known = new Set(
      existing.map((e) => key(e.lastName, e.firstName, e.programName, e.graduationYear)),
    );

    const institutionId = currentInstitutionId();
    const actor = currentUserId();
    const errors: AlumniImportResult['errors'] = [];
    const data: Prisma.AlumniRecordCreateManyInput[] = [];
    let duplicates = 0;
    for (const { line, cells } of lines) {
      const raw = Object.fromEntries(ALUMNI_IMPORT_COLUMNS.map((c, j) => [c.key, cells[j] ?? '']));
      const parsed = alumniImportRowSchema.safeParse(raw);
      if (!parsed.success) {
        const issue = parsed.error.issues[0]!;
        const column = ALUMNI_IMPORT_COLUMNS.find((c) => c.key === issue.path[0]);
        errors.push({ line, message: `${column?.header ?? 'Ligne'} : ${issue.message}` });
        continue;
      }
      const row = parsed.data;
      const program =
        byCode.get(normalizeName(row.program)) ?? byName.get(normalizeName(row.program));
      const programName = program?.name ?? row.program;
      const k = key(row.lastName, row.firstName, programName, row.graduationYear);
      if (known.has(k)) {
        duplicates += 1;
        continue;
      }
      known.add(k);
      data.push({
        institutionId,
        firstName: row.firstName,
        lastName: row.lastName.toUpperCase(),
        matricule: row.matricule ?? null,
        email: row.email ?? null,
        phone: row.phone ?? null,
        programId: program?.id ?? null,
        programName,
        graduationYear: row.graduationYear,
        mention: row.mention ?? null,
        source: 'import',
        createdById: actor,
      });
    }
    await this.repository.tx(async (tx) => {
      if (data.length > 0) await this.repository.createRecords(tx, data);
      await this.audit.log(
        {
          action: AlumniAudit.imported,
          entity: 'alumni_record',
          entityId: null,
          after: { created: data.length, duplicates, errors: errors.length },
        },
        tx,
      );
    });
    return { created: data.length, duplicates, errors };
  }
}
