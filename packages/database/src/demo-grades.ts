/* eslint-disable no-console -- script en ligne de commande : il affiche ce qu’il crée. */
/**
 * Notes de démonstration (D-86) : maquettes du semestre 1 des formations de santé, évaluations validées
 * (contrôle continu et examen) et notes de chaque étudiant inscrit, pour que les délibérations se calculent à partir
 * de vraies notes (relevés, procès-verbaux, listes d'admis). Les anciens résultats saisis sans notes sont retirés :
 * ils sont recalculés ensuite par le vrai workflow (script `demo-deliberations` de l'API).
 * Format d’IUP-Santé : évaluation formative par matière et examen par UE, comme sur leur relevé. Une démo
 * remplie avec l'ancien format (contrôle continu et examen par matière) est convertie : nouvelle version de la règle,
 * anciennes évaluations retirées. Ajouté une seule fois (repère : examen d'UE « es » de l'année en cours).
 */
import { GRADING_PRESETS } from '@educore/shared';
import { Prisma } from '@prisma/client';

type Db = Prisma.TransactionClient;

/** Générateur pseudo-aléatoire déterministe : la démo est la même à chaque création. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Line = { code: string; name: string; coef: number; credits: number; hours: number };
type Unit = { code: string; name: string; lines: Line[] };

const l = (code: string, name: string, coef: number, credits: number, hours = 45): Line => ({
  code,
  name,
  coef,
  credits,
  hours,
});

/** Matières communes aux formations de santé, par niveau. */
const COMMON: Record<number, Unit[]> = {
  1: [
    {
      code: 'UE11',
      name: 'Sciences fondamentales',
      lines: [
        l('SAN-ANAT', 'Anatomie et physiologie', 3, 5, 60),
        l('SAN-BCEL', 'Biologie cellulaire et moléculaire', 2, 5),
      ],
    },
    {
      code: 'UE12',
      name: 'Sciences biologiques',
      lines: [
        l('SAN-BIOC', 'Biochimie', 2, 4),
        l('SAN-MICR', 'Microbiologie et immunologie', 2, 4),
      ],
    },
  ],
  2: [
    {
      code: 'UE21',
      name: 'Sciences médicales',
      lines: [l('SAN-PATH', 'Pathologie générale', 3, 5, 60), l('SAN-PHAR', 'Pharmacologie', 2, 5)],
    },
    {
      code: 'UE22',
      name: 'Santé publique et éthique',
      lines: [
        l('SAN-EPID', 'Épidémiologie', 2, 4, 30),
        l('SAN-ETHI', 'Éthique et déontologie professionnelle', 1, 4, 30),
      ],
    },
  ],
  3: [
    {
      code: 'UE31',
      name: 'Clinique avancée',
      lines: [
        l('SAN-URGE', 'Soins d’urgence', 3, 5, 60),
        l('SAN-PEDI', 'Soins en pédiatrie', 2, 5),
      ],
    },
    {
      code: 'UE32',
      name: 'Méthodologie et gestion',
      lines: [
        l('SAN-RECH', 'Méthodologie de la recherche', 2, 4, 30),
        l('SAN-GEST', 'Gestion des services de santé', 1, 4, 30),
      ],
    },
  ],
};

/** UE de spécialité (12 crédits) propre à chaque formation et niveau. */
const SPECIALTY: Record<string, Record<number, [string, [string, string], [string, string]]>> = {
  SI: {
    1: [
      'Soins infirmiers 1',
      ['SI-FOND', 'Fondamentaux des soins infirmiers'],
      ['SI-HYG', 'Hygiène, sécurité et prévention des infections'],
    ],
    2: [
      'Soins infirmiers 2',
      ['SI-MED', 'Soins infirmiers en médecine'],
      ['SI-CHIR', 'Soins infirmiers en chirurgie'],
    ],
    3: [
      'Pratique professionnelle',
      ['SI-COMM', 'Soins infirmiers en santé communautaire'],
      ['SI-STAG', 'Stage clinique'],
    ],
  },
  SF: {
    1: [
      'Maïeutique 1',
      ['SF-OBS1', 'Obstétrique 1'],
      ['SF-MNN', 'Soins de la mère et du nouveau-né'],
    ],
    2: [
      'Maïeutique 2',
      ['SF-OBS2', 'Obstétrique 2'],
      ['SF-ACC', 'Accouchement et suites de couches'],
    ],
  },
  BM: {
    1: [
      'Biologie médicale 1',
      ['BM-HEMA', 'Hématologie'],
      ['BM-TECH', 'Techniques de laboratoire'],
    ],
    2: [
      'Biologie médicale 2',
      ['BM-BCLI', 'Biochimie clinique'],
      ['BM-IMMU', 'Immunologie clinique'],
    ],
  },
  SP: {
    1: [
      'Santé publique 1',
      ['SP-INTR', 'Introduction à la santé publique'],
      ['SP-DEMO', 'Démographie et santé'],
    ],
    2: [
      'Santé publique 2',
      ['SP-PROM', 'Promotion de la santé'],
      ['SP-ECO', 'Économie de la santé'],
    ],
  },
};

