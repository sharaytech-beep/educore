/**
 * Tests d'intégration du module 18 (prompt 18, « Tests ») : exactitude des indicateurs sur un jeu de données
 * connu (effectifs, candidatures, résultats, présences, finances), filtres, année précédente et comparatifs,
 * exports, tableau de bord personnalisable, indicateurs masqués sans permission, isolation entre établissements.
 */
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  FakeMail,
  Fixtures,
  signIn,
  testEnv,
} from '../../../core/auth/__tests__/helpers';

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;

type Agent = Awaited<ReturnType<typeof signIn>>;
type Inst = { id: string; roles: Record<string, string> };
type Value = {
  code: string;
  result: {
    kind: string;
    value?: number | null;
    hint?: string | null;
    rows?: Array<Record<string, unknown>>;
    points?: Array<{ period: string; value: number }>;
    items?: unknown[];
  };
  previous: { yearName: string; value: number | null } | null;
  ignoredFilters: string[];
};

let A: Inst;
let B: Inst;
let dgA: Agent;
let dgB: Agent;
let accountantA: Agent;
let registrarA: Agent;
let teacherA: Agent;
const ids: Record<string, string> = {};

const date = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Jeu de données connu de l'établissement A (valeurs attendues calculées à la main dans les tests). */
async function seed(inst: string) {
  const o = fx.owner;
  const r = fx.run;
  const y0 = await o.academicYear.create({
    data: {
      institutionId: inst,
      name: `2024-2025 ${r}`,
      startDate: date('2024-10-01'),
      endDate: date('2025-07-31'),
    },
  });
  const y1 = await o.academicYear.create({
    data: {
      institutionId: inst,
      name: `2025-2026 ${r}`,
      startDate: date('2025-10-01'),
      endDate: date('2026-07-31'),
      isCurrent: true,
    },
  });
  ids.y0 = y0.id;
  ids.y1 = y1.id;
  const c1 = await o.campus.create({
    data: { institutionId: inst, code: 'PLT', name: `Plateau ${r}`, isMain: true },
  });
  const c2 = await o.campus.create({
    data: { institutionId: inst, code: 'THS', name: `Thiès ${r}` },
  });
  ids.c2 = c2.id;
  const degree = await o.degree.create({
    data: { institutionId: inst, code: 'LIC', name: 'Licence', system: 'lmd' },
  });
  const p1 = await o.program.create({
    data: {
      institutionId: inst,
      degreeId: degree.id,
      code: 'INF',
      name: 'Soins infirmiers',
      type: 'professional',
    },
  });
  const p2 = await o.program.create({
    data: {
      institutionId: inst,
      degreeId: degree.id,
      code: 'SF',
      name: 'Sage-femme',
      type: 'professional',
    },
  });
  ids.p1 = p1.id;
  ids.p2 = p2.id;
  const l1 = await o.level.create({
    data: { institutionId: inst, programId: p1.id, code: 'L1', name: 'L1', rank: 1 },
  });
  const l2 = await o.level.create({
    data: { institutionId: inst, programId: p1.id, code: 'L2', name: 'L2', rank: 2 },
  });
  const m1 = await o.level.create({
    data: { institutionId: inst, programId: p2.id, code: 'M1', name: 'M1', rank: 1 },
  });
  ids.l1 = l1.id;
  const klass = (
    code: string,
    yearId: string,
    programId: string,
    levelId: string,
    campusId: string,
  ) =>
    o.academicClass.create({
      data: {
        institutionId: inst,
        academicYearId: yearId,
        programId,
        levelId,
        campusId,
        code,
        name: code,
      },
    });
  const k1 = await klass('INF-L1', y1.id, p1.id, l1.id, c1.id);
  const k2 = await klass('INF-L2', y1.id, p1.id, l2.id, c1.id);
  const k3 = await klass('SF-M1', y1.id, p2.id, m1.id, c2.id);
  const k0 = await klass('INF-L1-24', y0.id, p1.id, l1.id, c1.id);

  const student = (n: number, sex: 'F' | 'M', status: string) =>
    o.student.create({
      data: {
        institutionId: inst,
        matricule: `R18-${r}-${n}`,
        firstName: `Étudiant${n}`,
        lastName: `Test${n}`,
        sex,
        status: status as never,
      },
    });
  const s1 = await student(1, 'F', 'active');
  const s2 = await student(2, 'M', 'active');
  const s3 = await student(3, 'F', 'active');
  const s4 = await student(4, 'M', 'dropped_out');
  const s5 = await student(5, 'F', 'graduated');
  const s6 = await student(6, 'F', 'active');
  const s7 = await student(7, 'M', 'active');
  const enroll = (
    s: { id: string },
    k: { id: string; academicYearId: string; programId: string; levelId: string },
    type: 'first' | 're_enrollment',
    on: string,
    status: 'active' | 'cancelled' = 'active',
  ) =>
    o.studentEnrollment.create({
      data: {
        institutionId: inst,
        studentId: s.id,
        academicYearId: k.academicYearId,
        programId: k.programId,
        levelId: k.levelId,
        classId: k.id,
        type,
        status,
        cancelReason: status === 'cancelled' ? 'Désistement' : null,
        enrolledOn: date(on),
      },
    });
  const e1 = await enroll(s1, k1, 'first', '2025-09-15');
  const e2 = await enroll(s2, k1, 'first', '2025-10-05');
  await enroll(s3, k2, 're_enrollment', '2025-09-20');
  await enroll(s4, k2, 're_enrollment', '2025-09-25');
  const e5 = await enroll(s5, k3, 'first', '2025-10-10');
  await enroll(s6, k3, 'first', '2025-10-12', 'cancelled');
  await enroll(s3, k0, 'first', '2024-09-20');
  await enroll(s4, k0, 'first', '2024-09-25');
  await enroll(s7, k0, 'first', '2024-10-02');

  // Candidatures de la campagne de l'année.
  const campaign = await o.admissionCampaign.create({
    data: {
      institutionId: inst,
      academicYearId: y1.id,
      title: 'Rentrée 2025',
      opensOn: date('2025-05-01'),
      closesOn: date('2025-09-30'),
      status: 'published',
    },
  });
  const apply = async (n: number, status: string, programId: string) => {
    const applicant = await fx.user(`candidat18-${n}`);
    return o.application.create({
      data: {
        institutionId: inst,
        campaignId: campaign.id,
        applicantUserId: applicant.id,
        status: status as never,
        programId,
        firstName: `Candidat${n}`,
        lastName: 'Test',
        email: `cand${n}-${r}@test.local`,
        submittedAt: status === 'draft' ? null : new Date('2025-06-10T10:00:00Z'),
      },
    });
  };
  await apply(1, 'accepted', p1.id);
  await apply(2, 'accepted', p1.id);
  await apply(3, 'refused', p2.id);
  await apply(4, 'under_review', p1.id);
  await apply(5, 'draft', p1.id);
  await apply(6, 'cancelled', p2.id);

  // Délibérations : seules les validées ou publiées comptent ; le rattrapage remplace la session normale.
  const deliberation = async (
    k: { id: string },
    kind: 'year' | 'period',
    status: string,
    results: Array<[{ id: string }, string, number]>,
    extra: { periodIndex?: number; session?: 'normal' | 'retake' } = {},
  ) => {
    const d = await o.deliberation.create({
      data: {
        institutionId: inst,
        academicYearId: y1.id,
        classId: k.id,
        kind,
        title: `${kind} ${k.id.slice(0, 4)}`,
        status: 'computed',
        periodIndex: extra.periodIndex ?? null,
        session: extra.session ?? 'normal',
      },
    });
    for (const [s, decision, average] of results) {
      await o.deliberationResult.create({
        data: {
          institutionId: inst,
          deliberationId: d.id,
          studentId: s.id,
          average,
          engineStatus: 'complete',
          proposedDecision: decision as never,
          decision: decision as never,
          details: {},
        },
      });
    }
    if (status !== 'computed') {
      await o.deliberation.update({
        where: { id: d.id },
        data: {
          status: status as never,
          validatedAt: new Date(),
          publishedAt: status === 'published' ? new Date() : null,
        },
      });
    }
  };
  await deliberation(k1, 'year', 'validated', [
    [s1, 'admitted', 14.5],
    [s2, 'retake', 9],
  ]);
  await deliberation(k1, 'year', 'published', [[s2, 'adjourned', 8]], { session: 'retake' });
  await deliberation(
    k2,
    'period',
    'validated',
    [
      [s3, 'admitted', 12],
      [s4, 'conditional', 10.5],
    ],
    { periodIndex: 1 },
  );
  await deliberation(k2, 'period', 'computed', [[s3, 'repeat', 3]], { periodIndex: 2 });
  await deliberation(k3, 'year', 'validated', [[s5, 'admitted', 15]]);

  // Moyennes de matière.
  const rule = await o.gradingRule.create({
    data: {
      institutionId: inst,
      academicYearId: y1.id,
      scope: 'institution',
      name: 'Règle test',
      version: 1,
      config: {},
    },
  });
  const s1Subject = await o.subject.create({
    data: { institutionId: inst, code: 'ANA', name: 'Anatomie' },
  });
  const s2Subject = await o.subject.create({
    data: { institutionId: inst, code: 'PHY', name: 'Physiologie' },
  });
  const average = (
    s: { id: string },
    k: { id: string },
    subjectId: string,
    value: number | null,
    status: string,
  ) =>
    o.subjectAverage.create({
      data: {
        institutionId: inst,
        studentId: s.id,
        classId: k.id,
        subjectId,
        academicYearId: y1.id,
        components: {},
        average: value,
        status,
        gradingRuleId: rule.id,
        ruleVersion: 1,
      },
    });
  await average(s1, k1, s1Subject.id, 14, 'validated');
  await average(s2, k1, s1Subject.id, 8, 'failed');
  await average(s3, k2, s1Subject.id, 12, 'validated');
  await average(s5, k3, s2Subject.id, null, 'incomplete');

  // Présences : 2 séances, 4 lignes d'appel (présent, retard, absent, excusé).
  const teacher = await o.teacher.create({
    data: { institutionId: inst, firstName: 'Prof', lastName: 'Test' },
  });
  const session = async (
    k: { id: string },
    at: string,
    statuses: Array<[{ id: string }, string]>,
  ) => {
    const assignment = await o.teachingAssignment.create({
      data: {
        institutionId: inst,
        teacherId: teacher.id,
        subjectId: s1Subject.id,
        classId: k.id,
        academicYearId: y1.id,
        courseType: 'lecture',
        plannedHours: 20,
      },
    });
    const schedule = await o.schedule.create({
      data: {
        institutionId: inst,
        classId: k.id,
        academicYearId: y1.id,
        name: `EDT ${k.id.slice(0, 4)}`,
        startDate: date('2025-10-01'),
        endDate: date('2026-07-31'),
      },
    });
    const starts = new Date(at);
    const ends = new Date(starts.getTime() + 2 * 3600_000);
    const planned = await o.scheduleSession.create({
      data: {
        institutionId: inst,
        scheduleId: schedule.id,
        assignmentId: assignment.id,
        teacherId: teacher.id,
        classId: k.id,
        startsAt: starts,
        endsAt: ends,
      },
    });
    const attendance = await o.attendanceSession.create({
      data: {
        institutionId: inst,
        scheduleSessionId: planned.id,
        academicYearId: y1.id,
        classId: k.id,
        subjectId: s1Subject.id,
        teacherId: teacher.id,
        startsAt: starts,
        endsAt: ends,
        locksAt: ends,
        qrSecret: 'x',
      },
    });
    for (const [s, status] of statuses) {
      await o.attendanceRecord.create({
        data: {
          institutionId: inst,
          attendanceSessionId: attendance.id,
          studentId: s.id,
          status: status as never,
        },
      });
    }
  };
  await session(k1, '2025-11-03T08:00:00Z', [
    [s1, 'present'],
    [s2, 'late'],
  ]);
  await session(k2, '2025-12-01T08:00:00Z', [
    [s3, 'absent'],
    [s4, 'excused'],
  ]);

  // Finances.
  const cash = await o.paymentMethod.create({
    data: { institutionId: inst, kind: 'cash', label: 'Espèces' },
  });
  const wave = await o.paymentMethod.create({
    data: { institutionId: inst, kind: 'wave', label: 'Wave' },
  });
  const tuition = await o.feeType.create({
    data: { institutionId: inst, code: 'SCO', name: 'Scolarité', category: 'tuition' },
  });
  const registration = await o.feeType.create({
    data: { institutionId: inst, code: 'INS', name: 'Inscription', category: 'registration' },
  });
  let invoiceNo = 0;
  const invoice = async (
    s: { id: string },
    yearId: string,
    enrollmentId: string | null,
    v: { total: number; paid?: number; credited?: number; status: string },
    lines: Array<[{ id: string }, number]>,
    installments: Array<[number, string]>,
  ) => {
    invoiceNo += 1;
    const inv = await o.invoice.create({
      data: {
        institutionId: inst,
        status: 'draft',
        source: 'enrollment',
        studentId: s.id,
        academicYearId: yearId,
        enrollmentId,
        issueDate: date('2025-10-01'),
        total: BigInt(v.total),
      },
    });
    for (const [ft, amount] of lines) {
      await o.invoiceLine.create({
        data: {
          institutionId: inst,
          invoiceId: inv.id,
          kind: 'fee',
          feeTypeId: ft.id,
          label: 'Frais',
          unitAmount: BigInt(amount),
          amount: BigInt(amount),
        },
      });
    }
    let rank = 0;
    for (const [amount, due] of installments) {
      rank += 1;
      await o.invoiceInstallment.create({
        data: {
          institutionId: inst,
          invoiceId: inv.id,
          rank,
          label: `Échéance ${rank}`,
          dueDate: date(due),
          amount: BigInt(amount),
        },
      });
    }
    if (v.status !== 'draft') {
      await o.invoice.update({
        where: { id: inv.id },
        data: {
          status: v.status as never,
          number: `F18-${r}-${invoiceNo}`,
          issuedAt: new Date('2025-10-01T09:00:00Z'),
          paidAmount: BigInt(v.paid ?? 0),
          creditedAmount: BigInt(v.credited ?? 0),
          cancelReason: v.status === 'cancelled' ? 'Avoir total' : null,
          cancelledAt: v.status === 'cancelled' ? new Date() : null,
        },
      });
    }
    return inv;
  };
  const inv1 = await invoice(
    s1,
    y1.id,
    e1.id,
    { total: 500_000, paid: 200_000, status: 'partially_paid' },
    [
      [tuition, 450_000],
      [registration, 50_000],
    ],
    [
      [250_000, '2025-11-01'],
      [250_000, '2099-06-01'],
    ],
  );
  const inv2 = await invoice(
    s5,
    y1.id,
    e5.id,
    { total: 300_000, paid: 300_000, status: 'paid' },
    [[tuition, 300_000]],
    [[300_000, '2025-10-15']],
  );
  await invoice(
    s2,
    y1.id,
    e2.id,
    { total: 100_000, credited: 100_000, status: 'cancelled' },
    [[registration, 100_000]],
    [[100_000, '2025-10-15']],
  );
  await invoice(s3, y1.id, null, { total: 999_999, status: 'draft' }, [], []);
  await invoice(
    s3,
    y0.id,
    null,
    { total: 400_000, status: 'issued' },
    [],
    [[400_000, '2024-11-01']],
  );

  let paymentNo = 0;
  const pay = async (
    s: { id: string },
    method: { id: string },
    amount: number,
    on: string,
    status: 'valid' | 'cancelled',
    invoiceId?: string,
  ) => {
    paymentNo += 1;
    const p = await o.payment.create({
      data: {
        institutionId: inst,
        reference: `P18-${r}-${paymentNo}`,
        studentId: s.id,
        methodId: method.id,
        amount: BigInt(amount),
        allocatedAmount: BigInt(invoiceId ? amount : 0),
        paidOn: date(on),
        status,
        cancelledAt: status === 'cancelled' ? new Date() : null,
        cancelReason: status === 'cancelled' ? 'Erreur de saisie' : null,
      },
    });
    if (invoiceId) {
      await o.paymentAllocation.create({
        data: { institutionId: inst, paymentId: p.id, invoiceId, amount: BigInt(amount) },
      });
    }
    return p;
  };
  await pay(s1, cash, 200_000, '2025-11-15', 'valid', inv1.id);
  await pay(s5, wave, 300_000, '2026-01-10', 'valid', inv2.id);
  await pay(s2, cash, 50_000, '2025-12-01', 'cancelled');
  const p4 = await pay(s3, cash, 70_000, '2026-03-05', 'valid');
  await o.refund.create({
    data: {
      institutionId: inst,
      studentId: s3.id,
      paymentId: p4.id,
      amount: 20_000n,
      reason: 'Trop-perçu',
      status: 'paid',
      decidedAt: new Date('2026-03-09T10:00:00Z'),
      paidAt: new Date('2026-03-10T10:00:00Z'),
    },
  });
}

