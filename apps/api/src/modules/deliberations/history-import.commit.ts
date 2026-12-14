import { HttpStatus, Injectable } from '@nestjs/common';
import type { GradingConfig, MarkValue } from '@educore/shared';
import type {
  ClassDto,
  CurriculumDetail,
  DeliberationDto,
  HistoryImportRunInput,
  HistoryImportStepDto,
  StudentInput,
} from '@educore/validation';
import { studentSchema } from '@educore/validation';
import { conflict } from '../../core/common';
import { ApiException } from '../../core/errors/api-exception';
import type { UploadedImage } from '../../core/storage/storage.service';
import { CurriculaService } from '../academics/curricula.service';
import { GradingRulesService } from '../academics/grading-rules.service';
import { StructureService } from '../academics/structure.service';
import { GradesHistoryService, type HistoryAssessmentInput } from '../grades/grades.history';
import { GradesService } from '../grades/grades.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { StudentsHistoryService, type HistoryStudentRow } from '../students/students.history';
import { StudentsService } from '../students/students.service';
import { DeliberationsService } from './deliberations.service';
import { readHistory, type SemesterCalc, type StudentSemester } from './history-import.analysis';
import { readWorkbook } from './history-import.service';

const bad = (message: string) =>
  new ApiException(HttpStatus.BAD_REQUEST, 'IMPORT_FILE_INVALID', message);

const IMPORT_SUFFIX = '(import)';

/**
 * « Prénom NOM, né(e) le JJ/MM/AAAA à LIEU » (ou « Madame Prénom NOM, née le … ») → date, lieu et sexe de naissance.
 */
