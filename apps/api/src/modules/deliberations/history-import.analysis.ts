import {
  computeResults,
  GradingInputError,
  type GradingConfig,
  type GradingInput,
  type GradingPeriod,
  type GradingResult,
  type MarkValue,
} from '@educore/shared';
import type {
  HistoryAnalysisDto,
  HistoryAnomalyDto,
  HistoryComparisonDto,
  HistoryDifferenceDto,
  HistoryImportMapping,
  HistorySemesterDto,
  HistoryStudentDto,
  HistoryTrailerRole,
  HistoryUnitRole,
} from '@educore/validation';
import { suggestUnitCode } from '../academics/curriculum-labels';

/**
 * Analyse d'une promotion à importer (docs/modules/24-import-promotions.md) : lecture des onglets de semestres selon la
 * correspondance, maquette déduite des notes (poids des EC, coefficients des UE), recalcul par le moteur avec la règle
 * de l'établissement et comparaison aux colonnes de contrôle du fichier. Fonction pure : rien n'est enregistré.
 */

/** Un onglet, cellules en texte ; `rows[0]` est la ligne 1 du classeur. */
export interface SheetData {
  name: string;
  rows: string[][];
}

export interface AnalysisRule {
  name: string;
  config: GradingConfig;
}

const MAX_DIFFERENCES = 300;
const MAX_ANOMALIES = 500;