beforeAll(async () => {
  app = await createTestApp(env, mail);
  A = await fx.institution('R18A');
  B = await fx.institution('R18B');
  const role = (inst: Inst, code: string) => ({
    memberOf: [{ institutionId: inst.id, roleId: inst.roles[code]! }],
  });
  const users = {
    dgA: await fx.user('r18dga', { ...role(A, 'institution_admin'), mfa: true }),
    dgB: await fx.user('r18dgb', { ...role(B, 'institution_admin'), mfa: true }),
    accountantA: await fx.user('r18compta', { ...role(A, 'accountant'), mfa: true }),
    registrarA: await fx.user('r18scol', role(A, 'registrar')),
    teacherA: await fx.user('r18prof', role(A, 'teacher')),
  };
  await seed(A.id);
  dgA = await signIn(app, fx, users.dgA);
  dgB = await signIn(app, fx, users.dgB);
  accountantA = await signIn(app, fx, users.accountantA);
  registrarA = await signIn(app, fx, users.registrarA);
  teacherA = await signIn(app, fx, users.teacherA);
}, 120_000);

afterAll(async () => {
  await app?.close();
  await fx.close();
});

const byCode = (body: { indicators: Value[] }) =>
  Object.fromEntries(body.indicators.map((v) => [v.code, v])) as Record<string, Value>;
