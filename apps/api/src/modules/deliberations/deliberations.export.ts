import { Injectable } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import type { PeriodResult } from '@educore/shared';
import {
  DEFAULT_PROMOTION_EXPORT,
  PERIOD_STATUS_LABELS,
  UNIT_STATUS_LABELS,
  fillPattern,
  promotionExportFormatSchema,
  type ClassDto,
  type CursusAttestationsDto,
  type PromotionExportFormat,
  type PromotionPersonValue,
  type PromotionResultValue,
  type PromotionUnitValue,
  type StudentDetail,
} from '@educore/validation';
import ExcelJS from 'exceljs';
import { AuditService } from '../../core/audit/audit.service';
import { conflict, currentInstitutionId, currentUserId } from '../../core/common';
import { StructureService } from '../academics/structure.service';
import { GradesService } from '../grades/grades.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsService } from '../students/students.service';
import { shortYears } from './deliberation-cursus';
import { mentionFor } from './deliberation-rules';
import { DeliberationDocumentsService } from './deliberations.documents';
import { DeliberationsAudit as A } from './deliberations.permissions';
import { DeliberationsRepository, type ResultRow } from './deliberations.repository';
import {
  DeliberationsService,
  type DeliberationSnapshot,
  type ResultDetails,
} from './deliberations.service';

/** Nombre au format du classeur : texte à deux décimales, virgule (« 12,00 »). */
const fr = (n: number | null | undefined): string =>
  n === null || n === undefined
    ? ''
    : // Arrondi au plus proche, la moitié vers le haut (comme le tableur) : 12,725 → 12,73.
      (Math.round(n * 100 + 1e-7) / 100).toFixed(2).replace('.', ',');
const num = (v: Prisma.Decimal | null): number | null => (v === null ? null : Number(v.toString()));

type Cell = string | number | null;

/** Chiffres de fin du matricule (2223LSIO-I042 → 42) ; sans chiffres, à la fin. */
const trailingNumber = (matricule: string): number => {
  const m = /(\d+)\D*$/.exec(matricule);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
};

/** Résultat retenu d'un étudiant pour une période ou l'année : rattrapage s'il existe, sinon session normale. */
interface Retained {
  result: ResultRow;
  snapshot: DeliberationSnapshot;
}

/** Un semestre du cursus, avec les résultats retenus de ses étudiants. */
interface SemesterSheet {
  year: number;
  /** Numéro du semestre dans le cursus (1 à 6 pour une licence). */
  semester: number;
  /** Période dans l'année (1, 2). */
  periodIndex: number;
  academicYearName: string;
  lastOfYear: boolean;
  snapshot: DeliberationSnapshot;
  rows: Retained[];
  /** Résultats annuels retenus de l'année, par étudiant. */
  years: Map<string, Retained>;
  /** Notes absentes (« ABS ») : étudiant|matière. */
  absent: Set<string>;
}

/**
 * Export Excel d'une promotion au format de l'établissement (docs/modules/24-import-promotions.md) : un onglet par
 * semestre du cursus (résultats validés, figés à la délibération), puis attestations de réussite et diplômes au
 * dernier niveau. Le format (onglets, en-têtes, titres) est réglé par l'établissement ; rien n'est recalculé.
 */
@Injectable()
export class PromotionExportService {
  constructor(
    private readonly service: DeliberationsService,
    private readonly repository: DeliberationsRepository,
    private readonly documents: DeliberationDocumentsService,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly students: StudentsService,
    private readonly grades: GradesService,
    private readonly audit: AuditService,
  ) {}

  // ─── Format ───

  async format(): Promise<PromotionExportFormat> {
    const row = await this.repository.settings();
    const parsed = promotionExportFormatSchema.safeParse(row?.promotionExport);
    return parsed.success ? parsed.data : DEFAULT_PROMOTION_EXPORT;
  }