// ─── Détection de la correspondance ───

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * Propose une correspondance quand le classeur a la forme connue « EC puis bloc EF20/EF40/ES20/ES60/PS20/DS20/UE…M/C/D,
 * fin de ligne MSn » (fichiers d'IUP-Santé). Sinon null : la correspondance se règle à l'écran.
 */
export function detectMapping(sheets: SheetData[]): HistoryImportMapping | null {
  const semesters: HistoryImportMapping['semesters'] = [];
  let headers: string[] | null = null;
  for (const sheet of sheets) {
    const head = (sheet.rows[0] ?? []).map((h) => h.trim());
    if (!head.some((h) => /^EF20\w+$/.test(h)) || !head.some((h) => /^UE\w+M$/.test(h))) continue;
    const n = /S\s*(\d+)\s*$/i.exec(sheet.name);
    if (!n) continue;
    const index = Number(n[1]);
    semesters.push({
      sheet: sheet.name,
      year: Math.ceil(index / 2),
      semester: ((index - 1) % 2) + 1,
    });
    headers ??= head;
  }
  if (!headers || semesters.length === 0) return null;
  const find = (...names: string[]) =>
    headers!.find((h) => names.some((n) => norm(h) === norm(n))) ?? null;
  const matricule = find('Matricule');
  const lastName = find('Nom');
  const firstName = find('Prénom', 'Prenom');
  if (!matricule || !lastName || !firstName) return null;
  return {
    headerRow: 1,
    identity: { matricule, lastName, firstName, identityLine: find('Première ligne') },
    semesters: semesters.sort((a, b) => a.year - b.year || a.semester - b.semester),
    block: {
      startsWith: 'EF20',
      roles: [
        'subjectsAverage',
        'ignore',
        'unitExam',
        'ignore',
        'ignore',
        'retake',
        'mark',
        'credits',
        'decision',
      ],
      unitCodePattern: 'UE{ue}M',
    },
    trailer: {
      startsWith: 'MS',
      roles: [
        'average',
        'ignore',
        'credits',
        'decision',
        'yearAverage',
        'ignore',
        'yearCredits',
        'yearDecision',
      ],
    },
    absentText: '-',
    retakeFromMark: true,
  };
}

// ─── Lecture d'un onglet ───

interface UnitLayout {
  code: string;
  subjects: { code: string; col: number }[];
  cols: Partial<Record<HistoryUnitRole, number>>;
}

interface SheetLayout {
  units: UnitLayout[];
  trailer: Partial<Record<HistoryTrailerRole, number>>;
  identity: { matricule: number; lastName: number; firstName: number; identityLine: number | null };
}

type Parsed = { ok: true; value: MarkValue } | { ok: false };

function parseMark(text: string, absent: string): Parsed {
  const t = text.trim();
  if (t === '') return { ok: true, value: null };
  if (absent && t === absent) return { ok: true, value: 'ABS' };
  if (/^\d+([.,]\d+)?$/.test(t)) return { ok: true, value: t.replace(',', '.') };
  return { ok: false };
}

const toNumber = (text: string | undefined): number | null => {
  const t = (text ?? '').trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function layoutOf(head: string[], mapping: HistoryImportMapping): SheetLayout | string {
  const col = (name: string) => head.findIndex((h) => norm(h) === norm(name));
  const identity = {
    matricule: col(mapping.identity.matricule),
    lastName: col(mapping.identity.lastName),
    firstName: col(mapping.identity.firstName),
    identityLine: mapping.identity.identityLine ? col(mapping.identity.identityLine) : null,
  };
  for (const [key, label] of [
    ['matricule', mapping.identity.matricule],
    ['lastName', mapping.identity.lastName],
    ['firstName', mapping.identity.firstName],
  ] as const) {
    if (identity[key] < 0) return `Colonne « ${label} » introuvable.`;
  }
  if (identity.identityLine !== null && identity.identityLine < 0) identity.identityLine = null;

  const start =
    Math.max(
      identity.matricule,
      identity.lastName,
      identity.firstName,
      identity.identityLine ?? -1,
    ) + 1;
  let end = head.findIndex((h, i) => i >= start && h.startsWith(mapping.trailer.startsWith));
  if (end < 0) end = head.length;
  const unitCode = new RegExp(
    `^${escape(mapping.block.unitCodePattern).replace('\\{ue\\}', '(.+)')}$`,
  );
  const units: UnitLayout[] = [];
  let pending: { code: string; col: number }[] = [];
  for (let c = start; c < end; c++) {
    const h = head[c]?.trim() ?? '';
    if (h.startsWith(mapping.block.startsWith)) {
      const cols: UnitLayout['cols'] = {};
      mapping.block.roles.forEach((role, i) => {
        if (role !== 'ignore') cols[role] = c + i;
      });
      const markHeader = cols.mark !== undefined ? (head[cols.mark] ?? '').trim() : '';
      const read = unitCode.exec(markHeader)?.[1] ?? `UE${units.length + 1}`;
      // « UE111M » ne donne que le numéro : le vrai code (SIO111) est le préfixe commun des matières (D-102).
      const code =
        suggestUnitCode(
          read,
          pending.map((p) => p.code),
        ) ?? read;
      units.push({ code, subjects: pending, cols });
      pending = [];
      c += mapping.block.roles.length - 1;
    } else if (h) {
      pending.push({ code: h, col: c });
    }
  }
  if (units.length === 0)
    return `Aucun bloc d'UE (colonnes commençant par « ${mapping.block.startsWith} »).`;
  if (pending.length > 0)
    return `Colonnes après le dernier bloc d'UE non reconnues : ${pending.map((p) => p.code).join(', ')}.`;
  const trailer: SheetLayout['trailer'] = {};
  if (end < head.length) {
    mapping.trailer.roles.forEach((role, i) => {
      if (role !== 'ignore' && end + i < head.length) trailer[role] = end + i;
    });
  }
  return { units, trailer, identity };
}

// ─── Déduction de la maquette ───

/** Moindres carrés sans constante (équations normales, pivot de Gauss) ; null si le système est dégénéré. */
function leastSquares(x: number[][], y: number[]): number[] | null {
  const n = x[0]?.length ?? 0;
  if (n === 0 || x.length < n) return null;
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  for (let r = 0; r < x.length; r++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) a[i]![j]! += x[r]![i]! * x[r]![j]!;
      a[i]![n]! += x[r]![i]! * y[r]!;
    }
  }
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[p]![i]!)) p = k;
    [a[i], a[p]] = [a[p]!, a[i]!];
    if (Math.abs(a[i]![i]!) < 1e-9) return null;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = a[k]![i]! / a[i]![i]!;
      for (let j = i; j <= n; j++) a[k]![j]! -= f * a[i]![j]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