const rows = (v: Value) =>
  (v.result.rows ?? []).map((r) => [r.label ?? r.className ?? r.name ?? r.program, r.value]);

describe('rapport administratif', () => {
  it('calcule les effectifs, candidatures et répartitions de l’année', async () => {
    const res = await dgA.get('/api/v1/reporting/reports/admin');
    expect(res.status).toBe(200);
    expect(res.body.scope.academicYear.id).toBe(ids.y1);
    const v = byCode(res.body);
    expect(v['students.enrolled']!.result.value).toBe(5);
    expect(v['students.enrolled']!.result.hint).toBe('3 femme(s), 2 homme(s)');
    expect(v['students.enrolled']!.previous).toMatchObject({ value: 3 });
    expect(v['students.new']!.result.value).toBe(3);
    expect(v['students.active']!.result.value).toBe(3);
    expect(v['students.graduated']!.result.value).toBe(1);
    expect(rows(v['students.by_program']!)).toEqual([
      ['Soins infirmiers', 4],
      ['Sage-femme', 1],
    ]);
    expect(rows(v['students.by_level']!)).toEqual([
      ['L1', 2],
      ['M1', 1],
      ['L2', 2],
    ]);
    expect(rows(v['students.by_sex']!)).toEqual([
      ['Femmes', 3],
      ['Hommes', 2],
    ]);
    expect(v['students.enrollment_trend']!.result.points).toEqual([
      { period: '2025-09', label: expect.any(String), value: 3 },
      { period: '2025-10', label: expect.any(String), value: 2 },
    ]);
    expect(v['admissions.applications']!.result.value).toBe(4);
    expect(v['admissions.pending']!.result.value).toBe(1);
    expect(v['admissions.admission_rate']!.result.value).toBe(66.7);
    expect(rows(v['admissions.by_program']!)).toEqual([
      ['Soins infirmiers', 3],
      ['Sage-femme', 1],
    ]);
    // Les cartes propres au tableau de bord ne sont pas dans les rapports.
    expect(v['activity.students']).toBeUndefined();
  });

  it('applique les filtres de formation et de campus, et signale ceux qui ne s’appliquent pas', async () => {
    const p2 = byCode((await dgA.get(`/api/v1/reporting/reports/admin?programId=${ids.p2}`)).body);
    expect(p2['students.enrolled']!.result.value).toBe(1);
    expect(p2['admissions.applications']!.result.value).toBe(1);
    const c2 = byCode((await dgA.get(`/api/v1/reporting/reports/admin?campusId=${ids.c2}`)).body);
    expect(c2['students.enrolled']!.result.value).toBe(1);
    expect(c2['admissions.applications']!.ignoredFilters).toEqual(['campusId']);
    const period = byCode(
      (await dgA.get('/api/v1/reporting/reports/admin?from=2025-10-01&to=2025-10-31')).body,
    );
    expect(period['students.new']!.result.value).toBe(2);
    expect(period['students.enrolled']!.ignoredFilters).toEqual(['period']);
  });

  it('refuse un niveau d’une autre formation et une période inversée', async () => {
    const res = await dgA.get(
      `/api/v1/reporting/reports/admin?programId=${ids.p2}&levelId=${ids.l1}`,
    );
    expect(res.status).toBe(400);
    const bad = await dgA.get('/api/v1/reporting/reports/admin?from=2026-01-01&to=2025-01-01');
    expect(bad.status).toBe(400);
  });
});

