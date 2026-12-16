import { Injectable, type OnModuleInit } from '@nestjs/common';
import {
  DELIBERATION_DECISION_LABELS,
  DELIBERATION_SESSION_LABELS,
  JURY_ROLE_LABELS,
  PERIOD_STATUS_LABELS,
  UNIT_STATUS_LABELS,
  type AttestationBatchInput,
  type CursusDocumentKind,
  type ClassDto,
  type CursusAttestationsDto,
  type GeneratedDocumentDto,
  type JuryRole,
  type ResultMarksDto,
  type StudentDetail,
} from '@educore/validation';
import type { PeriodResult, UnitResult } from '@educore/shared';
import { AuditService } from '../../core/audit/audit.service';
import { conflict, notFound } from '../../core/common';
import { longDate, type GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { DocumentRegistryService } from '../documents/registry.service';
import { StructureService } from '../academics/structure.service';
import { StudentsService } from '../students/students.service';
import {
  DeliberationsService,
  type DeliberationSnapshot,
  type ResultDetails,
} from './deliberations.service';
import { cursusAverages, shortYears } from './deliberation-cursus';
import { mentionFor } from './deliberation-rules';
import { DeliberationsAudit as A } from './deliberations.permissions';
import { DeliberationsRepository, type DeliberationRow } from './deliberations.repository';
import {
  DELIBERATION_TEMPLATES,
  type AttestationData,
  type DiplomaData,
  type BulletinData,
  type BulletinPeriod,
  type BulletinUnit,
  type MinutesData,
  fitZoom,
} from './deliberations.templates';

/** Valeurs de cursus déjà calculées (émission groupée). */
interface CursusValues {
  average: number | null;
  mention: string | null;
  complete: boolean;
}

/** Documents de fin de cursus émis en série, classés par moyenne de cursus (numéro « préfixe + rang »). */
const CURSUS_DOCUMENTS = {
  attestation: { template: 'deliberations.attestation', letter: 'A', file: 'attestations' },
  diploma: { template: 'deliberations.diploma', letter: 'D', file: 'diplomes' },
} as const;

/** Au-delà, l'impression des bulletins d'une classe est refusée (à faire par groupe). */
export const MAX_BULLETIN_BATCH = 200;

/** Nombre au format français à deux décimales : « 13,15 » ; vide si absent. */
export const fr = (n: number | null | undefined): string =>
  n === null || n === undefined ? '' : n.toFixed(2).replace('.', ',');
const frNum = (v: { toString(): string } | null): number | null =>
  v === null ? null : Number(v.toString());
/** Coefficient sans zéros inutiles : 1, 1,5. */
const coef = (n: number) => String(Number(n.toFixed(2))).replace('.', ',');
const ordinal = (rank: number) => (rank === 1 ? '1re année' : `${rank}e année`);

type FoundResult = Awaited<ReturnType<DeliberationsService['resultFor']>>;

/**
 * Documents du module 13 : relevé ou bulletin (modèle choisi dans les réglages, page entière reproduisant le
 * document de l'établissement), attestation de réussite, procès-verbal, listes d'admis et d'ajournés. Les données
 * viennent uniquement des résultats validés (figés à la délibération) : rien n'est recalculé à l'impression.
 */
@Injectable()
export class DeliberationDocumentsService implements OnModuleInit {
  constructor(
    private readonly service: DeliberationsService,
    private readonly repository: DeliberationsRepository,
    private readonly documents: DocumentsService,
    private readonly registry: DocumentRegistryService,
    private readonly structure: StructureService,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    for (const template of DELIBERATION_TEMPLATES) this.documents.register(template);
  }

  // ─── Données du relevé ───

  private studentPart(s: StudentDetail): BulletinData['student'] {
    const f = s.sex === 'F';
    const m = s.sex === 'M';
    const birth = s.birthDate ? new Date(`${s.birthDate.slice(0, 10)}T12:00:00Z`) : null;
    return {
      lastName: s.lastName.toUpperCase(),
      firstName: s.firstName,
      fullName: `${s.lastName.toUpperCase()} ${s.firstName}`,
      matricule: s.matricule,
      sex: s.sex ?? '',
      birthDate: birth ? birth.toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : '',
      birthDateLong: s.birthDate ? longDate(s.birthDate) : '',
      birthPlace: s.birthPlace ?? '',
      nationality: s.nationality ?? '',
      civility: f ? 'Madame' : m ? 'Monsieur' : 'Madame, Monsieur',
      born: f ? 'née' : m ? 'né' : 'né(e)',
      enrolled: f ? 'inscrite' : m ? 'inscrit' : 'inscrit(e)',
      concerned: f ? 'l’intéressée' : m ? 'l’intéressé' : 'l’intéressé(e)',
      admitted: f ? 'admise' : m ? 'admis' : 'admis(e)',
      declared: f ? 'déclarée' : m ? 'déclaré' : 'déclaré(e)',
      Concerned: f ? 'L’intéressée' : m ? 'L’intéressé' : 'L’intéressé(e)',
      Holder: f ? 'La titulaire' : m ? 'Le titulaire' : 'Le (la) titulaire',
    };
  }

  private async enrollmentPart(
    deliberation: DeliberationRow,
    snapshot: DeliberationSnapshot,
    student: StudentDetail,
  ): Promise<BulletinData['enrollment']> {
    const klass = await this.structure.getClass(deliberation.classId);
    const program = await this.structure.getProgram(klass.programId);
    const enrollment = student.enrollments.find(
      (e) => e.academicYearId === deliberation.academicYearId && e.classId === deliberation.classId,
    );
    return {
      academicYear: klass.academicYearName,
      degree: snapshot.degreeName,
      program: klass.programName,
      level: klass.levelName,
      levelOrdinal: ordinal(snapshot.levelRank),
      levelNumber: String(snapshot.levelRank),
      levelSuffix: snapshot.levelRank === 1 ? 'ère' : 'ème',
      className: klass.name,
      classCode: klass.code,
      specialization: klass.specializationName ?? '',
      campus: enrollment?.campusName ?? klass.campusName ?? '',
      accreditation: program.accreditation ?? '',
      lmd: program.degree.system === 'lmd' ? 'LMD' : '',
    };
  }

  private unitPart(
    u: UnitResult,
    index: number,
    snapshot: DeliberationSnapshot,
    details: ResultDetails,
  ): BulletinUnit {
    const structureUnit = snapshot.structure.flatMap((p) => p.units).find((x) => x.id === u.id);
    const subjectComponent = u.components?.find((c) => c.level === 'subject') ?? null;
    const unitComponent = u.components?.find((c) => c.level === 'unit') ?? null;
    const firstSubjectKey = snapshot.components.find(
      (c) => (c.level ?? 'subject') === 'subject',
    )?.key;
    return {
      index,
      code: structureUnit?.code ?? '',
      name: structureUnit?.name ?? u.label,
      credits: u.credits,
      creditsEarned: u.creditsEarned,
      average: fr(u.average),
      status: u.status,
      statusLabel: UNIT_STATUS_LABELS[u.status],
      firstSession: fr(u.firstSessionAverage),
      retake: u.retakeApplied ? fr(u.retakeMark) : '',
      subjectMark: fr(subjectComponent?.mark),
      subjectWeighted: fr(subjectComponent?.weighted),
      unitMark: fr(unitComponent?.mark),
      unitWeighted: fr(unitComponent?.weighted),
      rank: details.unitRanks[u.id] ? String(details.unitRanks[u.id]) : '',
      classAverage: fr(snapshot.units[u.id]?.average),
      subjectCount: u.subjects.length,
      subjects: u.subjects.map((s) => {
        const line = structureUnit?.subjects.find((x) => x.lineId === s.id);
        return {
          code: line?.code ?? '',
          name: line?.name ?? s.label,
          coefficient: line ? coef(line.coefficient) : '',
          credits: line?.credits ?? 0,
          average: fr(s.average),
          mark: firstSubjectKey ? fr(s.marks[firstSubjectKey]) : fr(s.average),
          rank: details.subjectRanks[s.id] ? String(details.subjectRanks[s.id]) : '',
          classAverage: fr(snapshot.subjects[s.id]?.average),
        };
      }),
    };
  }

  private periodPart(
    p: PeriodResult,
    snapshot: DeliberationSnapshot,
    details: ResultDetails,
  ): BulletinPeriod {
    const label = snapshot.structure.find((x) => `p${x.index}` === p.id)?.label ?? p.label;
    let index = 0;
    return {
      label,
      average: fr(p.average),
      credits: p.credits,
      creditsEarned: p.creditsEarned,
      statusLabel: PERIOD_STATUS_LABELS[p.status],
      units: p.units.map((u) => this.unitPart(u, ++index, snapshot, details)),
    };
  }

  /** Récapitulatif annuel : résultats validés du même étudiant aux autres périodes de la classe. */
  private async yearPart(
    deliberation: DeliberationRow,
    studentId: string,
    current: BulletinData['result'],
    snapshot: DeliberationSnapshot,
  ): Promise<BulletinData['year']> {
    const byPeriod = new Map<
      number,
      { label: string; average: number | null; credits: number; earned: number }
    >();
    for (const d of await this.repository.validatedOfClass(deliberation.classId)) {
      if (d.kind !== 'period' || d.periodIndex === null) continue;
      const r = (await this.repository.results(d.id)).find((x) => x.studentId === studentId);
      if (!r) continue;
      const s = d.stats as unknown as DeliberationSnapshot | null;
      byPeriod.set(d.periodIndex, {
        label:
          s?.structure.find((p) => p.index === d.periodIndex)?.label ?? `Période ${d.periodIndex}`,
        average: frNum(r.finalAverage),
        credits: r.credits,
        earned: r.creditsEarned,
      });
    }
    if (deliberation.kind === 'period' && deliberation.periodIndex !== null) {
      byPeriod.set(deliberation.periodIndex, {
        label: snapshot.structure[0]?.label ?? '',
        average:
          current.finalAverage === '' ? null : Number(current.finalAverage.replace(',', '.')),
        credits: current.credits,
        earned: current.creditsEarned,
      });
    }
    const periods = [...byPeriod.entries()].sort(([a], [b]) => a - b).map(([, p]) => p);
    const credits = periods.reduce((t, p) => t + p.credits, 0);
    const weighted = periods.filter((p) => p.average !== null);
    const average =
      weighted.length === periods.length && credits > 0
        ? weighted.reduce((t, p) => t + p.average! * p.credits, 0) / credits
        : null;
    return {
      periods: periods.map((p) => ({
        label: p.label,
        average: fr(p.average),
        credits: p.credits,
        creditsEarned: p.earned,
      })),
      average: fr(average === null ? null : Math.round(average * 100) / 100),
      credits,
      creditsEarned: periods.reduce((t, p) => t + p.earned, 0),
    };
  }

  async bulletinData(found: FoundResult): Promise<BulletinData> {
    const deliberation = found.deliberation;
    const snapshot = deliberation.stats as unknown as DeliberationSnapshot | null;
    // Résultats sans instantané de calcul (importés, ou établissement de démonstration) : pas de relevé détaillé.
    if (!snapshot?.components || !snapshot.structure) {
      throw conflict(
        'NO_COMPUTATION',
        'Le relevé détaillé n’est pas disponible : ces résultats n’ont pas été calculés à partir des notes.',
      );
    }
    const details = found.details as unknown as ResultDetails;
    const student = await this.students.get(found.studentId);
    const settings = await this.service.settings();
    const total = snapshot.components.reduce((t, c) => t + c.weight, 0) || 1;
    const subjectComponent = snapshot.components.find((c) => (c.level ?? 'subject') === 'subject');
    const unitComponent = snapshot.components.find((c) => c.level === 'unit');
    const share = (c?: { weight: number }) =>
      c ? `${Math.round((c.weight / total) * 100)} %` : '';
    const periods = (details.result?.periods ?? []).map((p) =>
      this.periodPart(p, snapshot, details),
    );
    const period = snapshot.structure.find((p) => p.index === deliberation.periodIndex);
    const result: BulletinData['result'] = {
      average: fr(frNum(found.average)),
      finalAverage: fr(frNum(found.finalAverage)),
      credits: found.credits,
      creditsEarned: found.creditsEarned,
      decision: found.decision,
      decisionLabel: this.service.decisionLabel(found.decision, student.sex),
      mention: found.mention ?? '',
      rank: found.rank ? String(found.rank) : '',
      juryPoints: fr(frNum(found.juryPoints)),
      appreciation: found.appreciation ?? '',
      observation: found.observation ?? '',
      absences: found.absences === null ? '' : String(found.absences),
      statusLabel:
        deliberation.kind === 'period' && details.result?.periods[0]
          ? PERIOD_STATUS_LABELS[details.result.periods[0].status]
          : DELIBERATION_DECISION_LABELS[found.decision],
      juryDate: deliberation.meetingAt ? longDate(deliberation.meetingAt) : '',
    };
    const template = settings.bulletinTemplate;
    return {
      title:
        template === 'deliberations.transcript_summary' ? 'Bulletin de notes' : 'Relevé de notes',
      student: this.studentPart(student),
      enrollment: await this.enrollmentPart(deliberation, snapshot, student),
      period: {
        label: period?.label ?? 'Année',
        index: deliberation.periodIndex ?? 0,
        session: DELIBERATION_SESSION_LABELS[deliberation.session],
        isYear: deliberation.kind === 'year',
      },
      columns: {
        subjectLabel: subjectComponent?.label ?? 'Note',
        subjectShort: subjectComponent?.key.toUpperCase() ?? 'NOTE',
        subjectShare: share(subjectComponent),
        unitLabel: unitComponent?.label ?? '',
        unitShort: unitComponent?.key.toUpperCase() ?? '',
        unitShare: share(unitComponent),
        hasUnitComponent: !!unitComponent,
      },
      units: periods.flatMap((p) => p.units),
      periods,
      result,
      class: {
        headcount: snapshot.headcount,
        average: fr(snapshot.average),
        min: fr(snapshot.min),
        max: fr(snapshot.max),
      },
      year: await this.yearPart(deliberation, found.studentId, result, snapshot),
      appreciations: settings.appreciations.map((label) => ({
        label,
        checked: found.appreciation === label,
      })),
      layout: {
        zoom: fitZoom(
          template,
          periods.flatMap((p) => p.units),
        ),
      },
    };
  }

  // ─── Émission ───

  private fileName(prefix: string, matricule: string) {
    return `${prefix}-${matricule.replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`;
  }

  /** Relevé d'un étudiant : émis une fois (numéro, QR), réutilisé ensuite tant qu'il n'est pas révoqué. */
  /** Notes d'un résultat de période, calculées comme pour le relevé, sans émettre de document. */
  async marks(resultId: string): Promise<ResultMarksDto> {
    const found = await this.service.resultFor(resultId, false);
    if (found.deliberation.kind === 'year') {
      throw conflict('BULLETIN_BY_PERIOD', 'Les notes se consultent par semestre.');
    }
    const d = await this.bulletinData(found);
    return {
      title: d.title,
      periodLabel: d.period.label,
      academicYear: d.enrollment.academicYear,
      units: d.units.map((u) => ({
        index: u.index,
        code: u.code,
        name: u.name,
        credits: u.credits,
        creditsEarned: u.creditsEarned,
        average: u.average,
        statusLabel: u.statusLabel,
        firstSession: u.firstSession,
        retake: u.retake,
        subjects: u.subjects.map((s) => ({ code: s.code, name: s.name, mark: s.mark })),
      })),
      result: {
        finalAverage: d.result.finalAverage,
        mention: d.result.mention,
        credits: d.result.credits,
        creditsEarned: d.result.creditsEarned,
        decisionLabel: d.result.decisionLabel,
      },
    };
  }

  async bulletin(resultId: string, staffOnly: boolean): Promise<string> {
    const found = await this.service.resultFor(resultId, staffOnly);
    if (found.deliberation.kind === 'year') {
      throw conflict(
        'BULLETIN_BY_PERIOD',
        'Le relevé de notes se délivre par semestre (délibération de période) ; la délibération annuelle délivre l’attestation et le procès-verbal.',
      );
    }
    const settings = await this.service.settings();
    // Réutilisé tant qu'il est valide et du modèle choisi ; un changement de modèle émet un nouveau relevé.
    let number: string | undefined;
    if (found.bulletinDocumentId) {
      const existing = await this.registry.row(found.bulletinDocumentId, null).catch(() => null);
      if (existing && !existing.revokedAt && existing.templateKey === settings.bulletinTemplate) {
        return existing.id;
      }
      number = await this.reusableNumber(existing);
    }
    const data = await this.bulletinData(found);
    const issued = await this.documents.issue({
      template: settings.bulletinTemplate,
      data,
      fileName: this.fileName('releve', found.student.matricule),
      studentId: found.studentId,
      holderName: data.student.fullName,
      notifyHolder: staffOnly,
      ...(number ? { number } : {}),
    });
    await this.repository.setResultDocument(found.id, { bulletinDocumentId: issued.id });
    await this.audit.log({
      action: A.documentsIssued,
      entity: 'deliberation_result',
      entityId: found.id,
      after: { template: settings.bulletinTemplate, number: issued.number },
    });
    return issued.id;
  }

  /** Attestation de réussite : délibération annuelle validée, étudiant admis. */
  async attestation(
    resultId: string,
    staffOnly: boolean,
    options: { number?: string; cursus?: CursusValues } = {},
  ): Promise<string> {
    const found = await this.service.resultFor(resultId, staffOnly);
    if (found.decision !== 'admitted' || found.deliberation.kind !== 'year') {
      throw conflict(
        'NOT_ADMITTED',
        'L’attestation de réussite est délivrée aux étudiants admis à l’issue de la délibération annuelle.',
      );
    }
    let number = options.number;
    if (found.attestationDocumentId) {
      const existing = await this.registry.row(found.attestationDocumentId, null).catch(() => null);
      if (existing && !existing.revokedAt) return existing.id;
      // Attestation refaite : elle reprend le numéro de celle qu'elle remplace (D-103).
      number = (await this.reusableNumber(existing)) ?? number;
    }
    const bulletin = await this.bulletinData(found);
    // Crédits du cursus : délibérations annuelles validées de l'étudiant, une par année (la meilleure session).
    const perYear = new Map<string, { credits: number; earned: number }>();
    for (const r of await this.repository.studentResults(found.studentId, [
      'validated',
      'published',
    ])) {
      if (r.deliberation.kind !== 'year') continue;
      const prev = perYear.get(r.deliberation.academicYearId);
      if (!prev || r.creditsEarned > prev.earned) {
        perYear.set(r.deliberation.academicYearId, { credits: r.credits, earned: r.creditsEarned });
      }
    }
    const cycle = [...perYear.values()];
    // Moyenne et mention du cursus (moyenne des semestres) quand tout le cursus est dans EDUCORE ; sinon celles de
    // l'année.
    const cursus =
      options.cursus ??
      (await this.cursus(found.deliberation.classId, [found.studentId])).values.get(
        found.studentId,
      );
    const data: AttestationData = {
      student: bulletin.student,
      enrollment: bulletin.enrollment,
      result: {
        mention: (cursus?.complete ? cursus.mention : found.mention) ?? '',
        credits: cycle.reduce((t, c) => t + c.credits, 0) || found.credits,
        creditsEarned: cycle.reduce((t, c) => t + c.earned, 0) || found.creditsEarned,
        juryDate: bulletin.result.juryDate,
        average: cursus?.complete ? fr(cursus.average) : bulletin.result.finalAverage,
      },
    };
    await this.assertNumberFree(number);
    const issued = await this.documents.issue({
      template: 'deliberations.attestation',
      data,
      fileName: this.fileName('attestation-reussite', found.student.matricule),
      studentId: found.studentId,
      holderName: bulletin.student.fullName,
      notifyHolder: staffOnly,
      ...(number ? { number } : {}),
    });
    await this.repository.setResultDocument(found.id, { attestationDocumentId: issued.id });
    await this.audit.log({
      action: A.documentsIssued,
      entity: 'deliberation_result',
      entityId: found.id,
      after: { template: 'deliberations.attestation', number: issued.number },
    });
    return issued.id;
  }

  /** Numéro d'un document révoqué, repris par le document qui le remplace s'il est resté libre (D-103). */
  private async reusableNumber(
    previous: { number: string; revokedAt: Date | null } | null,
  ): Promise<string | undefined> {
    if (!previous?.revokedAt) return undefined;
    return (await this.registry.numberTaken(previous.number)) ? undefined : previous.number;
  }

  private async assertNumberFree(number: string | undefined) {
    if (number && (await this.registry.numberTaken(number))) {
      throw conflict(
        'NUMBER_TAKEN',
        `Le numéro ${number} est déjà attribué à un autre document : changez le préfixe.`,
      );
    }
  }

  /**
   * Diplôme : délibération annuelle validée du dernier niveau de la formation, étudiant admis. Émis seulement depuis
   * la liste de la promotion (`issueCursusDocuments`), qui a déjà vérifié le niveau et calculé le cursus.
   */
  private async diploma(
    resultId: string,
    cursus: CursusValues,
    number: string | undefined,
  ): Promise<string> {
    const found = await this.service.resultFor(resultId, true);
    if (found.decision !== 'admitted' || found.deliberation.kind !== 'year') {
      throw conflict(
        'NOT_ADMITTED',
        'Le diplôme est délivré aux étudiants admis à l’issue de la délibération annuelle.',
      );
    }
    if (found.diplomaDocumentId) {
      const existing = await this.registry.row(found.diplomaDocumentId, null).catch(() => null);
      if (existing && !existing.revokedAt) return existing.id;
      number = (await this.reusableNumber(existing)) ?? number;
    }
    const bulletin = await this.bulletinData(found);
    const year = /(\d{4})\D*$/.exec(bulletin.enrollment.academicYear)?.[1] ?? '';
    const data: DiplomaData = {
      student: bulletin.student,
      enrollment: bulletin.enrollment,
      result: {
        degree: bulletin.enrollment.degree.toLocaleUpperCase('fr'),
        mention: (cursus.complete ? cursus.mention : found.mention) ?? '',
        average: cursus.complete ? fr(cursus.average) : bulletin.result.finalAverage,
        juryDate: bulletin.result.juryDate,
        year,
      },
    };
    await this.assertNumberFree(number);
    const issued = await this.documents.issue({
      template: 'deliberations.diploma',
      data,
      fileName: this.fileName('diplome', found.student.matricule),
      studentId: found.studentId,
      holderName: bulletin.student.fullName,
      notifyHolder: true,
      ...(number ? { number } : {}),
    });
    await this.repository.setResultDocument(found.id, { diplomaDocumentId: issued.id });
    await this.audit.log({
      action: A.documentsIssued,
      entity: 'deliberation_result',
      entityId: found.id,
      after: { template: 'deliberations.diploma', number: issued.number },
    });
    return issued.id;
  }

  /**
   * Moyennes de cursus (moyenne des semestres validés, une par niveau et période) des étudiants, dans la formation de
   * la classe donnée ; complet quand tous les semestres de la formation y sont.
   */
  private async cursus(classId: string, studentIds: string[]) {
    const klass = await this.structure.getClass(classId);
    const program = await this.structure.getProgram(klass.programId);
    const classes = new Map<string, ClassDto>();
    for (let page = 1; ; page++) {
      const list = await this.structure.listClasses({
        page,
        pageSize: 100,
        includeArchived: true,
        programId: klass.programId,
      });
      for (const c of list.data) classes.set(c.id, c);
      if (page >= list.meta.totalPages) break;
    }
    const expected = program.levels.length * program.degree.periodsPerLevel;
    const level = program.levels.find((l) => l.id === klass.levelId);
    const finalLevel = !!level && program.levels.every((l) => l.rank <= level.rank);
    const rows = await this.repository.cursusResults(studentIds, [...classes.keys()]);
    const averages = cursusAverages(
      rows.flatMap((r) => {
        const c = classes.get(r.deliberation.classId);
        if (!c || r.deliberation.periodIndex === null) return [];
        return [
          {
            studentId: r.studentId,
            average: frNum(r.finalAverage) ?? frNum(r.average),
            levelId: c.levelId,
            periodIndex: r.deliberation.periodIndex,
            academicYearName: c.academicYearName,
            session:
              r.deliberation.session === 'retake' ? ('retake' as const) : ('normal' as const),
          },
        ];
      }),
    );
    const settings = await this.service.settings();
    const values = new Map<string, CursusValues & { periods: number }>();
    for (const id of studentIds) {
      const a = averages.get(id) ?? { average: null, periods: 0 };
      const complete = expected > 0 && a.periods >= expected && a.average !== null;
      values.set(id, {
        average: a.average,
        periods: a.periods,
        complete,
        mention: complete ? mentionFor(a.average, 'admitted', settings.mentions) : null,
      });
    }
    return { klass, program, expected, finalLevel, values };
  }

  /**
   * Attestations de réussite ou diplômes d'une promotion : admis de la délibération annuelle, classés par moyenne de
   * cursus (le rang donne le numéro « préfixe + rang » à l'émission groupée). Le diplôme est réservé au dernier niveau
   * de la formation.
   */
  async cursusDocuments(
    deliberationId: string,
    kind: CursusDocumentKind,
  ): Promise<CursusAttestationsDto> {
    const detail = await this.service.get(deliberationId);
    if (detail.kind !== 'year') {
      throw conflict(
        'NOT_YEAR',
        kind === 'diploma'
          ? 'Les diplômes se délivrent depuis la délibération annuelle.'
          : 'Les attestations de réussite se délivrent depuis la délibération annuelle.',
      );
    }
    if (!detail.can.documents) {
      throw conflict(
        'NOT_VALIDATED',
        'Les documents de fin de cursus se délivrent après la validation officielle de la délibération.',
      );
    }
    const results = (await this.repository.results(deliberationId)).filter(
      (r) => r.decision === 'admitted',
    );
    const cursus = await this.cursus(
      detail.classId,
      results.map((r) => r.studentId),
    );
    if (kind === 'diploma' && !cursus.finalLevel) {
      throw conflict(
        'NOT_FINAL_LEVEL',
        'Le diplôme se délivre à l’issue du dernier niveau de la formation.',
      );
    }
    const rows = [];
    for (const r of results) {
      const c = cursus.values.get(r.studentId)!;
      const documentId = kind === 'diploma' ? r.diplomaDocumentId : r.attestationDocumentId;
      const existing = documentId
        ? await this.registry.row(documentId, null).catch(() => null)
        : null;
      rows.push({
        resultId: r.id,
        studentId: r.studentId,
        matricule: r.student.matricule,
        lastName: r.student.lastName,
        firstName: r.student.firstName,
        rank: 0,
        average: c.complete ? c.average : frNum(r.finalAverage),
        mention: c.complete ? c.mention : r.mention,
        periods: c.periods,
        complete: c.complete,
        number: existing && !existing.revokedAt ? existing.number : null,
        previousNumber: (await this.reusableNumber(existing)) ?? null,
      });
    }
    rows.sort(
      (a, b) =>
        (b.average ?? -1) - (a.average ?? -1) ||
        a.lastName.localeCompare(b.lastName, 'fr') ||
        a.firstName.localeCompare(b.firstName, 'fr'),
    );
    rows.forEach((r, i) => (r.rank = i + 1));
    const years = shortYears(detail.academicYearName);
    return {
      kind,
      programName: cursus.program.name,
      academicYearName: detail.academicYearName,
      expectedPeriods: cursus.expected,
      finalLevel: cursus.finalLevel,
      suggestedPrefix: `AA${years}${cursus.program.code}_${CURSUS_DOCUMENTS[kind].letter}`,
      rows,
    };
  }

  /** Émission groupée des attestations ou diplômes choisis, dans un seul PDF (chacun numéroté et vérifiable). */
  async issueCursusDocuments(
    deliberationId: string,
    kind: CursusDocumentKind,
    input: AttestationBatchInput,
  ): Promise<GeneratedDocument & { count: number }> {
    const list = await this.cursusDocuments(deliberationId, kind);
    const wanted = new Set(input.resultIds);
    const rows = list.rows.filter((r) => wanted.has(r.resultId));
    if (rows.length !== wanted.size) {
      throw conflict(
        'NOT_ADMITTED',
        'Certains étudiants choisis ne sont pas admis dans cette délibération.',
      );
    }
    const items: { data: Record<string, unknown>; number: string; url: string }[] = [];
    for (const r of rows) {
      const number =
        r.number === null && input.prefix
          ? `${input.prefix}${String(r.rank).padStart(3, '0')}`
          : undefined;
      const cursus = { average: r.average, mention: r.mention, complete: r.complete };
      const id =
        kind === 'diploma'
          ? await this.diploma(r.resultId, cursus, number)
          : await this.attestation(r.resultId, true, { number, cursus });
      const row = await this.registry.row(id, null);
      items.push({
        data: row.data as Record<string, unknown>,
        number: row.number,
        url: this.documents.verificationUrl(row.verificationCode),
      });
    }
    const file = await this.documents.printSheet(
      CURSUS_DOCUMENTS[kind].template,
      items,
      `${CURSUS_DOCUMENTS[kind].file}-${list.programName.replace(/[^A-Za-z0-9_-]+/g, '_')}-${list.academicYearName}.pdf`,
    );
    return { ...file, count: items.length };
  }

  /** Fichier d'un document du résultat, émis au besoin. */
  async resultFile(resultId: string, kind: 'bulletin' | 'attestation', staffOnly: boolean) {
    const id =
      kind === 'bulletin'
        ? await this.bulletin(resultId, staffOnly)
        : await this.attestation(resultId, staffOnly);
    return this.registry.file(id, null);
  }

  async issueResultDocument(
    resultId: string,
    kind: 'bulletin' | 'attestation',
  ): Promise<GeneratedDocumentDto> {
    const id =
      kind === 'bulletin'
        ? await this.bulletin(resultId, true)
        : await this.attestation(resultId, true);
    return this.registry.get(id, null);
  }

  /** Relevés de toute la classe en un PDF (chaque relevé est émis et vérifiable). */
  async classBulletins(deliberationId: string): Promise<GeneratedDocument & { count: number }> {
    const detail = await this.service.get(deliberationId);
    if (!detail.can.documents) {
      throw conflict(
        'NOT_VALIDATED',
        'Les relevés s’impriment après la validation officielle de la délibération.',
      );
    }
    if (detail.kind === 'year') {
      throw conflict(
        'BULLETIN_BY_PERIOD',
        'Les relevés s’impriment depuis les délibérations de semestre.',
      );
    }
    const results = await this.repository.results(deliberationId);
    if (results.length === 0) throw notFound('Aucun résultat dans cette délibération.');
    if (results.length > MAX_BULLETIN_BATCH) {
      throw conflict('TOO_MANY', `Au plus ${MAX_BULLETIN_BATCH} relevés par impression.`);
    }
    const settings = await this.service.settings();
    const items: { data: Record<string, unknown>; number: string; url: string }[] = [];
    for (const r of results) {
      const id = await this.bulletin(r.id, true);
      const row = await this.registry.row(id, null);
      items.push({
        data: row.data as Record<string, unknown>,
        number: row.number,
        url: this.documents.verificationUrl(row.verificationCode),
      });
    }
    const file = await this.documents.printSheet(
      settings.bulletinTemplate,
      items,
      `releves-${detail.className.replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`,
    );
    return { ...file, count: items.length };
  }

  /** Procès-verbal de délibération (document officiel, numéroté). */
  async minutes(deliberationId: string): Promise<GeneratedDocumentDto> {
    const detail = await this.service.get(deliberationId);
    if (!detail.can.documents) {
      throw conflict('NOT_VALIDATED', 'Le procès-verbal s’établit après la validation officielle.');
    }
    if (detail.minutesDocumentId) {
      const existing = await this.registry.row(detail.minutesDocumentId, null).catch(() => null);
      if (existing && !existing.revokedAt) return this.registry.get(existing.id, null);
    }
    const results = [...(await this.repository.results(deliberationId))].sort(
      (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9),
    );
    const counts = new Map<string, number>();
    for (const r of results) counts.set(r.decision, (counts.get(r.decision) ?? 0) + 1);
    const data: MinutesData = {
      title: `Procès-verbal de délibération — ${detail.className}`,
      className: detail.className,
      academicYear: detail.academicYearName,
      period: detail.periodLabel,
      session: DELIBERATION_SESSION_LABELS[detail.session].toLowerCase(),
      meeting: detail.meetingAt ? longDate(new Date(detail.meetingAt)) : '',
      location: detail.location ?? '',
      ruleName: detail.ruleVersion ? `règle de la formation, version ${detail.ruleVersion}` : '',
      jury: detail.jury.map((m) => ({ name: m.name, role: JURY_ROLE_LABELS[m.role as JuryRole] })),
      stats: {
        headcount: detail.stats?.headcount ?? results.length,
        average: fr(detail.stats?.average),
        min: fr(detail.stats?.min),
        max: fr(detail.stats?.max),
      },
      decisions: [...counts].map(([d, count]) => ({
        label: DELIBERATION_DECISION_LABELS[d as keyof typeof DELIBERATION_DECISION_LABELS],
        count,
      })),
      rows: results.map((r) => ({
        rank: r.rank ? String(r.rank) : '',
        matricule: r.student.matricule,
        name: `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
        average: fr(frNum(r.average)),
        finalAverage: fr(frNum(r.finalAverage)),
        credits: `${r.creditsEarned}/${r.credits}`,
        decision: DELIBERATION_DECISION_LABELS[r.decision],
        mention: r.mention ?? '',
        note: r.juryNote ?? '',
      })),
    };
    const issued = await this.documents.issue({
      template: 'deliberations.minutes',
      data,
      fileName: `pv-${detail.className.replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`,
      holderName: detail.className,
    });
    await this.repository.setMinutesDocument(deliberationId, issued.id);
    await this.audit.log({
      action: A.documentsIssued,
      entity: 'deliberation',
      entityId: deliberationId,
      after: { template: 'deliberations.minutes', number: issued.number },
    });
    return this.registry.get(issued.id, null);
  }

  async minutesFile(deliberationId: string) {
    const dto = await this.minutes(deliberationId);
    return this.registry.file(dto.id, null);
  }

  /** Liste des admis ou des non-admis (affichage, PDF non enregistré). */
  async list(deliberationId: string, which: 'admitted' | 'others'): Promise<GeneratedDocument> {
    const detail = await this.service.get(deliberationId);
    if (detail.status !== 'validated' && detail.status !== 'published') {
      throw conflict('NOT_VALIDATED', 'Les listes s’établissent après la validation officielle.');
    }
    const results = (await this.repository.results(deliberationId)).filter((r) =>
      which === 'admitted'
        ? r.decision === 'admitted' || r.decision === 'conditional'
        : r.decision !== 'admitted' && r.decision !== 'conditional',
    );
    return this.documents.table({
      title: which === 'admitted' ? 'Liste des admis' : 'Liste des étudiants non admis',
      subtitle: `${detail.className} — ${detail.periodLabel}, ${DELIBERATION_SESSION_LABELS[detail.session].toLowerCase()} — ${detail.academicYearName}`,
      columns:
        which === 'admitted'
          ? ['Matricule', 'Nom et prénom(s)', 'Moyenne', 'Crédits', 'Décision', 'Mention']
          : ['Matricule', 'Nom et prénom(s)', 'Moyenne', 'Crédits', 'Décision'],
      rows: results.map((r) => {
        const row: (string | number)[] = [
          r.student.matricule,
          `${r.student.lastName.toUpperCase()} ${r.student.firstName}`,
          fr(frNum(r.finalAverage)),
          `${r.creditsEarned}/${r.credits}`,
          DELIBERATION_DECISION_LABELS[r.decision],
        ];
        if (which === 'admitted') row.push(r.mention ?? '');
        return row;
      }),
      fileName: `${which === 'admitted' ? 'admis' : 'non-admis'}-${detail.className.replace(/[^A-Za-z0-9_-]+/g, '_')}.pdf`,
    });
  }

  /**
   * « Refaire » : révoque les relevés (délibération de période), les attestations ou les diplômes (délibération
   * annuelle) déjà émis, avec le motif. Les liens sont gardés : à la prochaine émission, chaque document refait reprend
   * le numéro de celui qu'il remplace (D-103).
   */
  async revokeIssued(
    deliberationId: string,
    kind: 'bulletin' | 'attestation' | 'diploma',
    reason: string,
  ): Promise<{ revoked: number }> {
    const detail = await this.service.get(deliberationId);
    if ((kind === 'bulletin') !== (detail.kind !== 'year')) {
      throw conflict(
        'WRONG_KIND',
        kind === 'bulletin'
          ? 'Les relevés se refont depuis les délibérations de semestre.'
          : 'Les attestations et diplômes se refont depuis la délibération annuelle.',
      );
    }
    let revoked = 0;
    for (const r of await this.repository.issuedDocumentIds(deliberationId)) {
      const id =
        kind === 'bulletin'
          ? r.bulletinDocumentId
          : kind === 'attestation'
            ? r.attestationDocumentId
            : r.diplomaDocumentId;
      if (!id) continue;
      const row = await this.registry.row(id, null).catch(() => null);
      if (!row || row.revokedAt) continue;
      await this.registry.revoke(id, reason);
      revoked++;
    }
    return { revoked };
  }

  /** Réouverture : les documents déjà émis sont révoqués (motif), puis réémis après la nouvelle validation. */
  async reopen(deliberationId: string, reason: string) {
    const detail = await this.service.reopen(deliberationId, reason);
    const ids = new Set<string>();
    for (const r of await this.repository.issuedDocumentIds(deliberationId)) {
      for (const id of [
        r.bulletinDocumentId,
        r.transcriptDocumentId,
        r.attestationDocumentId,
        r.diplomaDocumentId,
      ]) {
        if (id) ids.add(id);
      }
    }
    if (detail.minutesDocumentId) ids.add(detail.minutesDocumentId);
    for (const id of ids) {
      await this.registry.revoke(id, `Délibération rouverte : ${reason}`).catch(() => undefined);
    }
    await this.repository.clearDocuments(deliberationId);
    return this.service.get(deliberationId);
  }
}