const markNumber = (v: MarkValue): number | null =>
  v === 'ABS' ? 0 : v === null || v === '' ? null : Number(v);

/** Poids des EC : part de chaque EC dans la moyenne des EC, rapportée aux crédits de l'UE, au demi-point. */
function subjectWeights(
  samples: { marks: (number | null)[]; average: number | null }[],
  count: number,
  credits: number,
): number[] {
  if (count === 1) return [credits > 0 ? credits : 1];
  const usable = samples.filter((s) => s.average !== null && s.marks.every((m) => m !== null)) as {
    marks: number[];
    average: number;
  }[];
  const shares = leastSquares(
    usable.map((s) => s.marks),
    usable.map((s) => s.average),
  );
  const total = credits > 0 ? credits : count;
  if (!shares || shares.some((s) => !Number.isFinite(s))) return new Array<number>(count).fill(1);
  return shares.map((s) => Math.max(0.5, Math.round(s * total * 2) / 2));
}

/** Coefficients des UE : plus petit multiplicateur qui rend les parts presque entières. */
function unitCoefficients(shares: number[]): number[] {
  let best = { k: shares.length, err: Infinity };
  for (let k = shares.length; k <= 60; k++) {
    const err = shares.reduce((acc, s) => acc + Math.abs(s * k - Math.round(s * k)), 0);
    if (err < best.err - 1e-9) best = { k, err };
    if (err / shares.length < 0.03) break;
  }
  return shares.map((s) => Math.max(1, Math.round(s * best.k)));
}

// ─── Analyse ───

/** Notes lues dans le fichier (indépendantes de la règle) : null = cellule vide ou rejetée. */
export interface HistoryMarks {
  /** Par EC, clé `UE:EC`. */
  subjects: Record<string, MarkValue>;
  /** Examen de chaque UE. */
  unitExams: Record<string, MarkValue>;
  /** Rattrapage de chaque UE (seulement les UE rattrapées). */
  retakes: Record<string, MarkValue>;
}

export interface StudentSemester {
  sheet: string;
  row: number;
  matricule: string;
  lastName: string;
  firstName: string;
  identityLine: string | null;
  raw: HistoryMarks;
  input: GradingInput | null;
  marks: Map<string, number | null>;
  average: number | null;
  decision: string;
  yearAverage: number | null;
  yearCredits: number | null;
}

export interface SemesterCalc {
  dto: HistorySemesterDto;
  period: GradingPeriod;
  rows: StudentSemester[];
}

const round2 = (v: number) => Math.round(v * 100 + 1e-9) / 100;
const same = (a: number, b: number) => Math.abs(round2(a) - round2(b)) < 0.001;
const fr = (v: number | null) => (v === null ? '—' : round2(v).toFixed(2).replace('.', ','));
const validatedText = (text: string) => {
  const t = norm(text);
  return t.startsWith('valid') || t.startsWith('admis');
};

export function analyzeHistory(
  sheets: SheetData[],
  mapping: HistoryImportMapping,
  rule: AnalysisRule | null,
): Omit<HistoryAnalysisDto, 'sheets' | 'mapping'> {
  const read = readHistory(sheets, mapping, rule);
  return {
    semesters: read.semesters.map((s) => s.dto),
    students: read.students,
    anomalies: read.anomalies,
    comparison: rule ? compare(rule, read.semesters, read.anomaly) : null,
  };
}