export function parseIdentityLine(line: string | null): {
  birthDate: string | null;
  birthPlace: string | null;
  sex: 'F' | 'M' | null;
} {
  if (!line) return { birthDate: null, birthPlace: null, sex: null };
  const m = /\bn[ée](e?)\s+le\s+(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+[àa]\s+(.+))?$/i.exec(
    line.trim(),
  );
  if (!m) return { birthDate: null, birthPlace: null, sex: null };
  const [, e, d, mo, y, place] = m;
  const iso = `${y}-${mo!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  const valid = !Number.isNaN(new Date(`${iso}T00:00:00Z`).getTime());
  const sex = e ? 'F' : /^madame\b/i.test(line) ? 'F' : 'M';
  return {
    birthDate: valid ? iso : null,
    birthPlace: place ? place.replace(/\s+/g, ' ').trim().slice(0, 120) : null,
    sex,
  };
}

/**
 * Import d'une promotion, étape 2 : enregistrement (docs/modules/24-import-promotions.md). Pour chaque année du
 * cursus, dans l'ordre : classe et maquette, étudiants et inscriptions, notes, délibérations (calculées par le moteur
 * avec la règle de la formation, puis validées), clôture de l'année. Chaque étape est rejouable sans doublon ; le
 * fichier est relu à chaque étape (aucun fichier conservé).
 */
@Injectable()
export class HistoryImportCommitService {
  constructor(
    private readonly structure: StructureService,
    private readonly curricula: CurriculaService,
    private readonly rules: GradingRulesService,
    private readonly years: AcademicYearsService,
    private readonly students: StudentsService,
    private readonly studentsHistory: StudentsHistoryService,
    private readonly grades: GradesService,
    private readonly gradesHistory: GradesHistoryService,
    private readonly deliberations: DeliberationsService,
  ) {}

  private readonly steps: Record<HistoryImportRunInput['phase'], (ctx: Ctx) => Promise<StepOut>> = {
    structure: this.structure_,
    students: this.students_,
    grades: this.grades_,
    deliberations: this.deliberations_,
    complete: this.complete_,
  };

  async run(
    upload: UploadedImage | undefined,
    input: HistoryImportRunInput,
  ): Promise<HistoryImportStepDto> {
    if (!upload || upload.buffer.length === 0) throw bad('Choisissez un fichier Excel (.xlsx).');
    if (upload.buffer.subarray(0, 2).toString('latin1') !== 'PK')
      throw bad('Fichier Excel (.xlsx) attendu.');
    const conf = input.setup.years.find((y) => y.year === input.year);
    if (!conf) throw bad(`Année ${input.year} du cursus non réglée.`);
    const rule = await this.rules.get(input.setup.gradingRuleId);
    const config = rule.config as GradingConfig;
    const sheets = await readWorkbook(upload.buffer);
    const read = readHistory(sheets, input.mapping, { name: rule.name, config });
    const semesters = read.semesters.filter((s) => s.dto.year === input.year);
    if (semesters.length === 0) throw bad(`Aucun onglet de semestre pour l’année ${input.year}.`);
    const ctx: Ctx = { input, conf, config, ruleId: rule.id, semesters };
    const out = await this.steps[input.phase].call(this, ctx);
    return { year: input.year, phase: input.phase, ...out };
  }

  // ─── Classe et maquette ───

  private async structure_(ctx: Ctx): Promise<StepOut> {
    const { conf, input } = ctx;
    const warnings: string[] = [];
    const resolved = await this.rules.resolve({
      programId: input.setup.programId,
      academicYearId: conf.academicYearId,
    });
    if (resolved.rule?.id !== ctx.ruleId) {
      throw conflict(
        'RULE_MISMATCH',
        resolved.rule
          ? `La règle qui s’applique à la formation cette année est « ${resolved.rule.name} », pas celle de l’analyse : choisissez-la, ou modifiez la portée des règles.`
          : 'Aucune règle de calcul ne s’applique à la formation cette année : créez-la d’abord (Académique → Règles de calcul).',
      );
    }
    let klass = await this.findClass(ctx);
    let classCreated = false;
    if (!klass) {
      klass = await this.structure.createClass({
        academicYearId: conf.academicYearId,
        programId: input.setup.programId,
        levelId: conf.levelId,
        code: conf.classCode,
        name: conf.className,
        specializationId: null,
        campusId: null,
        capacity: null,
      });
      classCreated = true;
    }
    let curriculum = await this.findCurriculum(ctx);
    if (!curriculum) {
      const created = await this.curricula.create({
        programId: input.setup.programId,
        academicYearId: conf.academicYearId,
        specializationId: null,
        notes: 'Maquette reprise du fichier de l’établissement (import d’une promotion).',
      });
      curriculum = await this.curricula.get(created.id);
    }
    const level = curriculum.levels.find((l) => l.id === conf.levelId);
    if (!level) throw conflict('LEVEL_MISMATCH', 'Ce niveau n’appartient pas à la formation.');
    const subjectIds = new Map<string, string>();
    const createdNow = new Map<string, string>();
    let units = 0;
    let lines = 0;
    for (const sem of ctx.semesters) {
      const period = level.periods.find((p) => p.index === sem.dto.semester);
      if (!period) {
        throw conflict(
          'PERIOD_MISMATCH',
          `Le niveau ${level.name} n’a pas de période ${sem.dto.semester} (${sem.dto.sheet}).`,
        );
      }
      for (const unit of sem.period.units) {
        let existing = period.units.find((u) => u.code.toUpperCase() === unit.id.toUpperCase());
        if (!existing) {
          const elsewhere = curriculum.levels
            .flatMap((l) => l.periods.map((p) => ({ level: l, period: p })))
            .find(({ period: p }) =>
              p.units.some((u) => u.code.toUpperCase() === unit.id.toUpperCase()),
            );
          const sameRun = createdNow.get(unit.id.toUpperCase());
          if (sameRun) {
            throw conflict(
              'CODE_TAKEN',
              `L’UE ${unit.id} figure dans deux onglets (${sameRun} et ${sem.dto.sheet}) : un code d’UE ne peut servir qu’une fois par maquette.`,
            );
          }
          if (elsewhere) {
            throw conflict(
              'CODE_TAKEN',
              `L’UE ${unit.id} (${sem.dto.sheet}) existe déjà dans la maquette au niveau ${elsewhere.level.name}, période ${elsewhere.period.index} : un code d’UE ne peut servir qu’une fois par maquette. Vérifiez l’année et le semestre de cet onglet.`,
            );
          }
          existing = await this.curricula.createUnit(curriculum.id, {
            levelId: conf.levelId,
            periodIndex: sem.dto.semester,
            code: unit.id,
            name: `UE ${unit.id}`,
            credits: unit.credits,
            coefficient: unit.coefficient,
            isOptional: false,
          });
          createdNow.set(unit.id.toUpperCase(), sem.dto.sheet);
          units++;
        } else if (existing.credits !== unit.credits || existing.coefficient !== unit.coefficient) {
          warnings.push(
            `UE ${unit.id} : la maquette indique ${existing.credits} crédits et le coefficient ${existing.coefficient}, le fichier ${unit.credits} et ${unit.coefficient} (maquette conservée).`,
          );
        }
        for (const sub of unit.subjects) {
          if (existing.subjects.some((l) => l.code.toUpperCase() === sub.label.toUpperCase()))
            continue;
          const subjectId = await this.subjectId(sub.label, subjectIds);
          await this.curricula.addSubject(existing.id, {
            subjectId,
            code: sub.label,
            coefficient: sub.coefficient,
            credits: 0,
            lectureHours: 0,
            tutorialHours: 0,
            practicalHours: 0,
            otherHours: 0,
            isOptional: false,
          });
          lines++;
        }
      }
    }
    return {
      summary: `Classe ${klass.name}${classCreated ? ' créée' : ' retrouvée'} ; maquette ${curriculum.academicYearName} : ${units} UE et ${lines} matières ajoutées.`,
      warnings,
      blocked: false,
    };
  }

  // ─── Étudiants ───

  private async students_(ctx: Ctx): Promise<StepOut> {
    const klass = await this.requireClass(ctx);
    const rows = new Map<string, HistoryStudentRow>();
    const warnings: string[] = [];
    for (const sem of ctx.semesters) {
      for (const r of sem.rows) {
        if (rows.has(r.matricule)) continue;
        const student = this.studentOf(r);
        if (typeof student === 'string') {
          warnings.push(`${r.matricule} : ${student}`);
          continue;
        }
        rows.set(r.matricule, { matricule: r.matricule, student });
      }
    }
    const result = await this.studentsHistory.importClass(
      {
        academicYearId: ctx.conf.academicYearId,
        programId: ctx.input.setup.programId,
        levelId: ctx.conf.levelId,
        classId: klass.id,
      },
      [...rows.values()],
      ctx.conf.year === 1 ? 'first' : 're_enrollment',
    );
    for (const s of result.skipped) warnings.push(`${s.matricule} : ${s.reason}`);
    return {
      summary: `${Object.keys(result.ids).length} étudiants dans la classe ${klass.name} : ${result.created} dossiers créés, ${result.enrolled} inscriptions.`,
      warnings,
      blocked: false,
    };
  }

  private studentOf(r: StudentSemester): StudentInput | string {
    const identity = parseIdentityLine(r.identityLine);
    const parsed = studentSchema.safeParse({
      firstName: r.firstName.replace(/\s+/g, ' ').trim(),
      lastName: r.lastName.replace(/\s+/g, ' ').trim(),
      birthDate: identity.birthDate,
      birthPlace: identity.birthPlace,
      sex: identity.sex,
    });
    return parsed.success
      ? parsed.data
      : `identité illisible (${parsed.error.issues[0]?.message ?? 'nom'}).`;
  }

  // ─── Notes ───

  private async grades_(ctx: Ctx): Promise<StepOut> {
    const klass = await this.requireClass(ctx);
    const existing = await this.grades.classAssessments(klass.id, ctx.conf.academicYearId);
    if (existing.some((a) => a.title.endsWith(IMPORT_SUFFIX))) {
      return { summary: `Notes de ${klass.name} déjà importées.`, warnings: [], blocked: false };
    }
    const curriculum = await this.findCurriculum(ctx);
    const level = curriculum?.levels.find((l) => l.id === ctx.conf.levelId);
    if (!curriculum || !level)
      throw conflict('NO_CURRICULUM', 'Lancez d’abord l’étape « Classe et maquette ».');
    const roster = new Map(
      (await this.students.classRoster(klass.id)).map((s) => [s.matricule.toUpperCase(), s.id]),
    );
    const subjectKeys = ctx.config.assessments.filter((a) => (a.level ?? 'subject') === 'subject');
    const unitKeys = ctx.config.assessments.filter((a) => a.level === 'unit');
    const warnings: string[] = [];
    const missing = new Set<string>();
    const items: HistoryAssessmentInput[] = [];
    const gradesOf = (
      pick: (r: StudentSemester) => MarkValue | undefined,
      rows: StudentSemester[],
    ) =>
      rows.flatMap((r) => {
        const v = pick(r);
        const id = roster.get(r.matricule.toUpperCase());
        if (!id) {
          missing.add(r.matricule);
          return [];
        }
        if (v === null || v === undefined || v === '') return [];
        return [{ studentId: id, mark: v === 'ABS' ? ('ABS' as const) : String(v) }];
      });
    for (const sem of ctx.semesters) {
      const period = level.periods.find((p) => p.index === sem.dto.semester);
      for (const unit of sem.period.units) {
        const target = period?.units.find((u) => u.code.toUpperCase() === unit.id.toUpperCase());
        if (!target)
          throw conflict(
            'NO_CURRICULUM',
            `UE ${unit.id} absente de la maquette : relancez l’étape « Classe et maquette ».`,
          );
        for (const sub of unit.subjects) {
          const line = target.subjects.find(
            (l) => l.code.toUpperCase() === sub.label.toUpperCase(),
          );
          if (!line)
            throw conflict('NO_CURRICULUM', `Matière ${sub.label} absente de l’UE ${unit.id}.`);
          const grades = gradesOf((r) => r.raw.subjects[sub.id], sem.rows);
          for (const key of subjectKeys) {
            items.push({
              subjectId: line.subjectId,
              component: key.key,
              retake: false,
              title: `${sub.label} — ${key.label} ${IMPORT_SUFFIX}`,
              grades,
            });
          }
        }
        const exams = gradesOf((r) => r.raw.unitExams[unit.id], sem.rows);
        if (exams.length > 0) {
          for (const key of unitKeys) {
            items.push({
              teachingUnitId: target.id,
              component: key.key,
              retake: false,
              title: `UE ${unit.id} — ${key.label} ${IMPORT_SUFFIX}`,
              grades: exams,
            });
          }
        }
        const retakes = gradesOf((r) => r.raw.retakes[unit.id], sem.rows);
        if (retakes.length > 0) {
          const key = unitKeys[0];
          if (ctx.config.retake.level !== 'unit' || !key) {
            warnings.push(
              `UE ${unit.id} : rattrapages non importés (la règle ne prévoit pas de rattrapage d’UE).`,
            );
          } else {
            items.push({
              teachingUnitId: target.id,
              component: key.key,
              retake: true,
              title: `UE ${unit.id} — rattrapage ${IMPORT_SUFFIX}`,
              grades: retakes,
            });
          }
        }
      }
    }
    if (missing.size > 0) {
      warnings.push(
        `${missing.size} étudiant(s) absents de la classe, notes non importées : ${[...missing].slice(0, 10).join(', ')}${missing.size > 10 ? '…' : ''}.`,
      );
    }
    await this.gradesHistory.importClass(klass.id, items);
    const notes = items.reduce((acc, i) => acc + i.grades.length, 0);
    return {
      summary: `${items.length} évaluations et ${notes} notes enregistrées, validées et verrouillées pour ${klass.name}.`,
      warnings,
      blocked: false,
    };
  }

  // ─── Délibérations ───

  private async deliberations_(ctx: Ctx): Promise<StepOut> {
    const klass = await this.requireClass(ctx);
    const year = await this.years.get(ctx.conf.academicYearId);
    const session = ctx.semesters.some((s) =>
      s.rows.some((r) => Object.keys(r.raw.retakes).length > 0),
    )
      ? 'retake'
      : 'normal';
    const existing = (await this.deliberations.list({ classId: klass.id, page: 1, pageSize: 100 }))
      .data;
    const wanted: { kind: 'period' | 'year'; periodIndex: number | null; title: string }[] = [
      ...ctx.semesters.map((s) => ({
        kind: 'period' as const,
        periodIndex: s.dto.semester,
        title: `Semestre ${(ctx.conf.year - 1) * 2 + s.dto.semester} — résultats définitifs ${IMPORT_SUFFIX}`,
      })),
      ...(ctx.semesters.length > 1
        ? [
            {
              kind: 'year' as const,
              periodIndex: null,
              title: `Année ${year.name} — résultats définitifs ${IMPORT_SUFFIX}`,
            },
          ]
        : []),
    ];
    const warnings: string[] = [];
    let validated = 0;
    let blocked = false;
    const meetingAt = `${year.endDate}T10:00:00+00:00`;
    for (const w of wanted) {
      let d: DeliberationDto | undefined = existing.find(
        (x) =>
          x.kind === w.kind && (x.periodIndex ?? null) === w.periodIndex && x.session === session,
      );
      if (!d) {
        d = await this.deliberations.create({
          classId: klass.id,
          kind: w.kind,
          periodIndex: w.periodIndex,
          session,
          title: w.title,
        });
      }
      const outcome = await this.drive(d.id, meetingAt, ctx.input.setup.juryPresident);
      if (outcome === 'validated') validated++;
      else {
        blocked = true;
        warnings.push(`${w.title} : ${outcome}`);
      }
    }
    return {
      summary: `${validated} délibération(s) sur ${wanted.length} validée(s) pour ${klass.name}.`,
      warnings,
      blocked,
    };
  }

  /** Mène une délibération jusqu'à la validation ; sinon, la raison de l'arrêt. */
  private async drive(id: string, meetingAt: string, president: string): Promise<string> {
    for (let guard = 0; guard < 12; guard++) {
      const d = await this.deliberations.get(id);
      switch (d.status) {
        case 'validated':
        case 'published':
          return 'validated';
        case 'decided':
          await this.deliberations.validate(id);
          break;
        case 'computed':
          if (!d.meetingAt || !d.jury.some((m) => m.role === 'president')) {
            await this.deliberations.setJury(id, {
              meetingAt,
              location: null,
              members: [{ name: president, role: 'president', teacherId: null }],
            });
          }
          await this.deliberations.advance(id);
          break;
        default:
          try {
            await this.deliberations.advance(id);
          } catch (error) {
            if (error instanceof ApiException) {
              return `arrêtée à l’étape « ${d.status} » : ${error.message} Terminez-la depuis la délibération.`;
            }
            throw error;
          }
      }
    }
    return 'trop d’étapes, délibération à terminer à la main.';
  }

  // ─── Clôture ───

  private async complete_(ctx: Ctx): Promise<StepOut> {
    const klass = await this.requireClass(ctx);
    const open = (
      await this.deliberations.list({ classId: klass.id, page: 1, pageSize: 100 })
    ).data.filter(
      (d) =>
        d.title.endsWith(IMPORT_SUFFIX) && d.status !== 'validated' && d.status !== 'published',
    );
    if (open.length > 0) {
      return {
        summary: `Année non close : ${open.length} délibération(s) de ${klass.name} restent à valider.`,
        warnings: open.map((d) => d.title),
        blocked: true,
      };
    }
    const done = await this.studentsHistory.complete(klass.id);
    return {
      summary: `${done} inscription(s) de ${klass.name} closes (année terminée).`,
      warnings: [],
      blocked: false,
    };
  }

  // ─── Outils ───

  private async findClass(ctx: Ctx): Promise<ClassDto | null> {
    const list = await this.structure.listClasses({
      page: 1,
      pageSize: 100,
      includeArchived: false,
      academicYearId: ctx.conf.academicYearId,
      programId: ctx.input.setup.programId,
      levelId: ctx.conf.levelId,
    });
    return list.data.find((c) => c.code.toUpperCase() === ctx.conf.classCode.toUpperCase()) ?? null;
  }

  private async requireClass(ctx: Ctx): Promise<ClassDto> {
    const klass = await this.findClass(ctx);
    if (!klass) throw conflict('NO_CLASS', 'Lancez d’abord l’étape « Classe et maquette ».');
    return klass;
  }

  private async findCurriculum(ctx: Ctx): Promise<CurriculumDetail | null> {
    const list = await this.curricula.list({
      page: 1,
      pageSize: 100,
      programId: ctx.input.setup.programId,
      academicYearId: ctx.conf.academicYearId,
    });
    const found = list.data.find((c) => c.specializationId === null);
    return found ? this.curricula.get(found.id) : null;
  }

  /** Matière du catalogue retrouvée par son code, sinon créée (intitulé = code, à compléter). */
  private async subjectId(code: string, cache: Map<string, string>): Promise<string> {
    const key = code.toUpperCase();
    const cached = cache.get(key);
    if (cached) return cached;
    const found = (
      await this.structure.listSubjects({ page: 1, pageSize: 50, q: code, includeArchived: false })
    ).data.find((s) => s.code.toUpperCase() === key);
    const id =
      found?.id ?? (await this.structure.createSubject({ code, name: code, courseTypes: [] })).id;
    cache.set(key, id);
    return id;
  }
}

interface Ctx {
  input: HistoryImportRunInput;
  conf: HistoryImportRunInput['setup']['years'][number];
  config: GradingConfig;
  ruleId: string;
  semesters: SemesterCalc[];
}

type StepOut = Omit<HistoryImportStepDto, 'year' | 'phase'>;
