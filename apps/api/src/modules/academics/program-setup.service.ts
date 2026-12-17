import { HttpStatus, Injectable } from '@nestjs/common';
import {
  PROGRAM_FORMATS,
  PROGRAM_FORMAT_PRESETS,
  PROGRAM_IMPORT_COLUMNS,
  programSetupSchema,
  suggestProgramCode,
  type ProgramFormat,
  type ProgramImportInput,
  type ProgramImportResultDto,
  type ProgramImportRowDto,
  type ProgramSetupInput,
} from '@educore/validation';
import ExcelJS from 'exceljs';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  isUniqueViolation,
} from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import { readWorkbook } from '../../core/export/xlsx-read';
import type { UploadedImage } from '../../core/storage/storage.service';
import { SitesService } from '../institution/sites.service';
import { AcademicsEvents } from './academics.events';
import {
  classNames,
  freeCode,
  matchDegree,
  normalize,
  readFormat,
  readProgramRows,
} from './program-setup';
import { StructureRepository } from './structure.repository';
import { StructureService } from './structure.service';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 200;

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

/**
 * Création simplifiée d'une filière (D-110) : le type choisi (licence, 10 mois…) donne le diplôme, les niveaux et le
 * nombre de bulletins ; les classes de l'année sont créées en même temps. Même chose en série depuis un fichier Excel.
 */
@Injectable()
export class ProgramSetupService {
  constructor(
    private readonly repository: StructureRepository,
    private readonly structure: StructureService,
    private readonly sites: SitesService,
    private readonly audit: AuditService,
  ) {}

  async create(input: ProgramSetupInput): Promise<{ id: string; classes: number }> {
    const taken = new Set((await this.repository.programKeys()).map((p) => p.code.toLowerCase()));
    if (taken.has(input.code.toLowerCase())) {
      throw conflict('CODE_TAKEN', 'Ce code est déjà utilisé par une autre filière.');
    }
    const [created] = await this.write([input]);
    return created!;
  }