/** Lecture du classeur selon la correspondance : maquette déduite, notes de chaque étudiant, anomalies. */
export function readHistory(
  sheets: SheetData[],
  mapping: HistoryImportMapping,
  rule: AnalysisRule | null,
): {
  semesters: SemesterCalc[];
  students: HistoryStudentDto[];
  anomalies: HistoryAnomalyDto[];
  anomaly: (a: HistoryAnomalyDto) => void;
} {
  const anomalies: HistoryAnomalyDto[] = [];
  const anomaly = (a: HistoryAnomalyDto) => {
    if (anomalies.length < MAX_ANOMALIES) anomalies.push(a);
  };
  const students = new Map<string, HistoryStudentDto>();
  const max = rule ? rule.config.scale.max : 20;
  const semesters: SemesterCalc[] = [];

  for (const s of mapping.semesters) {
    const sheet = sheets.find((x) => x.name === s.sheet);
    if (!sheet) {
      anomaly({
        sheet: s.sheet,
        row: 0,
        matricule: '',
        column: '',
        value: '',
        message: 'Onglet introuvable.',
      });
      continue;
    }
    const head = (sheet.rows[mapping.headerRow - 1] ?? []).map((h) => (h ?? '').trim());
    const layout = layoutOf(head, mapping);
    if (typeof layout === 'string') {
      anomaly({
        sheet: s.sheet,
        row: mapping.headerRow,
        matricule: '',
        column: '',
        value: '',
        message: layout,
      });
      continue;
    }
    const cell = (row: string[], c: number | undefined) =>
      c === undefined ? '' : (row[c] ?? '').trim();
    const dataRows = sheet.rows
      .map((cells, i) => ({ cells, line: i + 1 }))
      .slice(mapping.headerRow)
      .filter((r) => cell(r.cells, layout.identity.matricule) !== '');

    // Maquette déduite.
    const units = layout.units.map((u) => {
      const credits = Math.max(
        0,
        ...dataRows.map((r) => toNumber(cell(r.cells, u.cols.credits)) ?? 0),
      );
      const samples = dataRows.map((r) => ({
        marks: u.subjects.map((sub) => {
          const p = parseMark(cell(r.cells, sub.col), mapping.absentText);
          return p.ok ? markNumber(p.value) : null;
        }),
        average: toNumber(cell(r.cells, u.cols.subjectsAverage)),
      }));
      const weights =
        u.cols.subjectsAverage !== undefined
          ? subjectWeights(samples, u.subjects.length, credits)
          : new Array<number>(u.subjects.length).fill(1);
      return { layout: u, credits, weights };
    });
    let coefficients = units.map((u) => (u.credits > 0 ? u.credits : 1));
    let fitError: number | null = null;
    if (
      layout.trailer.average !== undefined &&
      units.every((u) => u.layout.cols.mark !== undefined)
    ) {
      const usable = dataRows
        .map((r) => ({
          marks: units.map((u) => toNumber(cell(r.cells, u.layout.cols.mark))),
          average: toNumber(cell(r.cells, layout.trailer.average)),
        }))
        .filter((x) => x.average !== null && x.marks.every((m) => m !== null)) as {
        marks: number[];
        average: number;
      }[];
      const shares = leastSquares(
        usable.map((x) => x.marks),
        usable.map((x) => x.average),
      );
      if (shares && shares.every((v) => Number.isFinite(v) && v > 0)) {
        coefficients = unitCoefficients(shares);
        const total = coefficients.reduce((a, b) => a + b, 0);
        fitError =
          usable.reduce(
            (acc, x) =>
              acc +
              Math.abs(
                x.marks.reduce((a, m, i) => a + m * coefficients[i]!, 0) / total - x.average,
              ),
            0,
          ) / Math.max(1, usable.length);
      }
    }
    const period: GradingPeriod = {
      id: s.sheet,
      label: s.sheet,
      units: units.map((u, i) => ({
        id: u.layout.code,
        label: u.layout.code,
        credits: u.credits,
        coefficient: coefficients[i]!,
        subjects: u.layout.subjects.map((sub, j) => ({
          id: `${u.layout.code}:${sub.code}`,
          label: sub.code,
          // Le poids déduit vaut les crédits de l'EC : il sert quelle que soit la pondération de la règle.
          coefficient: u.weights[j]!,
          credits: u.weights[j]!,
        })),
      })),
    };

    // Notes de chaque étudiant.
    const subjectKeys = rule
      ? rule.config.assessments
          .filter((a) => (a.level ?? 'subject') === 'subject')
          .map((a) => a.key)
      : [];
    const unitKeys = rule
      ? rule.config.assessments.filter((a) => a.level === 'unit').map((a) => a.key)
      : [];
    const rows: StudentSemester[] = [];
    for (const r of dataRows) {
      const matricule = cell(r.cells, layout.identity.matricule).toUpperCase();
      const known = students.get(matricule);
      if (known) known.sheets.push(s.sheet);
      else
        students.set(matricule, {
          matricule,
          lastName: cell(r.cells, layout.identity.lastName),
          firstName: cell(r.cells, layout.identity.firstName),
          identityLine:
            layout.identity.identityLine === null
              ? null
              : cell(r.cells, layout.identity.identityLine) || null,
          sheets: [s.sheet],
        });
      let readable = true;
      const read = (c: number | undefined): MarkValue => {
        const text = cell(r.cells, c);
        const p = parseMark(text, mapping.absentText);
        const column = c === undefined ? '' : (head[c] ?? '');
        if (!p.ok) {
          anomaly({
            sheet: s.sheet,
            row: r.line,
            matricule,
            column,
            value: text,
            message: 'Note illisible.',
          });
          readable = false;
          return null;
        }
        const n = markNumber(p.value);
        if (n !== null && (n < 0 || n > max)) {
          anomaly({
            sheet: s.sheet,
            row: r.line,
            matricule,
            column,
            value: text,
            message: `Note hors barème (0 à ${max}).`,
          });
          readable = false;
          return null;
        }
        return p.value;
      };
      const raw: HistoryMarks = { subjects: {}, unitExams: {}, retakes: {} };
      const input: GradingInput = {
        periods: [period],
        marks: {},
        unitMarks: {},
        unitRetakeMarks: {},
        retakeMarks: {},
      };
      const marks = new Map<string, number | null>();
      for (const u of units) {
        for (const sub of u.layout.subjects) {
          const v = read(sub.col);
          raw.subjects[`${u.layout.code}:${sub.code}`] = v;
          input.marks[`${u.layout.code}:${sub.code}`] = Object.fromEntries(
            subjectKeys.map((k) => [k, v]),
          );
        }
        if (u.layout.cols.unitExam !== undefined) {
          const v = read(u.layout.cols.unitExam);
          raw.unitExams[u.layout.code] = v;
          input.unitMarks![u.layout.code] = Object.fromEntries(unitKeys.map((k) => [k, v]));
        }
        const retakeText = cell(r.cells, u.layout.cols.retake);
        if (retakeText !== '') {
          const v = mapping.retakeFromMark ? read(u.layout.cols.mark) : read(u.layout.cols.retake);
          raw.retakes[u.layout.code] = v;
          input.unitRetakeMarks![u.layout.code] = v;
        }
        marks.set(u.layout.code, toNumber(cell(r.cells, u.layout.cols.mark)));
      }
      rows.push({
        sheet: s.sheet,
        row: r.line,
        matricule,
        lastName: cell(r.cells, layout.identity.lastName),
        firstName: cell(r.cells, layout.identity.firstName),
        identityLine:
          layout.identity.identityLine === null
            ? null
            : cell(r.cells, layout.identity.identityLine) || null,
        raw,
        input: readable ? input : null,
        marks,
        average: toNumber(cell(r.cells, layout.trailer.average)),
        decision: cell(r.cells, layout.trailer.decision),
        yearAverage: toNumber(cell(r.cells, layout.trailer.yearAverage)),
        yearCredits: toNumber(cell(r.cells, layout.trailer.yearCredits)),
      });
    }
    semesters.push({
      period,
      rows,
      dto: {
        sheet: s.sheet,
        year: s.year,
        semester: s.semester,
        students: rows.length,
        fitError: fitError === null ? null : Math.round(fitError * 10_000) / 10_000,
        units: period.units.map((u) => ({
          code: u.id,
          credits: u.credits,
          coefficient: u.coefficient,
          subjects: u.subjects.map((sub) => ({ code: sub.label, coefficient: sub.coefficient })),
        })),
      },
    });
  }

  return { semesters, students: [...students.values()], anomalies, anomaly };
}