  async updateFormat(input: PromotionExportFormat): Promise<PromotionExportFormat> {
    await this.service.assertManager();
    const before = await this.format();
    const settings = await this.service.settings();
    await this.repository.tx(async (tx) => {
      await this.repository.savePromotionExport(tx, currentInstitutionId(), input, {
        mentions: settings.mentions as never,
        borderlineMargin: String(settings.borderlineMargin),
        retakeEnabled: settings.retakeEnabled,
        appreciations: settings.appreciations as never,
        bulletinTemplate: settings.bulletinTemplate,
        updatedById: currentUserId(),
      });
      await this.audit.log(
        { action: A.settingsUpdated, entity: 'deliberation_settings', before, after: input },
        tx,
      );
    });
    return this.format();
  }

  // ─── Export ───

  /** Classeur de la promotion qui termine l'année de cette délibération annuelle. */
  async export(deliberationId: string): Promise<{ buffer: Buffer; fileName: string }> {
    const detail = await this.service.get(deliberationId);
    if (detail.kind !== 'year') {
      throw conflict(
        'NOT_YEAR',
        'L’export d’une promotion se fait depuis la délibération annuelle.',
      );
    }
    if (!detail.can.documents) {
      throw conflict(
        'NOT_VALIDATED',
        'L’export d’une promotion se fait après la validation officielle de la délibération.',
      );
    }
    const format = await this.format();
    const klass = await this.structure.getClass(detail.classId);
    const program = await this.structure.getProgram(klass.programId);
    const level = program.levels.find((l) => l.id === klass.levelId);
    if (!level) throw conflict('NO_LEVEL', 'Le niveau de la classe est introuvable.');
    const sheets = await this.semesters(klass, program, level.rank, format.order);
    if (sheets.length === 0) {
      throw conflict('EMPTY', 'Aucun semestre validé pour cette promotion.');
    }

    const people = new Map<string, StudentDetail>();
    const person = async (id: string) => {
      let s = people.get(id);
      if (!s) {
        s = await this.students.get(id);
        people.set(id, s);
      }
      return s;
    };
    const settings = await this.service.settings();
    const finalRank = Math.max(...program.levels.map((l) => l.rank));
    /** Mention selon la moyenne (semestre, année) ; sous le premier seuil, le libellé réglé. */
    const mentionOf = (average: number | null) =>
      average === null
        ? ''
        : (mentionFor(average, 'admitted', settings.mentions) ?? format.belowMention);
    const promotion = shortYears(sheets[0]!.academicYearName);
    const code = program.code;
    const cut = code.lastIndexOf('-');
    const codeParts = {
      programCode: code,
      codeRoot: cut > 0 ? code.slice(0, cut) : code,
      codeSuffix: cut > 0 ? code.slice(cut) : '',
    };

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'EDUCORE';
    for (const sheet of sheets) {
      const name = this.sheetName(
        fillPattern(format.semesters.sheet, { semester: sheet.semester, year: sheet.year }),
        workbook,
      );
      const ws = workbook.addWorksheet(name, { views: [{ zoomScale: 80 }] });
      const units = sheet.snapshot.structure
        .filter((p) => p.index === sheet.periodIndex)
        .flatMap((p) => p.units);
      const placeholders = { semester: sheet.semester, year: sheet.year };
      const headers: string[] = [
        ...format.semesters.identity.map((c) => c.header),
        ...units.flatMap((u) => [
          ...u.subjects.map((s) => s.code),
          ...format.semesters.unit.map((c) =>
            fillPattern(c.header, { ...placeholders, ue: u.code }),
          ),
        ]),
        ...format.semesters.semester.map((c) => fillPattern(c.header, placeholders)),
        ...(sheet.lastOfYear
          ? format.semesters.year.map((c) => fillPattern(c.header, placeholders))
          : []),
      ];
      const firstSubjectKey = sheet.snapshot.components.find(
        (c) => (c.level ?? 'subject') === 'subject',
      )?.key;
      const rows: Cell[][] = [];
      let index = 0;
      for (const { result } of sheet.rows) {
        const student = await person(result.studentId);
        const words = this.words(student);
        const values = {
          ...codeParts,
          ...placeholders,
          ...words,
          years: shortYears(sheet.academicYearName),
          promotion,
        };
        const identity: Record<PromotionPersonValue, Cell> = {
          ...this.personBase(++index, student, values, format.semesters),
          number: '',
          cursusDecision: '',
          cursusAverage: '',
          cursusMention: '',
          concerned: words.concerned,
        };
        const details = result.details as unknown as ResultDetails;
        const period = details.result?.periods[0] as PeriodResult | undefined;
        const line: Cell[] = format.semesters.identity.map((c) => identity[c.value]);
        for (const u of units) {
          const ur = period?.units.find((x) => x.id === u.id);
          for (const s of u.subjects) {
            const sr = ur?.subjects.find((x) => x.id === s.lineId);
            const mark = firstSubjectKey ? sr?.marks[firstSubjectKey] : sr?.average;
            line.push(
              sheet.absent.has(`${result.studentId}|${s.subjectId}`)
                ? format.absentText
                : fr(mark ?? null),
            );
          }
          const subject = ur?.components?.find((c) => c.level === 'subject') ?? null;
          const exam = ur?.components?.find((c) => c.level === 'unit') ?? null;
          const examAbsent = sheet.absent.has(`${result.studentId}|${u.id}`);
          const unitValues: Record<PromotionUnitValue, Cell> = {
            subjectMark: fr(subject?.mark),
            subjectWeighted: fr(subject?.weighted),
            unitMark: examAbsent ? format.absentText : fr(exam?.mark),
            unitWeighted: fr(exam?.weighted),
            firstSession: examAbsent ? format.absentText : fr(ur?.firstSessionAverage),
            retake: ur?.retakeApplied ? fr(ur.retakeMark) : ' ',
            mark: fr(ur?.average),
            credits: ur ? fr(ur.creditsEarned) : '',
            decision: ur ? UNIT_STATUS_LABELS[ur.status] : '',
          };
          for (const c of format.semesters.unit) line.push(unitValues[c.value]);
        }
        const average = num(result.finalAverage) ?? num(result.average);
        const semesterValues: Record<PromotionResultValue, Cell> = {
          average: fr(average),
          mention: mentionOf(average),
          credits: fr(result.creditsEarned),
          decision: period ? PERIOD_STATUS_LABELS[period.status] : '',
        };
        for (const c of format.semesters.semester) line.push(semesterValues[c.value]);
        if (sheet.lastOfYear) {
          const y = sheet.years.get(result.studentId)?.result;
          const yearValues: Record<PromotionResultValue, Cell> = {
            average: y ? fr(num(y.finalAverage) ?? num(y.average)) : '',
            mention: y ? mentionOf(num(y.finalAverage) ?? num(y.average)) : '',
            credits: y ? fr(y.creditsEarned) : '',
            decision: y
              ? fillPattern(
                  y.decision === 'admitted' && sheet.year === finalRank
                    ? format.yearDecisions.finalAdmitted
                    : format.yearDecisions[y.decision],
                  values,
                )
              : '',
          };
          for (const c of format.semesters.year) line.push(yearValues[c.value]);
        }
        rows.push(line);
      }
      this.fill(ws, headers, rows, 40, format.semesters.identity.length);
    }

    if (level.rank === finalRank) {
      for (const kind of ['attestation', 'diploma'] as const) {
        const conf = format[kind];
        if (!conf.enabled) continue;
        const list: CursusAttestationsDto = await this.documents.cursusDocuments(
          deliberationId,
          kind,
        );
        const ws = workbook.addWorksheet(this.sheetName(conf.sheet, workbook), {
          views: [{ zoomScale: 80 }],
        });
        const rows: Cell[][] = [];
        // Documents déjà émis : seuls les étudiants retenus par l'établissement ; sinon tous les admis.
        const listed = list.rows.some((r) => r.number)
          ? list.rows.filter((r) => r.number)
          : list.rows;
        for (const [i, r] of listed.entries()) {
          const student = await person(r.studentId);
          const words = this.words(student);
          const values = {
            ...codeParts,
            ...words,
            years: shortYears(list.academicYearName),
            promotion,
            number: r.number ?? '',
          };
          const cells: Record<PromotionPersonValue, Cell> = {
            ...this.personBase(i + 1, student, values, conf),
            number: r.number ?? '',
            cursusDecision: fillPattern(conf.decision, values),
            cursusAverage: r.average,
            cursusMention: r.mention ?? '',
            concerned: words.concerned,
          };
          rows.push(conf.columns.map((c) => cells[c.value]));
        }
        this.fill(
          ws,
          conf.columns.map((c) => c.header),
          rows,
          36,
          conf.columns.length,
        );
      }
    }

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    await this.audit.log({
      action: A.promotionExported,
      entity: 'deliberation',
      entityId: deliberationId,
      after: { semesters: sheets.length },
    });
    const file = `P${promotion}${code}`.replace(/[^A-Za-z0-9_-]+/g, '_');
    return { buffer, fileName: `${file}_Relevés de notes.xlsx` };
  }