  /** Enregistre les filières dans une seule transaction : tout ou rien. */
  private async write(
    inputs: ProgramSetupInput[],
  ): Promise<Array<{ id: string; classes: number }>> {
    const institutionId = currentInstitutionId();
    const userId = currentUserId();
    const codesByYear = new Map<string, Set<string>>();
    for (const input of inputs) {
      if (!input.academicYearId || input.classesPerLevel === 0) continue;
      if (codesByYear.has(input.academicYearId)) continue;
      await this.structure.writableYear(input.academicYearId);
      const codes = await this.repository.classCodes(input.academicYearId);
      codesByYear.set(input.academicYearId, new Set(codes.map((c) => c.toLowerCase())));
    }
    for (const id of new Set(inputs.map((i) => i.campusId))) {
      if (id) await this.sites.getCampus(id);
    }
    const degrees = await this.repository.allDegrees();
    const degreeCodes = new Set(degrees.map((d) => d.code.toLowerCase()));
    try {
      return await this.repository.tx(async (tx) => {
        const result: Array<{ id: string; classes: number }> = [];
        for (const input of inputs) {
          const preset = PROGRAM_FORMAT_PRESETS[input.format];
          let degree = matchDegree(input.format, degrees);
          if (!degree) {
            degree = await this.repository.createDegreeIn(tx, {
              ...preset.degree,
              code: freeCode(preset.degree.code, degreeCodes),
              institutionId,
              createdById: userId,
            });
            degrees.push(degree);
            await this.audit.log(
              {
                action: AcademicsEvents.degreeCreated,
                entity: 'degree',
                entityId: degree.id,
                after: preset.degree,
              },
              tx,
            );
          }
          const yearId = input.academicYearId;
          const codes = yearId ? codesByYear.get(yearId) : undefined;
          const { program, classes } = await this.repository.createProgramTree(
            tx,
            {
              program: {
                degreeId: degree.id,
                code: input.code,
                name: input.name,
                type: preset.type,
              },
              levels: preset.levels.map((level, i) => ({
                ...level,
                rank: i + 1,
                classes:
                  yearId && codes
                    ? classNames(input.code, level, input.classesPerLevel).map((c) => ({
                        academicYearId: yearId,
                        campusId: input.campusId ?? null,
                        capacity: input.capacity ?? null,
                        name: c.name,
                        code: freeCode(c.code, codes),
                      }))
                    : [],
              })),
            },
            institutionId,
            userId,
          );
          await this.audit.log(
            {
              action: AcademicsEvents.programCreated,
              entity: 'program',
              entityId: program.id,
              after: { ...input, levels: preset.levels.length, classes },
            },
            tx,
          );
          result.push({ id: program.id, classes });
        }
        return result;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw conflict(
          'CODE_TAKEN',
          'Un code vient d’être utilisé par quelqu’un d’autre : réessayez.',
        );
      }
      throw error;
    }
  }

  /** Fichier à remplir : une ligne par filière, type choisi dans une liste déroulante. */
  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EDUCORE';
    const sheet = workbook.addWorksheet('Filières', { views: [{ state: 'frozen', ySplit: 1 }] });
    const widths = [46, 14, 26, 20, 20];
    sheet.columns = PROGRAM_IMPORT_COLUMNS.map((c, i) => ({ header: c.header, width: widths[i] }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E0B3D' } };
    const labels = PROGRAM_FORMATS.map((f) => PROGRAM_FORMAT_PRESETS[f].label);
    for (let r = 2; r <= MAX_ROWS + 1; r++) {
      sheet.getCell(r, 3).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`"${labels.join(',')}"`],
        showErrorMessage: true,
        errorTitle: 'Type de formation',
        error: 'Choisissez un type dans la liste.',
      };
    }
    const help = workbook.addWorksheet('Aide');
    help.columns = [{ width: 28 }, { width: 90 }];
    help.addRows([
      ['Colonne', 'Comment la remplir'],
      [
        'Nom de la filière',
        'Obligatoire. Exemple : Licence en Sciences Infirmières et Obstétricales.',
      ],
      ['Code', 'Facultatif : proposé d’après le nom s’il est vide. Exemple : LSIO.'],
      [
        'Type de formation',
        `Obligatoire : ${PROGRAM_FORMATS.map((f) => `${PROGRAM_FORMAT_PRESETS[f].label} (${PROGRAM_FORMAT_PRESETS[f].summary})`).join(' ; ')}.`,
      ],
      [
        'Classes par niveau',
        'Facultatif : 1 si la case est vide, 0 pour ne créer aucune classe. Les classes sont créées pour l’année choisie à l’import.',
      ],
      ['Places par classe', 'Facultatif.'],
    ]);
    help.getRow(1).font = { bold: true };
    help.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** Aperçu (`apply` faux) ou enregistrement. Les filières déjà enregistrées sont ignorées, jamais modifiées. */
  async import(
    upload: UploadedImage | undefined,
    input: ProgramImportInput,
  ): Promise<ProgramImportResultDto> {
    if (!upload || upload.buffer.length === 0) throw bad('Choisissez un fichier Excel (.xlsx).');
    if (upload.buffer.length > MAX_BYTES) throw bad('Le fichier ne doit pas dépasser 5 Mo.');
    const sheets = await readWorkbook(upload.buffer);
    const lines = sheets.map((s) => readProgramRows(s.rows)).find((r) => r !== null);
    if (!lines) {
      throw bad(
        'Colonnes « Nom de la filière » et « Type de formation » introuvables : utilisez le modèle EDUCORE.',
      );
    }
    if (lines.length === 0) throw bad('Le fichier ne contient aucune filière.');
    if (lines.length > MAX_ROWS) throw bad(`${MAX_ROWS} filières au plus par import.`);

    const existing = await this.repository.programKeys();
    const names = new Set(existing.map((p) => normalize(p.name)));
    const existingCodes = new Set(existing.map((p) => p.code.toLowerCase()));
    const taken = new Set(existingCodes);
    const explicit = new Map<string, number>();
    const seen = new Map<string, number>();
    const rows: ProgramImportRowDto[] = [];
    const inputs: ProgramSetupInput[] = [];
    // Les codes écrits dans le fichier sont réservés avant de proposer ceux qui manquent.
    for (const l of lines) if (l.code) taken.add(l.code.toLowerCase());
    for (const l of lines) {
      const format: ProgramFormat | null = readFormat(l.format);
      const row: ProgramImportRowDto = {
        line: l.line,
        name: l.name,
        code: l.code,
        format,
        classes: 0,
        status: 'create',
        errors: [],
      };
      rows.push(row);
      const key = normalize(l.name);
      if (names.has(key) || (l.code && existingCodes.has(l.code.toLowerCase()))) {
        row.status = 'exists';
        continue;
      }
      if (!format) {
        row.errors.push(
          l.format
            ? `Type « ${l.format} » inconnu : Licence, Formation de 10 mois, Formation de 2 ans ou Master.`
            : 'Type de formation manquant.',
        );
      }
      const same = key ? seen.get(key) : undefined;
      if (same) row.errors.push(`Même filière que la ligne ${same}.`);
      else if (key) seen.set(key, l.line);
      if (l.code) {
        const line = explicit.get(l.code.toLowerCase());
        if (line) row.errors.push(`Même code que la ligne ${line}.`);
        else explicit.set(l.code.toLowerCase(), l.line);
      }
      const parsed = programSetupSchema.safeParse({
        name: l.name,
        code: l.code || freeCode(suggestProgramCode(l.name) || 'FIL', taken, 12),
        format: format ?? 'licence',
        academicYearId: input.academicYearId ?? null,
        classesPerLevel: l.classes === '' ? 1 : l.classes,
        capacity: l.capacity === '' ? null : l.capacity,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const column = { name: 'Nom', code: 'Code' }[String(issue.path[0])];
          row.errors.push(column ? `${column} : ${issue.message}` : issue.message);
        }
      }
      if (row.errors.length > 0 || !parsed.success) {
        row.status = 'error';
        continue;
      }
      row.code = parsed.data.code;
      row.classes = input.academicYearId
        ? parsed.data.classesPerLevel * PROGRAM_FORMAT_PRESETS[parsed.data.format].levels.length
        : 0;
      inputs.push(parsed.data);
    }
    const result: ProgramImportResultDto = { applied: false, created: 0, classesCreated: 0, rows };
    if (!input.apply) return result;
    const wrong = rows.filter((r) => r.status === 'error').length;
    if (wrong > 0) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'IMPORT_INVALID',
        `${wrong} ligne(s) à corriger : rien n’a été enregistré.`,
      );
    }
    const created = inputs.length > 0 ? await this.write(inputs) : [];
    const classesCreated = created.reduce((sum, c) => sum + c.classes, 0);
    await this.audit.log({
      action: AcademicsEvents.programsImported,
      entity: 'program',
      after: { created: created.length, classes: classesCreated, codes: inputs.map((i) => i.code) },
    });
    return { applied: true, created: created.length, classesCreated, rows };
  }
}