describe('rapport pédagogique', () => {
  it('calcule réussite, échec, semestres, moyennes et présence', async () => {
    const res = await dgA.get('/api/v1/reporting/reports/academic');
    expect(res.status).toBe(200);
    const v = byCode(res.body);
    expect(v['results.success_rate']!.result.value).toBe(80);
    expect(v['results.failure_rate']!.result.value).toBe(20);
    expect(v['results.period_validation_rate']!.result.value).toBe(100);
    expect(rows(v['results.by_decision']!)).toEqual([
      ['Admis(e)', 3],
      ['Validation conditionnelle', 1],
      ['Ajourné(e)', 1],
    ]);
    // Classes triées par formation, puis niveau, puis nom.
    expect(v['results.class_averages']!.result.rows).toEqual([
      expect.objectContaining({ className: 'SF-M1', average: 15, successRate: 100 }),
      expect.objectContaining({
        className: 'INF-L1',
        reference: 'Année',
        students: 2,
        average: 11.25,
        min: 8,
        max: 14.5,
        successRate: 50,
      }),
      expect.objectContaining({
        className: 'INF-L2',
        reference: 'Période 1',
        average: 11.25,
        successRate: 100,
      }),
    ]);
    expect(v['grades.subject_averages']!.result.rows).toEqual([
      expect.objectContaining({
        code: 'ANA',
        students: 3,
        average: 11.33,
        min: 8,
        max: 14,
        validatedRate: 66.7,
      }),
    ]);
    expect(v['attendance.presence_rate']!.result.value).toBe(50);
    expect(v['attendance.presence_rate']!.result.hint).toBe('2 absence(s), dont 1 justifiée(s)');
    expect(v['attendance.monthly']!.result.points!.map((p) => [p.period, p.value])).toEqual([
      ['2025-11', 100],
      ['2025-12', 0],
    ]);
    expect(v['students.dropout_rate']!.result.value).toBe(20);
  });

  it('filtre les résultats par formation', async () => {
    const v = byCode(
      (await dgA.get(`/api/v1/reporting/reports/academic?programId=${ids.p2}`)).body,
    );
    expect(v['results.success_rate']!.result.value).toBe(100);
    expect(v['attendance.presence_rate']!.result.value).toBeNull();
  });
});