  /**
   * Semestres de la promotion : pour chaque niveau jusqu'à celui de la classe, les classes de la formation de l'année
   * correspondante (une année académique de moins par niveau en dessous), et leurs délibérations de période validées.
   */
  private async semesters(
    klass: ClassDto,
    program: { levels: { id: string; rank: number }[]; degree: { periodsPerLevel: number } },
    rank: number,
    order: PromotionExportFormat['order'],
  ): Promise<SemesterSheet[]> {
    const ordered = [...(await this.years.options()).years].reverse();
    const at = ordered.findIndex((y) => y.id === klass.academicYearId);
    const classes: ClassDto[] = [];
    for (let page = 1; ; page++) {
      const list = await this.structure.listClasses({
        page,
        pageSize: 100,
        includeArchived: true,
        programId: klass.programId,
      });
      classes.push(...list.data);
      if (page >= list.meta.totalPages) break;
    }
    const perLevel = program.degree.periodsPerLevel;
    const sheets: SemesterSheet[] = [];
    for (const level of [...program.levels].sort((a, b) => a.rank - b.rank)) {
      if (level.rank > rank) break;
      const year = ordered[at - (rank - level.rank)];
      if (!year) continue;
      const ofYear = classes.filter((c) => c.levelId === level.id && c.academicYearId === year.id);
      const periods = new Map<number, Map<string, Retained>>();
      const snapshots = new Map<number, DeliberationSnapshot>();
      const annual = new Map<string, Retained>();
      const absent = new Set<string>();
      for (const c of ofYear) {
        const marks = await this.grades.classMarks(c.id);
        for (const m of marks.subjects) {
          if (Object.values(m.marks).some((v) => v === 'ABS')) {
            absent.add(`${m.studentId}|${m.subjectId}`);
          }
        }
        for (const m of marks.units) {
          if (Object.values(m.marks).some((v) => v === 'ABS')) {
            absent.add(`${m.studentId}|${m.teachingUnitId}`);
          }
        }
        // Sessions dans l'ordre (normale puis rattrapage) : la dernière remplace.
        for (const d of await this.repository.validatedOfClass(c.id)) {
          const snapshot = d.stats as unknown as DeliberationSnapshot | null;
          if (!snapshot?.structure) continue;
          const target =
            d.kind === 'year'
              ? annual
              : d.periodIndex === null
                ? null
                : (periods.get(d.periodIndex) ??
                  periods.set(d.periodIndex, new Map()).get(d.periodIndex)!);
          if (!target) continue;
          if (d.kind === 'period' && d.periodIndex !== null && !snapshots.has(d.periodIndex)) {
            snapshots.set(d.periodIndex, snapshot);
          }
          for (const r of await this.repository.results(d.id)) {
            const prev = target.get(r.studentId);
            if (!prev || d.session === 'retake') target.set(r.studentId, { result: r, snapshot });
          }
        }
      }
      const indexes = [...periods.keys()].sort((a, b) => a - b);
      for (const p of indexes) {
        const byName = (a: Retained, b: Retained) =>
          a.result.student.lastName.localeCompare(b.result.student.lastName, 'fr') ||
          a.result.student.firstName.localeCompare(b.result.student.firstName, 'fr');
        const rows = [...periods.get(p)!.values()].sort((a, b) =>
          order === 'matricule'
            ? trailingNumber(a.result.student.matricule) -
                trailingNumber(b.result.student.matricule) ||
              a.result.student.matricule.localeCompare(b.result.student.matricule) ||
              byName(a, b)
            : byName(a, b),
        );
        sheets.push({
          year: level.rank,
          semester: (level.rank - 1) * perLevel + p,
          periodIndex: p,
          academicYearName: year.name,
          lastOfYear: p === perLevel,
          snapshot: snapshots.get(p)!,
          rows,
          years: annual,
          absent,
        });
      }
    }
    return sheets;
  }