// ─── Recalcul et comparaison ───

function compare(
  rule: AnalysisRule,
  semesters: SemesterCalc[],
  anomaly: (a: HistoryAnomalyDto) => void,
): HistoryComparisonDto {
  const out: HistoryComparisonDto = {
    ruleName: rule.name,
    units: { checked: 0, equal: 0 },
    semesters: { checked: 0, equal: 0 },
    decisions: { checked: 0, equal: 0 },
    years: { checked: 0, equal: 0 },
    differences: [],
  };
  const diff = (d: HistoryDifferenceDto) => {
    if (out.differences.length < MAX_DIFFERENCES) out.differences.push(d);
  };
  const run = (input: GradingInput, where: StudentSemester): GradingResult | null => {
    try {
      return computeResults(rule.config, input);
    } catch (error) {
      if (!(error instanceof GradingInputError)) throw error;
      anomaly({
        sheet: where.sheet,
        row: where.row,
        matricule: where.matricule,
        column: '',
        value: '',
        message: error.message,
      });
      return null;
    }
  };

  for (const s of semesters) {
    for (const st of s.rows) {
      if (!st.input) continue;
      const result = run(st.input, st);
      const period = result?.periods[0];
      if (!period) continue;
      for (const u of period.units) {
        const file = st.marks.get(u.id) ?? null;
        if (file === null) continue;
        out.units.checked++;
        if (u.average !== null && same(u.average, file)) out.units.equal++;
        else
          diff({
            sheet: st.sheet,
            row: st.row,
            matricule: st.matricule,
            item: u.id,
            file: fr(file),
            educore: fr(u.average),
          });
      }
      if (st.average !== null) {
        out.semesters.checked++;
        if (period.average !== null && same(period.average, st.average)) out.semesters.equal++;
        else
          diff({
            sheet: st.sheet,
            row: st.row,
            matricule: st.matricule,
            item: 'Moyenne du semestre',
            file: fr(st.average),
            educore: fr(period.average),
          });
      }
      if (st.decision) {
        out.decisions.checked++;
        const ours = period.status === 'validated' || period.status === 'compensated';
        if (ours === validatedText(st.decision)) out.decisions.equal++;
        else
          diff({
            sheet: st.sheet,
            row: st.row,
            matricule: st.matricule,
            item: 'Décision du semestre',
            file: st.decision,
            educore: ours ? 'Validé' : 'Non validé',
          });
      }
    }
  }

  // Années : semestres d'une même année du cursus, calculés ensemble.
  const years = new Map<number, SemesterCalc[]>();
  for (const s of semesters) years.set(s.dto.year, [...(years.get(s.dto.year) ?? []), s]);
  for (const group of years.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.dto.semester - b.dto.semester);
    const last = group[group.length - 1]!;
    for (const st of last.rows) {
      if (st.yearAverage === null && st.yearCredits === null) continue;
      const parts = group.map((g) => g.rows.find((r) => r.matricule === st.matricule));
      if (parts.some((p) => !p?.input)) continue;
      const input: GradingInput = {
        periods: group.map((g) => g.period),
        marks: Object.assign({}, ...parts.map((p) => p!.input!.marks)),
        unitMarks: Object.assign({}, ...parts.map((p) => p!.input!.unitMarks)),
        unitRetakeMarks: Object.assign({}, ...parts.map((p) => p!.input!.unitRetakeMarks)),
        retakeMarks: {},
      };
      const result = run(input, st);
      if (!result) continue;
      out.years.checked++;
      const avgOk =
        st.yearAverage === null ||
        (result.average !== null && same(result.average, st.yearAverage));
      const crOk = st.yearCredits === null || result.creditsEarned === st.yearCredits;
      if (avgOk && crOk) out.years.equal++;
      else
        diff({
          sheet: st.sheet,
          row: st.row,
          matricule: st.matricule,
          item: `Année ${last.dto.year}`,
          file: `${fr(st.yearAverage)} · ${st.yearCredits ?? '—'} crédits`,
          educore: `${fr(result.average)} · ${result.creditsEarned} crédits`,
        });
    }
  }
  return out;
}
