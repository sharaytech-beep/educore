/**
 * Performance du module 18 (prompt 18, « Tests ») : un établissement de 10 000 étudiants et plus de 100 000
 * opérations (paiements, affectations, lignes d'appel, moyennes, résultats) ; le tableau de bord complet doit se
 * calculer en moins de 2 s, sans cache. Long à préparer : lancé seulement avec PERF=1.
 *   PERF=1 npx vitest run src/modules/reporting/__tests__/reporting.perf.spec.ts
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

const STUDENTS = 10_000;
const CLASSES = 20;
const SESSIONS_PER_CLASS = 8;

const env = testEnv();
const mail = new FakeMail();
const fx = new Fixtures(env);
let app: INestApplication;
let dg: Awaited<ReturnType<typeof signIn>>;
let operations = 0;

const date = (iso: string) => new Date(`${iso}T00:00:00Z`);

async function seed(inst: string) {
  const o = fx.owner;
  const run = fx.run;
  const sql = (q: string) => o.$executeRawUnsafe(q.replaceAll(':inst', `'${inst}'::uuid`));

  const year = await o.academicYear.create({
    data: {
      institutionId: inst,
      name: `Perf ${run}`,
      startDate: date('2025-10-01'),
      endDate: date('2026-07-31'),
      isCurrent: true,
    },
  });
  const campus = await o.campus.create({
    data: { institutionId: inst, code: 'PRF', name: `Perf ${run}`, isMain: true },
  });
  const degree = await o.degree.create({
    data: { institutionId: inst, code: 'LIC', name: 'Licence', system: 'lmd' },
  });
  const teacher = await o.teacher.create({
    data: { institutionId: inst, firstName: 'Prof', lastName: 'Perf' },
  });
  const subject = await o.subject.create({
    data: { institutionId: inst, code: 'PRF', name: 'Matière perf' },
  });
  const rule = await o.gradingRule.create({
    data: { institutionId: inst, scope: 'institution', name: 'Règle', version: 1, config: {} },
  });
  const method = await o.paymentMethod.create({
    data: { institutionId: inst, kind: 'cash', label: 'Espèces' },
  });
  const feeType = await o.feeType.create({
    data: { institutionId: inst, code: 'SCO', name: 'Scolarité', category: 'tuition' },
  });
  const classIds: string[] = [];
  for (let p = 0; p < 5; p++) {
    const program = await o.program.create({
      data: {
        institutionId: inst,
        degreeId: degree.id,
        code: `P${p}`,
        name: `Formation ${p}`,
        type: 'professional',
      },
    });
    for (let l = 1; l <= 4; l++) {
      const level = await o.level.create({
        data: { institutionId: inst, programId: program.id, code: `L${l}`, name: `L${l}`, rank: l },
      });
      const klass = await o.academicClass.create({
        data: {
          institutionId: inst,
          academicYearId: year.id,
          programId: program.id,
          levelId: level.id,
          campusId: campus.id,
          code: `C${p}${l}`,
          name: `Classe ${p}-${l}`,
        },
      });
      classIds.push(klass.id);
      const assignment = await o.teachingAssignment.create({
        data: {
          institutionId: inst,
          teacherId: teacher.id,
          subjectId: subject.id,
          classId: klass.id,
          academicYearId: year.id,
          courseType: 'lecture',
          plannedHours: 40,
        },
      });
      const schedule = await o.schedule.create({
        data: {
          institutionId: inst,
          classId: klass.id,
          academicYearId: year.id,
          name: `EDT ${p}-${l}`,
          startDate: date('2025-10-01'),
          endDate: date('2026-07-31'),
        },
      });
      for (let k = 0; k < SESSIONS_PER_CLASS; k++) {
        // Un créneau distinct par classe et par séance : aucun conflit d'enseignant ni de classe.
        const starts = new Date(Date.UTC(2025, 9, 6 + k * 7, 0, 0) + classIds.length * 3600_000);
        const ends = new Date(starts.getTime() + 50 * 60_000);
        const planned = await o.scheduleSession.create({
          data: {
            institutionId: inst,
            scheduleId: schedule.id,
            assignmentId: assignment.id,
            teacherId: teacher.id,
            classId: klass.id,
            startsAt: starts,
            endsAt: ends,
          },
        });
        await o.attendanceSession.create({
          data: {
            institutionId: inst,
            scheduleSessionId: planned.id,
            academicYearId: year.id,
            classId: klass.id,
            subjectId: subject.id,
            teacherId: teacher.id,
            startsAt: starts,
            endsAt: ends,
            locksAt: ends,
            qrSecret: 'x',
          },
        });
      }
    }
  }
  const classes = `ARRAY[${classIds.map((c) => `'${c}'::uuid`).join(',')}]`;

  // Étudiants et inscriptions (une classe sur vingt, à tour de rôle).
  await sql(`
    INSERT INTO students (institution_id, matricule, first_name, last_name, sex, status, updated_at)
    SELECT :inst, 'PRF-${run}-' || n, 'Prénom' || n, 'Nom' || n,
           CASE WHEN n % 2 = 0 THEN 'F' ELSE 'M' END,
           (CASE WHEN n % 50 = 0 THEN 'dropped_out' ELSE 'active' END)::"StudentStatus", now()
      FROM generate_series(1, ${STUDENTS}) n`);
  await sql(`
    INSERT INTO student_enrollments (institution_id, student_id, academic_year_id, program_id, level_id,
                                     class_id, campus_id, type, status, enrolled_on, updated_at)
    SELECT :inst, s.id, '${year.id}'::uuid, c.program_id, c.level_id, c.id, c.campus_id,
           (CASE WHEN s.n % 3 = 0 THEN 'first' ELSE 're_enrollment' END)::"EnrollmentType", 'active',
           DATE '2025-09-01' + (s.n % 60)::int, now()
      FROM (SELECT id, row_number() OVER (ORDER BY matricule) AS n FROM students WHERE institution_id = :inst) s
      JOIN classes c ON c.id = (${classes})[1 + (s.n % ${CLASSES})]`);

  // Factures (brouillon, échéances et lignes, puis émission) et paiements affectés.
  await sql(`
    INSERT INTO invoices (institution_id, status, source, student_id, academic_year_id, enrollment_id,
                          issue_date, total, updated_at)
    SELECT :inst, 'draft', 'enrollment', e.student_id, e.academic_year_id, e.id, DATE '2025-10-01', 600000, now()
      FROM student_enrollments e WHERE e.institution_id = :inst`);
  await sql(`
    INSERT INTO invoice_lines (institution_id, invoice_id, kind, fee_type_id, label, unit_amount, amount)
    SELECT :inst, i.id, 'fee', '${feeType.id}'::uuid, 'Scolarité', 600000, 600000
      FROM invoices i WHERE i.institution_id = :inst`);
  await sql(`
    INSERT INTO invoice_installments (institution_id, invoice_id, rank, label, due_date, amount)
    SELECT :inst, i.id, k, 'Échéance ' || k, DATE '2025-10-15' + (k - 1) * 90, 200000
      FROM invoices i CROSS JOIN generate_series(1, 3) k WHERE i.institution_id = :inst`);
  await sql(`
    INSERT INTO payments (institution_id, reference, student_id, method_id, amount, allocated_amount, paid_on,
                          status, updated_at)
    SELECT :inst, 'PRF${run}:' || i.id || ':' || k, i.student_id, '${method.id}'::uuid, 100000, 100000,
           DATE '2025-10-10' + k * 45 + abs(hashtext(i.id::text)) % 30, 'valid', now()
      FROM invoices i CROSS JOIN generate_series(1, 3) k WHERE i.institution_id = :inst`);
  await sql(`
    INSERT INTO payment_allocations (institution_id, payment_id, invoice_id, amount)
    SELECT :inst, p.id, i.id, p.amount
      FROM payments p
      JOIN invoices i ON i.id = split_part(p.reference, ':', 2)::uuid
     WHERE p.institution_id = :inst`);
  await sql(`
    UPDATE invoices i SET status = 'partially_paid', number = 'PRF-${run}-' || i.id,
           issued_at = now(), paid_amount = 300000, updated_at = now()
     WHERE i.institution_id = :inst`);

  // Lignes d'appel : chaque séance pour tous les inscrits de sa classe.
  await sql(`
    INSERT INTO attendance_records (institution_id, attendance_session_id, student_id, status, updated_at)
    SELECT :inst, a.id, e.student_id,
           (CASE WHEN abs(hashtext(a.id::text || e.student_id::text)) % 10 = 0 THEN 'absent' ELSE 'present' END)
             ::"AttendanceStatus", now()
      FROM attendance_sessions a
      JOIN student_enrollments e ON e.class_id = a.class_id
     WHERE a.institution_id = :inst`);

  // Moyennes de matière et résultats de délibérations annuelles validées.
  await sql(`
    INSERT INTO subject_averages (institution_id, student_id, class_id, subject_id, academic_year_id, components,
                                  average, status, grading_rule_id, rule_version)
    SELECT :inst, e.student_id, e.class_id, '${subject.id}'::uuid, e.academic_year_id, '{}'::jsonb,
           (abs(hashtext(e.id::text)) % 2000) / 100.0,
           CASE WHEN abs(hashtext(e.id::text)) % 2000 >= 1000 THEN 'validated' ELSE 'failed' END,
           '${rule.id}'::uuid, 1
      FROM student_enrollments e WHERE e.institution_id = :inst`);
  for (const classId of classIds) {
    const d = await o.deliberation.create({
      data: {
        institutionId: inst,
        academicYearId: year.id,
        classId,
        kind: 'year',
        title: 'Délibération annuelle',
        status: 'computed',
      },
    });
    await sql(`
      INSERT INTO deliberation_results (institution_id, deliberation_id, student_id, average, engine_status,
                                        proposed_decision, decision, details, updated_at)
      SELECT :inst, '${d.id}'::uuid, e.student_id, (abs(hashtext(e.id::text)) % 2000) / 100.0, 'complete',
             x.d::"DeliberationDecision", x.d::"DeliberationDecision", '{}'::jsonb, now()
        FROM student_enrollments e
        CROSS JOIN LATERAL (SELECT CASE WHEN abs(hashtext(e.id::text)) % 2000 >= 1000 THEN 'admitted'
                                        ELSE 'adjourned' END AS d) x
       WHERE e.class_id = '${classId}'::uuid`);
    await o.deliberation.update({
      where: { id: d.id },
      data: { status: 'validated', validatedAt: new Date() },
    });
  }

  const count = async (table: string) =>
    Number(
      (
        await o.$queryRawUnsafe<{ n: bigint }[]>(
          `SELECT count(*) AS n FROM ${table} WHERE institution_id = '${inst}'::uuid`,
        )
      )[0]!.n,
    );
  for (const table of [
    'payments',
    'payment_allocations',
    'attendance_records',
    'subject_averages',
    'deliberation_results',
    'invoice_installments',
  ]) {
    operations += await count(table);
  }
  await o.$executeRawUnsafe('ANALYZE');
}

describe.runIf(process.env.PERF === '1')('performance du tableau de bord', () => {
  beforeAll(async () => {
    app = await createTestApp(env, mail);
    const inst = await fx.institution('PERF');
    const user = await fx.user('perfdg', {
      memberOf: [{ institutionId: inst.id, roleId: inst.roles.institution_admin! }],
      mfa: true,
    });
    await seed(inst.id);
    dg = await signIn(app, fx, user);
  }, 600_000);

  afterAll(async () => {
    await app?.close();
    await fx.close();
  });

  it('calcule le tableau de bord complet en moins de 2 s, sans cache', async () => {
    expect(operations).toBeGreaterThanOrEqual(100_000);
    // Toutes les cartes autorisées, puis un calcul à froid forcé (refresh) mesuré.
    const all = (await dg.get('/api/v1/dashboard')).body.available.map(
      (a: { code: string }) => a.code,
    );
    await dg.put('/api/v1/dashboard/layout').send({ widgets: all });
    await dg.get('/api/v1/dashboard?refresh=1'); // préchauffage des connexions
    const started = Date.now();
    const res = await dg.get('/api/v1/dashboard?refresh=1');
    const elapsed = Date.now() - started;
    console.info(`Tableau de bord : ${all.length} cartes, ${operations} opérations, ${elapsed} ms`);
    expect(res.status).toBe(200);
    const enrolled = res.body.widgets.find((w: { code: string }) => w.code === 'students.enrolled');
    expect(enrolled.result.value).toBe(STUDENTS);
    expect(elapsed).toBeLessThan(2000);
    const report = Date.now();
    await dg.get('/api/v1/reporting/reports/finance?refresh=1');
    console.info(`Rapport financier : ${Date.now() - report} ms`);
  }, 120_000);
});