/** Règlement proposé à IUP-Santé : EF par matière (40 %), ES par UE (60 %), compensation à partir de 7. */
const IUP_UNIT_EXAM = {
  ...GRADING_PRESETS.lmd_unit_exam.config,
  missingAssessment: 'incomplete',
  unit: { average: 'credits', passMark: 10, compensation: true },
  period: { average: 'credits', passMark: 10, compensation: true, compensationFloor: 7 },
  year: { passMark: 10, compensation: true, conditionalCreditsPercent: 75 },
};

const roundQuarter = (v: number) => Math.round(Math.min(20, Math.max(0, v)) * 4) / 4;

export async function seedDemoGrades(db: Db, institutionId: string): Promise<boolean> {
  const year = await db.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const scale = await db.gradeScale.findFirst({
    where: { institutionId, name: 'Sur 20' },
  });
  const si = await db.program.findFirst({ where: { institutionId, code: 'SI', deletedAt: null } });
  if (!year || !scale || !si) return false;
  const hasCurricula = !!(await db.curriculum.findFirst({
    where: { programId: si.id, academicYearId: year.id },
  }));
  const hasUnitExams = !!(await db.assessment.findFirst({
    where: { institutionId, academicYearId: year.id, component: 'es', deletedAt: null },
  }));
  if (hasCurricula && hasUnitExams) return false;
  const period = await db.academicPeriod.findFirst({
    where: { academicYearId: year.id, deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { startDate: 'asc' }],
  });

  // ─── Maquettes du semestre 1 (formations de santé) ───
  const subjects = new Map<string, string>();
  const subjectId = async (line: Line) => {
    const known = subjects.get(line.code);
    if (known) return known;
    const row = await db.subject.create({
      data: {
        institutionId,
        code: line.code,
        name: line.name,
        courseTypes: ['lecture', 'tutorial'],
        defaultHours: line.hours,
        defaultCoefficient: line.coef,
        defaultCredits: line.credits,
      },
    });
    subjects.set(line.code, row.id);
    return row.id;
  };
  for (const [code, byLevel] of hasCurricula ? [] : Object.entries(SPECIALTY)) {
    const program = await db.program.findFirst({ where: { institutionId, code, deletedAt: null } });
    if (!program) continue;
    const curriculum = await db.curriculum.create({
      data: { institutionId, programId: program.id, academicYearId: year.id },
    });
    const levels = await db.level.findMany({ where: { programId: program.id, deletedAt: null } });
    for (const level of levels) {
      const spec = byLevel[level.rank];
      if (!spec) continue;
      const [name, a, b] = spec;
      const units: Unit[] = [
        ...COMMON[level.rank]!,
        {
          code: `UE${level.rank}3`,
          name,
          lines: [l(a[0], a[1], 3, 6, 60), l(b[0], b[1], 3, 6, 60)],
        },
      ];
      for (const [i, u] of units.entries()) {
        const unit = await db.teachingUnit.create({
          data: {
            institutionId,
            curriculumId: curriculum.id,
            levelId: level.id,
            periodIndex: 1,
            code: u.code,
            name: u.name,
            credits: u.lines.reduce((sum, x) => sum + x.credits, 0),
            sortOrder: i,
          },
        });
        for (const [j, line] of u.lines.entries()) {
          await db.curriculumSubject.create({
            data: {
              institutionId,
              curriculumId: curriculum.id,
              teachingUnitId: unit.id,
              subjectId: await subjectId(line),
              code: line.code,
              name: line.name,
              coefficient: line.coef,
              credits: line.credits,
              lectureHours: line.hours - Math.floor(line.hours / 3),
              tutorialHours: Math.floor(line.hours / 3),
              practicalHours: 0,
              courseTypes: ['lecture', 'tutorial'],
              sortOrder: j,
            },
          });
        }
      }
    }
  }

  // ─── Règle d'IUP-Santé : évaluation formative par matière (40 %), examen d'UE (60 %) ───
  const current = await db.gradingRule.findFirst({
    where: { institutionId, scope: 'institution', supersededAt: null },
    orderBy: { version: 'desc' },
  });
  const currentKeys = (
    (current?.config as { assessments?: { key: string }[] } | null)?.assessments ?? []
  ).map((a) => a.key);
  if (!currentKeys.includes('es')) {
    await db.gradingRule.updateMany({
      where: { institutionId, scope: 'institution', supersededAt: null },
      data: { supersededAt: new Date() },
    });
    await db.gradingRule.create({
      data: {
        institutionId,
        scope: 'institution',
        name: 'Règlement IUP-Santé (examen d’UE)',
        version: (current?.version ?? 0) + 1,
        config: IUP_UNIT_EXAM as unknown as Prisma.InputJsonValue,
        changeNote: 'Format IUP-Santé : évaluation formative par matière, examen par UE.',
      },
    });
  }
  // Anciennes évaluations « contrôle continu / examen » par matière : retirées (suppression logique).
  const replaced = await db.assessment.updateMany({
    where: {
      institutionId,
      academicYearId: year.id,
      component: { in: ['cc', 'exam'] },
      deletedAt: null,
    },
    data: { deletedAt: new Date() },
  });

  // ─── Évaluations validées et notes, pour chaque classe qui a des matières au semestre 1 ───
  const rnd = random(20261205);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const validatedAt = new Date('2026-12-02T10:00:00.000Z');
  const ability = new Map<string, number>();
  const classes = await db.academicClass.findMany({
    where: { institutionId, academicYearId: year.id, deletedAt: null },
    orderBy: { code: 'asc' },
  });
  let assessments = 0;
  let grades = 0;
  for (const klass of classes) {
    const lines = await db.curriculumSubject.findMany({
      where: {
        deletedAt: null,
        curriculum: { programId: klass.programId, academicYearId: year.id, deletedAt: null },
        teachingUnit: { levelId: klass.levelId, periodIndex: 1, deletedAt: null },
      },
      include: { teachingUnit: { select: { id: true, name: true } } },
    });
    const roster = await db.studentEnrollment.findMany({
      where: {
        classId: klass.id,
        status: 'active',
        student: { deletedAt: null, status: 'active' },
      },
      select: { studentId: true },
    });
    if (lines.length === 0 || roster.length === 0) continue;
    for (const { studentId } of roster) {
      if (!ability.has(studentId)) ability.set(studentId, 11.3 + gauss() * 1.6);
    }
    const units = new Map(lines.map((x) => [x.teachingUnit.id, x.teachingUnit.name]));
    const targets = [
      ...lines.map((x) => ({
        component: 'ef',
        type: 'continuous' as const,
        title: `Évaluation formative — ${x.name}`,
        date: '2026-11-06',
        subjectId: x.subjectId,
        teachingUnitId: null,
        spread: 1.3,
      })),
      ...[...units].map(([id, name]) => ({
        component: 'es',
        type: 'exam' as const,
        title: `Examen d’UE — ${name}`,
        date: '2026-11-27',
        subjectId: null,
        teachingUnitId: id,
        spread: 1.8,
      })),
    ];
    for (const t of targets) {
      const difficulty = gauss() * 0.6;
      const assessment = await db.assessment.create({
        data: {
          institutionId,
          academicYearId: year.id,
          academicPeriodId: period?.id ?? null,
          classId: klass.id,
          subjectId: t.subjectId,
          teachingUnitId: t.teachingUnitId,
          title: t.title,
          type: t.type,
          component: t.component,
          gradeScaleId: scale.id,
          coefficient: 1,
          date: new Date(`${t.date}T00:00:00.000Z`),
          status: 'validated',
          openedAt: new Date(`${t.date}T08:00:00.000Z`),
          closedAt: validatedAt,
          validatedAt,
        },
      });
      assessments++;
      await db.grade.createMany({
        data: roster.map(({ studentId }) => ({
          institutionId,
          assessmentId: assessment.id,
          studentId,
          state: 'graded' as const,
          value: roundQuarter(ability.get(studentId)! + difficulty + gauss() * t.spread).toFixed(2),
          lockedAt: validatedAt,
        })),
      });
      grades += roster.length;
    }
  }

  // ─── Anciens résultats saisis sans notes : retirés, le vrai calcul les remplace ───
  await db.$executeRawUnsafe(`SELECT set_config('educore.deliberation_reopen', 'on', true)`);
  const old = await db.deliberation.findMany({
    where: {
      institutionId,
      stats: { equals: Prisma.DbNull },
      transitions: { none: {} },
      results: { none: { changes: { some: {} } } },
    },
    select: { id: true },
  });
  const ids = old.map((d) => d.id);
  if (ids.length > 0) {
    await db.deliberationResult.updateMany({
      where: { deliberationId: { in: ids } },
      data: { lockedAt: null },
    });
    await db.deliberationResult.deleteMany({ where: { deliberationId: { in: ids } } });
    await db.deliberationJuryMember.deleteMany({ where: { deliberationId: { in: ids } } });
    await db.deliberation.deleteMany({ where: { id: { in: ids } } });
  }
  await db.$executeRawUnsafe(`SELECT set_config('educore.deliberation_reopen', '', true)`);

  console.log(
    `Notes de démonstration (format IUP-Santé) : ${subjects.size} matières de santé créées, ` +
      `${assessments} évaluations validées, ${grades} notes ; ${replaced.count} anciennes évaluations et ` +
      `${ids.length} anciens résultats sans notes retirés.`,
  );
  return true;
}