describe('rapport financier', () => {
  it('calcule chiffre d’affaires, encaissé, restant dû, retards et recouvrement', async () => {
    const res = await dgA.get('/api/v1/reporting/reports/finance');
    expect(res.status).toBe(200);
    const v = byCode(res.body);
    expect(v['finance.revenue']!.result.value).toBe(800_000);
    expect(v['finance.revenue']!.previous).toMatchObject({ value: 400_000 });
    expect(v['finance.collected']!.result.value).toBe(550_000);
    expect(v['finance.outstanding']!.result.value).toBe(300_000);
    expect(v['finance.overdue']!.result.value).toBe(50_000);
    expect(v['finance.recovery_rate']!.result.value).toBe(62.5);
    const monthly = Object.fromEntries(
      v['finance.monthly']!.result.points!.map((p) => [p.period, p.value]),
    );
    expect(Object.keys(monthly)).toHaveLength(10);
    expect(monthly).toMatchObject({ '2025-11': 200_000, '2026-01': 300_000, '2026-03': 70_000 });
    expect(rows(v['finance.by_method']!)).toEqual([
      ['Wave', 300_000],
      ['Espèces', 270_000],
    ]);
    expect(rows(v['finance.by_fee_type']!)).toEqual([
      ['Scolarité', 750_000],
      ['Inscription', 50_000],
    ]);
    expect(v['finance.by_program']!.result.rows).toEqual([
      {
        program: 'Soins infirmiers',
        invoiced: 500_000,
        paid: 200_000,
        outstanding: 300_000,
        recovery: 40,
      },
      { program: 'Sage-femme', invoiced: 300_000, paid: 300_000, outstanding: 0, recovery: 100 },
    ]);
  });

  it('avec un filtre de formation, l’encaissé est la somme affectée aux factures de la sélection', async () => {
    const v = byCode((await dgA.get(`/api/v1/reporting/reports/finance?programId=${ids.p2}`)).body);
    expect(v['finance.revenue']!.result.value).toBe(300_000);
    expect(v['finance.collected']!.result.value).toBe(300_000);
    expect(v['finance.outstanding']!.result.value).toBe(0);
  });
});

