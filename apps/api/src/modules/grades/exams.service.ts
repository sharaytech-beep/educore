import { Injectable } from '@nestjs/common';
import { fromZoned, toZoned } from '@educore/shared';
import type {
  ClassDto,
  ExamCandidateDto,
  ExamPaperDto,
  ExamPaperInput,
  ExamSessionDetail,
  ExamSessionDto,
  ExamSessionInput,
  UpdateExamPaperInput,
} from '@educore/validation';
import { AuditService } from '../../core/audit/audit.service';
import {
  conflict,
  currentInstitutionId,
  currentUserId,
  fromIsoDate,
  notFound,
  toIsoDate,
} from '../../core/common';
import { StructureService } from '../academics/structure.service';
import type { GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';
import { AcademicYearsService } from '../institution/academic-years.service';
import { SitesService } from '../institution/sites.service';
import { StudentsService } from '../students/students.service';
import { TeachersService } from '../teachers/teachers.service';
import { GradesAudit as A } from './grades.permissions';
import { GradesRepository, type PaperRow } from './grades.repository';
import { GradesService } from './grades.service';

type SessionRow = NonNullable<Awaited<ReturnType<GradesRepository['findExamSession']>>>;

const frDate = (iso: string) => iso.split('-').reverse().join('/');

/**
 * Sessions d'examen (module 12) : épreuves planifiées (une évaluation de type examen par classe et matière), salles,
 * surveillants, candidats, feuilles d'émargement et convocations (PDF du moteur de documents, module 08).
 */
@Injectable()
export class ExamsService {
  constructor(
    private readonly repository: GradesRepository,
    private readonly grades: GradesService,
    private readonly structure: StructureService,
    private readonly years: AcademicYearsService,
    private readonly sites: SitesService,
    private readonly students: StudentsService,
    private readonly teachers: TeachersService,
    private readonly documents: DocumentsService,
    private readonly audit: AuditService,
  ) {}

  private timeZone() {
    return this.repository.institutionTimeZone(currentInstitutionId());
  }

  async list(academicYearId?: string): Promise<ExamSessionDto[]> {
    const year = academicYearId ?? (await this.years.resolveActive())?.id;
    const rows = await this.repository.listExamSessions(year);
    return Promise.all(rows.map((r) => this.dto(r)));
  }

  async get(id: string): Promise<ExamSessionDetail> {
    const row = await this.session(id);
    const papers = await this.repository.papers(id);
    return { ...(await this.dto(row)), paperList: await this.paperDtos(row.id, papers) };
  }

  async create(input: ExamSessionInput): Promise<ExamSessionDetail> {
    const year = await this.years.resolveActive();
    if (!year) throw conflict('NO_ACADEMIC_YEAR', 'Aucune année académique de travail.');
    const detail = await this.years.get(year.id);
    if (detail.status === 'closed') {
      throw conflict('YEAR_CLOSED', 'L’année académique est clôturée : lecture seule.');
    }
    this.checkDates(detail, input);
    const row = await this.repository.tx(async (tx) => {
      const created = await this.repository.createExamSession(tx, {
        institutionId: currentInstitutionId(),
        academicYearId: year.id,
        academicPeriodId: input.academicPeriodId ?? null,
        name: input.name,
        kind: input.kind,
        startDate: fromIsoDate(input.startDate),
        endDate: fromIsoDate(input.endDate),
        excludeUnpaid: input.excludeUnpaid,
        createdById: currentUserId(),
      });
      await this.audit.log(
        {
          action: A.examSessionCreated,
          entity: 'exam_session',
          entityId: created.id,
          after: input,
        },
        tx,
      );
      return created;
    });
    return this.get(row.id);
  }

  private checkDates(
    year: { startDate: string; endDate: string; periods: { id: string }[] },
    input: { startDate: string; endDate: string; academicPeriodId?: string | null },
  ) {
    if (input.startDate < year.startDate || input.endDate > year.endDate) {
      throw conflict('OUTSIDE_YEAR', 'Les dates de la session sortent de l’année académique.');
    }
    if (input.academicPeriodId && !year.periods.some((p) => p.id === input.academicPeriodId)) {
      throw notFound('Période introuvable dans l’année.');
    }
  }

  async update(
    id: string,
    input: ExamSessionInput & { close?: boolean },
  ): Promise<ExamSessionDetail> {
    const row = await this.session(id);
    if (row.status === 'closed') throw conflict('SESSION_CLOSED', 'Cette session est close.');
    this.checkDates(await this.years.get(row.academicYearId), input);
    await this.repository.tx(async (tx) => {
      await this.repository.updateExamSession(tx, id, {
        name: input.name,
        kind: input.kind,
        academicPeriodId: input.academicPeriodId ?? null,
        startDate: fromIsoDate(input.startDate),
        endDate: fromIsoDate(input.endDate),
        excludeUnpaid: input.excludeUnpaid,
      });
      await this.audit.log(
        { action: A.examSessionUpdated, entity: 'exam_session', entityId: id, after: input },
        tx,
      );
    });
    return this.get(id);
  }

  async close(id: string): Promise<ExamSessionDetail> {
    await this.session(id);
    await this.repository.tx(async (tx) => {
      await this.repository.updateExamSession(tx, id, { status: 'closed' });
      await this.audit.log(
        {
          action: A.examSessionUpdated,
          entity: 'exam_session',
          entityId: id,
          after: { status: 'closed' },
        },
        tx,
      );
    });
    return this.get(id);
  }

  // ─── Épreuves ───

  async addPaper(id: string, input: ExamPaperInput): Promise<ExamSessionDetail> {
    const row = await this.session(id);
    if (row.status === 'closed') throw conflict('SESSION_CLOSED', 'Cette session est close.');
    const tz = await this.timeZone();
    const startsAt = fromZoned(input.date, input.startTime, tz);
    const endsAt = fromZoned(input.date, input.endTime, tz);
    const start = toIsoDate(row.startDate);
    const end = toIsoDate(row.endDate);
    if (input.date < start || input.date > end) {
      throw conflict(
        'OUTSIDE_SESSION',
        `L’épreuve doit avoir lieu entre le ${frDate(start)} et le ${frDate(end)}.`,
      );
    }
    const klass = await this.structure.getClass(input.classId);
    if (klass.academicYearId !== row.academicYearId) {
      throw conflict('OTHER_YEAR', 'Cette classe n’appartient pas à l’année de la session.');
    }
    if (input.roomId) await this.sites.getRoom(input.roomId);
    for (const t of input.supervisorIds) await this.teachers.nameOf(t);
    const targetName = input.teachingUnitId
      ? (await this.grades.classUnit(klass, input.teachingUnitId)).name
      : (await this.structure.getSubject(input.subjectId!)).name;
    const assessment = await this.grades.create(
      {
        classId: input.classId,
        subjectId: input.subjectId ?? null,
        teachingUnitId: input.teachingUnitId ?? null,
        academicPeriodId: row.academicPeriodId,
        title: input.title ?? `${row.kind === 'retake' ? 'Rattrapage' : 'Examen'} — ${targetName}`,
        type: 'exam',
        component: input.component,
        gradeScaleId: input.gradeScaleId,
        coefficient: input.coefficient,
        date: input.date,
        notes: null,
      },
      row.id,
    );
    await this.repository.tx(async (tx) => {
      const paper = await this.repository.createPaper(tx, {
        institutionId: currentInstitutionId(),
        examSessionId: row.id,
        assessmentId: assessment.id,
        startsAt,
        endsAt,
        roomId: input.roomId ?? null,
      });
      await this.repository.setSupervisors(
        tx,
        paper.id,
        input.supervisorIds,
        currentInstitutionId(),
      );
      await this.audit.log(
        { action: A.paperCreated, entity: 'exam_paper', entityId: paper.id, after: input },
        tx,
      );
    });
    return this.get(id);
  }

  async updatePaper(paperId: string, input: UpdateExamPaperInput): Promise<ExamSessionDetail> {
    const paper = await this.repository.findPaper(paperId);
    if (!paper) throw notFound('Épreuve introuvable.');
    const row = await this.session(paper.examSessionId);
    if (row.status === 'closed') throw conflict('SESSION_CLOSED', 'Cette session est close.');
    const tz = await this.timeZone();
    const current = { start: toZoned(paper.startsAt, tz), end: toZoned(paper.endsAt, tz) };
    const date = input.date ?? current.start.date;
    const startTime = input.startTime ?? current.start.time;
    const endTime = input.endTime ?? current.end.time;
    if (startTime >= endTime) throw conflict('INVALID_TIMES', 'La fin doit suivre le début.');
    if (input.roomId) await this.sites.getRoom(input.roomId);
    for (const t of input.supervisorIds ?? []) await this.teachers.nameOf(t);
    await this.repository.tx(async (tx) => {
      await this.repository.updatePaper(tx, paperId, {
        startsAt: fromZoned(date, startTime, tz),
        endsAt: fromZoned(date, endTime, tz),
        ...(input.roomId !== undefined ? { roomId: input.roomId } : {}),
      });
      if (input.supervisorIds) {
        await this.repository.setSupervisors(
          tx,
          paperId,
          input.supervisorIds,
          currentInstitutionId(),
        );
      }
      await this.audit.log(
        { action: A.paperUpdated, entity: 'exam_paper', entityId: paperId, after: input },
        tx,
      );
    });
    return this.get(row.id);
  }

  // ─── Candidats ───

  /**
   * Ajoute les étudiants inscrits dans les classes des épreuves (ceux déjà présents sont gardés). L'option
   * « exclure les non à jour de paiement » attend le module finances : elle n'exclut encore personne (D-49).
   */
  async generateCandidates(id: string): Promise<{ added: number; total: number }> {
    const row = await this.session(id);
    if (row.status === 'closed') throw conflict('SESSION_CLOSED', 'Cette session est close.');
    const papers = await this.repository.papers(id);
    if (papers.length === 0) {
      throw conflict(
        'NO_PAPERS',
        'Ajoutez d’abord les épreuves : les candidats viennent de leurs classes.',
      );
    }
    const institutionId = currentInstitutionId();
    const rows: {
      examSessionId: string;
      studentId: string;
      classId: string;
      institutionId: string;
    }[] = [];
    for (const classId of new Set(papers.map((p) => p.assessment.classId))) {
      for (const s of await this.students.classRoster(classId)) {
        rows.push({ examSessionId: id, studentId: s.id, classId, institutionId });
      }
    }
    const added = await this.repository.tx(async (tx) => {
      const res = await this.repository.addCandidates(tx, rows);
      await this.audit.log(
        {
          action: A.candidatesGenerated,
          entity: 'exam_session',
          entityId: id,
          after: { added: res.count },
        },
        tx,
      );
      return res.count;
    });
    return { added, total: (await this.repository.candidates(id)).length };
  }

  async candidates(id: string, classId?: string): Promise<ExamCandidateDto[]> {
    await this.session(id);
    const rows = await this.repository.candidates(id, classId);
    const classes = new Map<string, string>();
    for (const c of new Set(rows.map((r) => r.classId))) {
      classes.set(c, (await this.structure.getClass(c).catch(() => null))?.name ?? '');
    }
    return rows.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      matricule: r.student.matricule,
      firstName: r.student.firstName,
      lastName: r.student.lastName,
      classId: r.classId,
      className: classes.get(r.classId) ?? '',
      excluded: r.excludedAt !== null,
      exclusionReason: r.exclusionReason,
    }));
  }

  async setExcluded(candidateId: string, reason: string | null): Promise<ExamCandidateDto> {
    const c = await this.repository.findCandidate(candidateId);
    if (!c) throw notFound('Candidat introuvable.');
    const row = await this.session(c.examSessionId);
    if (row.status === 'closed') throw conflict('SESSION_CLOSED', 'Cette session est close.');
    await this.repository.tx(async (tx) => {
      await this.repository.updateCandidate(tx, candidateId, {
        excludedAt: reason ? new Date() : null,
        exclusionReason: reason,
      });
      await this.audit.log(
        {
          action: reason ? A.candidateExcluded : A.candidateIncluded,
          entity: 'exam_candidate',
          entityId: candidateId,
          after: { reason },
        },
        tx,
      );
    });
    return (await this.candidates(c.examSessionId)).find((x) => x.id === candidateId)!;
  }

  // ─── Documents ───

  /** Feuille d'émargement d'une épreuve : candidats non exclus de la classe, colonne de signature. */
  async attendanceSheet(paperId: string): Promise<GeneratedDocument> {
    const paper = await this.repository.findPaper(paperId);
    if (!paper) throw notFound('Épreuve introuvable.');
    const row = await this.session(paper.examSessionId);
    const [dto] = await this.paperDtos(row.id, [paper]);
    const list = (await this.candidates(row.id, paper.assessment.classId)).filter(
      (c) => !c.excluded,
    );
    if (list.length === 0) {
      throw conflict('NO_CANDIDATES', 'Aucun candidat : générez d’abord la liste des candidats.');
    }
    return this.documents.table({
      title: `Feuille d’émargement — ${dto!.subjectName}`,
      subtitle: `${row.name} · ${dto!.className} · ${frDate(dto!.date)} ${dto!.startTime}–${dto!.endTime}${dto!.roomName ? ` · ${dto!.roomName}` : ''}${dto!.supervisors.length ? ` · Surveillance : ${dto!.supervisors.map((s) => s.name).join(', ')}` : ''}`,
      columns: ['N°', 'Matricule', 'Nom', 'Prénom', 'Signature'],
      rows: list.map((c, i) => [i + 1, c.matricule, c.lastName, c.firstName, '']),
      fileName: `emargement-${dto!.subjectName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
    });
  }

  /** Convocation d'un candidat (ou de tous : une ligne par candidat et par épreuve de sa classe). */
  async convocations(id: string, candidateId?: string): Promise<GeneratedDocument> {
    const row = await this.session(id);
    const papers = await this.paperDtos(row.id, await this.repository.papers(id));
    const list = (await this.candidates(id)).filter(
      (c) => !c.excluded && (!candidateId || c.id === candidateId),
    );
    if (candidateId && list.length === 0) throw notFound('Candidat introuvable.');
    const rows = list.flatMap((c) =>
      papers
        .filter((p) => p.classId === c.classId)
        .map((p) => [
          c.matricule,
          `${c.lastName} ${c.firstName}`,
          p.subjectName,
          frDate(p.date),
          `${p.startTime}–${p.endTime}`,
          p.roomName ?? '—',
        ]),
    );
    if (rows.length === 0) throw conflict('NO_CANDIDATES', 'Aucune épreuve pour ces candidats.');
    const one = candidateId ? list[0]! : null;
    return this.documents.table({
      title: one ? `Convocation — ${one.lastName} ${one.firstName}` : `Convocations — ${row.name}`,
      subtitle: `${row.name} · du ${frDate(toIsoDate(row.startDate))} au ${frDate(toIsoDate(row.endDate))}. Présentez-vous 15 minutes avant chaque épreuve avec votre carte d’étudiant.`,
      columns: ['Matricule', 'Candidat', 'Épreuve', 'Date', 'Horaire', 'Salle'],
      rows,
      fileName: one ? `convocation-${one.matricule}.pdf` : 'convocations.pdf',
    });
  }

  // ─── Outils ───

  private async session(id: string): Promise<SessionRow> {
    const row = await this.repository.findExamSession(id);
    if (!row) throw notFound('Session d’examen introuvable.');
    return row;
  }

  private async dto(row: SessionRow): Promise<ExamSessionDto> {
    const year = await this.years.get(row.academicYearId).catch(() => null);
    return {
      id: row.id,
      academicYearId: row.academicYearId,
      academicPeriodId: row.academicPeriodId,
      academicPeriodName: year?.periods.find((p) => p.id === row.academicPeriodId)?.name ?? null,
      name: row.name,
      kind: row.kind,
      startDate: toIsoDate(row.startDate),
      endDate: toIsoDate(row.endDate),
      excludeUnpaid: row.excludeUnpaid,
      status: row.status,
      papers: row._count.papers,
      candidates: row._count.candidates,
    };
  }

  private async unitName(klass: ClassDto | null, teachingUnitId: string): Promise<string> {
    if (!klass) return 'UE';
    const unit = await this.grades.classUnit(klass, teachingUnitId).catch(() => null);
    return unit ? `${unit.code} — ${unit.name}` : 'UE';
  }

  private async paperDtos(sessionId: string, papers: PaperRow[]): Promise<ExamPaperDto[]> {
    if (papers.length === 0) return [];
    const tz = await this.timeZone();
    const candidates = await this.repository.candidates(sessionId);
    const subjects = await this.structure.subjectNames([
      ...new Set(papers.flatMap((p) => (p.assessment.subjectId ? [p.assessment.subjectId] : []))),
    ]);
    const out: ExamPaperDto[] = [];
    for (const p of papers) {
      const klass = await this.structure.getClass(p.assessment.classId).catch(() => null);
      const room = p.roomId ? await this.sites.getRoom(p.roomId).catch(() => null) : null;
      const supervisors = [];
      for (const s of p.supervisors) {
        supervisors.push({
          id: s.teacherId,
          name: await this.teachers.nameOf(s.teacherId).catch(() => ''),
        });
      }
      const start = toZoned(p.startsAt, tz);
      out.push({
        id: p.id,
        assessmentId: p.assessmentId,
        assessmentStatus: p.assessment.status,
        title: p.assessment.title,
        classId: p.assessment.classId,
        className: klass?.name ?? '',
        subjectId: p.assessment.subjectId,
        teachingUnitId: p.assessment.teachingUnitId,
        subjectName: p.assessment.teachingUnitId
          ? await this.unitName(klass, p.assessment.teachingUnitId)
          : (subjects.get(p.assessment.subjectId!) ?? ''),
        date: start.date,
        startTime: start.time,
        endTime: toZoned(p.endsAt, tz).time,
        roomId: p.roomId,
        roomName: room?.name ?? null,
        supervisors,
        candidates: candidates.filter((c) => c.classId === p.assessment.classId && !c.excludedAt)
          .length,
      });
    }
    return out;
  }
}