  /** Accords et variables d'identité de l'étudiant. */
  private words(s: StudentDetail) {
    const f = s.sex === 'F';
    const m = s.sex === 'M';
    const birth = s.birthDate ? new Date(`${s.birthDate.slice(0, 10)}T12:00:00Z`) : null;
    return {
      lastName: s.lastName.toUpperCase(),
      firstName: s.firstName,
      matricule: s.matricule,
      civility: f ? 'Madame' : m ? 'Monsieur' : 'Madame, Monsieur',
      born: f ? 'née' : m ? 'né' : 'né(e)',
      birthDate: birth ? birth.toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : '',
      birthPlace: s.birthPlace ?? '',
      concerned: f ? 'l’intéressée' : m ? 'l’intéressé' : 'l’intéressé(e)',
      declared: f ? 'déclarée' : m ? 'déclaré' : 'déclaré(e)',
      admitted: f ? 'admise' : m ? 'admis' : 'admis(e)',
    };
  }

  private personBase(
    index: number,
    s: StudentDetail,
    values: Record<string, string | number>,
    conf: { title: string; identityLine: string },
  ) {
    return {
      index,
      title: fillPattern(conf.title, values),
      matricule: s.matricule,
      firstName: s.firstName,
      lastName: s.lastName.toUpperCase(),
      identityLine: fillPattern(conf.identityLine, values),
    };
  }