describe('comparatif annuel et exports', () => {
  it('compare les indicateurs chiffrés de deux années, de la plus ancienne à la plus récente', async () => {
    const res = await dgA.get(`/api/v1/reporting/compare?category=admin&years=${ids.y1},${ids.y0}`);
    expect(res.status).toBe(200);
    expect(res.body.years.map((y: { id: string }) => y.id)).toEqual([ids.y0, ids.y1]);
    const enrolled = res.body.rows.find((r: { code: string }) => r.code === 'students.enrolled');
    expect(enrolled.values).toEqual([3, 5]);
    const fin = await dgA.get(
      `/api/v1/reporting/compare?category=finance&years=${ids.y0},${ids.y1}`,
    );
    expect(
      fin.body.rows.find((r: { code: string }) => r.code === 'finance.revenue').values,
    ).toEqual([400_000, 800_000]);
    expect((await dgA.get(`/api/v1/reporting/compare?category=admin&years=${ids.y0}`)).status).toBe(
      400,
    );
  });

  it('exporte un rapport en Excel et en PDF', async () => {
    const xlsx = await dgA
      .get('/api/v1/reporting/reports/finance/export/xlsx')
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    const pdf = await dgA.get('/api/v1/reporting/reports/admin/export/pdf').buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    const cmp = await dgA.get(
      `/api/v1/reporting/compare/export/xlsx?category=admin&years=${ids.y0},${ids.y1}`,
    );
    expect(cmp.status).toBe(200);
  }, 60_000);
});