  /** Nom d'onglet valide pour Excel (31 caractères, sans `[]:*?/\`), unique dans le classeur. */
  private sheetName(wanted: string, workbook: ExcelJS.Workbook): string {
    const base = wanted.replace(/[[\]:*?/\\]/g, '_').slice(0, 31) || 'Feuille';
    let name = base;
    for (let i = 2; workbook.getWorksheet(name); i++) name = `${base.slice(0, 28)} (${i})`;
    return name;
  }

  /** En-têtes en gras centrés, valeurs à gauche, Calibri 10 ; largeurs du classeur de l'établissement. */
  private fill(
    ws: ExcelJS.Worksheet,
    headers: string[],
    rows: Cell[][],
    headerHeight: number,
    identityColumns: number,
  ) {
    const head = ws.addRow(headers);
    head.height = headerHeight;
    head.eachCell((c) => {
      c.font = { name: 'Calibri', size: 10, bold: true };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    for (const values of rows) {
      const row = ws.addRow(values);
      row.height = 20;
      row.eachCell({ includeEmpty: true }, (c) => {
        c.font = { name: 'Calibri', size: 10 };
        c.alignment = { horizontal: 'left', vertical: 'middle' };
      });
    }
    headers.forEach((h, i) => {
      const column = ws.getColumn(i + 1);
      const longest = Math.max(h.length, ...rows.map((r) => String(r[i] ?? '').length));
      column.width = i < identityColumns ? Math.min(Math.max(longest + 2, 5), 75) : 8;
    });
  }
}