describe('permissions', () => {
  it('ne sert que les rapports et indicateurs autorisés', async () => {
    expect((await accountantA.get('/api/v1/reporting/reports/admin')).status).toBe(403);
    expect((await accountantA.get('/api/v1/reporting/reports/finance')).status).toBe(200);
    expect((await registrarA.get('/api/v1/reporting/reports/finance')).status).toBe(403);
    expect((await registrarA.get('/api/v1/reporting/reports/academic')).status).toBe(403);
    expect((await registrarA.get('/api/v1/reporting/reports/admin')).status).toBe(200);
    expect((await teacherA.get('/api/v1/reporting/reports/admin')).status).toBe(403);
    expect((await teacherA.get('/api/v1/reporting/reports/admin/export/xlsx')).status).toBe(403);
    const catalogue = await accountantA.get('/api/v1/reporting/indicators');
    const categories = new Set(catalogue.body.map((i: { category: string }) => i.category));
    expect([...categories]).toEqual(['finance']);
  });

  it('retire les indicateurs d’un module désactivé, sans perdre de données', async () => {
    const off = await dgA.patch('/api/v1/institution/modules/finance').send({ enabled: false });
    expect(off.status).toBe(200);
    try {
      const catalogue = await dgA.get('/api/v1/reporting/indicators');
      expect(catalogue.body.some((i: { module: string }) => i.module === 'finance')).toBe(false);
      expect((await dgA.get('/api/v1/reporting/reports/finance')).status).toBe(403);
    } finally {
      await dgA.patch('/api/v1/institution/modules/finance').send({ enabled: true });
    }
    const v = byCode((await dgA.get('/api/v1/reporting/reports/finance')).body);
    expect(v['finance.revenue']!.result.value).toBe(800_000);
  });
});

describe('tableau de bord personnalisable', () => {
  it('affiche par défaut les cartes du PRD autorisées, dans l’ordre', async () => {
    const res = await dgA.get('/api/v1/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.customized).toBe(false);
    const codes = res.body.widgets.map((w: { code: string }) => w.code);
    expect(codes.slice(0, 8)).toEqual([
      'students.enrolled',
      'results.trained',
      'students.new',
      'admissions.pending',
      'results.success_rate',
      'finance.collected_month',
      'finance.outstanding',
      'finance.recovery_rate',
    ]);
    expect(codes).toEqual(
      expect.arrayContaining([
        'students.enrollment_trend',
        'students.by_program',
        'finance.monthly',
        'results.by_decision',
        'students.by_level',
        'activity.students',
        'activity.payments',
        'activity.admissions',
        'activity.audit',
      ]),
    );
    const enrolled = res.body.widgets.find((w: { code: string }) => w.code === 'students.enrolled');
    expect(enrolled.result.value).toBe(5);
    expect(enrolled.size).toBe('kpi');
    expect(res.body.canOpenReports).toBe(true);
  });

  it('ne propose au comptable que ses cartes, et refuse une carte non autorisée', async () => {
    const res = await accountantA.get('/api/v1/dashboard');
    const categories = new Set(res.body.available.map((a: { category: string }) => a.category));
    expect([...categories]).toEqual(['finance']);
    const bad = await accountantA
      .put('/api/v1/dashboard/layout')
      .send({ widgets: ['finance.outstanding', 'students.enrolled'] });
    expect(bad.status).toBe(400);
    const teacher = await teacherA.get('/api/v1/dashboard');
    expect(teacher.status).toBe(200);
    expect(teacher.body.widgets).toEqual([]);
    expect(teacher.body.canOpenReports).toBe(false);
  });

  it('enregistre le choix et l’ordre des cartes, puis revient au défaut', async () => {
    const saved = await dgA
      .put('/api/v1/dashboard/layout')
      .send({ widgets: ['finance.recovery_rate', 'students.by_sex', 'students.enrolled'] });
    expect(saved.status).toBe(200);
    expect(saved.body.customized).toBe(true);
    expect(saved.body.widgets.map((w: { code: string }) => w.code)).toEqual([
      'finance.recovery_rate',
      'students.by_sex',
      'students.enrolled',
    ]);
    const again = await dgA.get('/api/v1/dashboard');
    expect(again.body.widgets).toHaveLength(3);
    const dup = await dgA
      .put('/api/v1/dashboard/layout')
      .send({ widgets: ['students.enrolled', 'students.enrolled'] });
    expect(dup.status).toBe(400);
    const reset = await dgA.delete('/api/v1/dashboard/layout');
    expect(reset.status).toBe(200);
    expect(reset.body.customized).toBe(false);
  });
});

describe('isolation entre établissements', () => {
  it('B ne voit aucune donnée de A et ne peut pas filtrer sur ses identifiants', async () => {
    const res = await dgB.get('/api/v1/reporting/reports/admin');
    expect(res.status).toBe(200);
    expect(res.body.scope.academicYear).toBeNull();
    expect(byCode(res.body)['students.enrolled']!.result.value).toBeNull();
    const fin = byCode((await dgB.get('/api/v1/reporting/reports/finance')).body);
    expect(fin['finance.collected']!.result.value).toBe(0);
    expect((await dgB.get(`/api/v1/reporting/reports/admin?programId=${ids.p1}`)).status).toBe(404);
    expect((await dgB.get(`/api/v1/reporting/reports/admin?academicYearId=${ids.y1}`)).status).toBe(
      404,
    );
    expect(
      (await dgB.get(`/api/v1/reporting/compare?category=admin&years=${ids.y0},${ids.y1}`)).status,
    ).toBe(404);
    const dashboard = await dgB.get('/api/v1/dashboard');
    const activity = dashboard.body.widgets.find(
      (w: { code: string }) => w.code === 'activity.students',
    );
    expect(activity.result.items).toEqual([]);
  });
});
