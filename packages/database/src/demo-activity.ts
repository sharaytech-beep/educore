/* eslint-disable no-console -- script en ligne de commande : il affiche ce qu’il crée. */
/**
 * Activité de démonstration (D-86) : formations de santé, étudiants inscrits de juillet à décembre, candidatures,
 * factures, échéances, paiements et résultats validés du premier semestre, pour que les tableaux de bord aient de
 * quoi afficher. Ajouté une seule fois à un établissement déjà rempli par seedDemoData (repère : formation « SI »).
 * Les montants sont en FCFA entiers ; les factures, reçus et matricules suivent la numérotation de l'établissement.
 */
import { DEFAULT_NUMBERING, formatNumber, numberingPeriodKey } from '@educore/shared';
import type { Prisma } from '@prisma/client';

type Db = Prisma.TransactionClient;

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const minDate = (a: Date, b: Date) => (a < b ? a : b);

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

const FIRST_F = [
  'Aïssatou',
  'Mariama',
  'Khady',
  'Ndèye',
  'Coumba',
  'Rokhaya',
  'Astou',
  'Bineta',
  'Adja',
  'Fatoumata',
  'Dieynaba',
  'Yacine',
  'Maimouna',
  'Oumy',
  'Sokhna',
  'Penda',
  'Ramatoulaye',
  'Awa',
  'Mame Diarra',
  'Ngoné',
];
const FIRST_M = [
  'Ousmane',
  'Cheikh',
  'Ibrahima',
  'Modou',
  'Alioune',
  'Babacar',
  'Serigne',
  'Abdou',
  'Lamine',
  'Mamadou',
  'Pape',
  'Assane',
  'Malick',
  'Souleymane',
  'El Hadji',
  'Moustapha',
  'Omar',
  'Daouda',
  'Saliou',
  'Youssou',
];
const LAST = [
  'Diallo',
  'Ba',
  'Sow',
  'Faye',
  'Gueye',
  'Mbaye',
  'Ndour',
  'Thiam',
  'Cissé',
  'Sy',
  'Kane',
  'Diouf',
  'Seck',
  'Camara',
  'Sarr',
  'Niang',
  'Touré',
  'Mbengue',
  'Diagne',
  'Wade',
  'Ndiaye',
  'Fall',
  'Diop',
  'Sène',
  'Badji',
];
const PLACES = [
  'Dakar',
  'Thiès',
  'Saint-Louis',
  'Kaolack',
  'Ziguinchor',
  'Mbour',
  'Rufisque',
  'Touba',
  'Louga',
  'Kolda',
];

/** Formations de santé ajoutées, avec leurs frais de scolarité annuels (FCFA) et leur poids dans l'effectif. */
const PROGRAMS = [
  { code: 'SI', name: 'Licence Sciences infirmières', tuition: 650_000n, weight: 34 },
  { code: 'SF', name: 'Licence Sage-femme', tuition: 700_000n, weight: 24 },
  { code: 'BM', name: 'Licence Biologie médicale', tuition: 750_000n, weight: 16 },
  { code: 'SP', name: 'Licence Santé publique', tuition: 550_000n, weight: 12 },
] as const;
const GL_TUITION = 500_000n;
const REGISTRATION = 100_000n;

/** Mois d'inscription (2026) et part des inscrits : préinscriptions l'été, pic en septembre-octobre. */
const MONTHS: Array<[string, number]> = [
  ['2026-07', 6],
  ['2026-08', 12],
  ['2026-09', 30],
  ['2026-10', 28],
  ['2026-11', 14],
  ['2026-12', 6],
];

const METHODS = [
  { kind: 'cash', label: 'Espèces', requiresReference: false },
  { kind: 'bank_transfer', label: 'Virement bancaire', requiresReference: true },
  { kind: 'check', label: 'Chèque', requiresReference: true },
  { kind: 'wave', label: 'Wave', requiresReference: true },
  { kind: 'orange_money', label: 'Orange Money', requiresReference: true },
  { kind: 'free_money', label: 'Free Money', requiresReference: true },
] as const;

const FEE_TYPES = [
  { code: 'DOSSIER', name: 'Frais de dossier', category: 'application' },
  { code: 'INSCRIPTION', name: 'Frais d’inscription', category: 'registration' },
  { code: 'SCOLARITE', name: 'Frais de scolarité', category: 'tuition' },
  { code: 'EXAMEN', name: 'Frais d’examen', category: 'exam' },
  { code: 'STAGE', name: 'Frais de stage', category: 'internship' },
  { code: 'SOUTENANCE', name: 'Frais de soutenance', category: 'defense' },
  { code: 'DIPLOME', name: 'Frais de diplôme', category: 'diploma' },
] as const;

/** Réserve `count` numéros d'une séquence de l'établissement et renvoie une fonction de formatage. */
async function reserve(
  db: Db,
  institutionId: string,
  type: keyof typeof DEFAULT_NUMBERING,
  count: number,
  year: { id: string; name: string; startDate: Date },
  calendarYear: number,
) {
  const sequence = await db.numberingSequence.upsert({
    where: { institutionId_type: { institutionId, type } },
    update: {},
    create: { institutionId, type, ...DEFAULT_NUMBERING[type] },
  });
  const periodKey = numberingPeriodKey(sequence.reset, calendarYear, year.id);
  const counter = await db.numberingCounter.upsert({
    where: { sequenceId_periodKey: { sequenceId: sequence.id, periodKey } },
    update: { value: { increment: count } },
    create: { institutionId, sequenceId: sequence.id, periodKey, value: count },
  });
  let next = counter.value - count + 1;
  return () =>
    formatNumber(sequence.format, {
      prefix: sequence.prefix,
      seq: next++,
      year: calendarYear,
      academicYear: year.name,
    });
}

export async function seedDemoActivity(
  db: Db,
  institutionId: string,
  demo: { name: string; domain: string },
  passwordHash: string,
  today: Date = day(new Date().toISOString().slice(0, 10)),
): Promise<boolean> {
  if (await db.program.findFirst({ where: { institutionId, code: 'SI' } })) return false;
  const year = await db.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const degree = await db.degree.findFirst({ where: { institutionId, code: 'LIC' } });
  const campus = await db.campus.findFirst({
    where: { institutionId },
    orderBy: { isMain: 'desc' },
  });
  const campaign = await db.admissionCampaign.findFirst({ where: { institutionId } });
  const glClass = await db.academicClass.findFirst({ where: { institutionId, code: 'GL-L1-A' } });
  if (!year || !degree || !campus || !campaign || !glClass) {
    throw new Error(
      "L'établissement de démonstration est incomplet (année, licence, campus, campagne ou classe GL).",
    );
  }
  const rnd = random(20262027);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const between = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

  // ─── Départements, formations, niveaux, classes ───
  const department = await db.department.create({
    data: { institutionId, campusId: campus.id, code: 'SANTE', name: 'Sciences de la santé' },
  });
  type Klass = { id: string; programId: string; levelId: string; rank: number; tuition: bigint };
  const classes: Array<Klass & { weight: number }> = [];
  for (const p of PROGRAMS) {
    const program = await db.program.create({
      data: {
        institutionId,
        degreeId: degree.id,
        departmentId: department.id,
        code: p.code,
        name: p.name,
        type: 'professional',
      },
    });
    for (const rank of [1, 2, 3]) {
      const level = await db.level.create({
        data: {
          institutionId,
          programId: program.id,
          code: `L${rank}`,
          name: `Licence ${rank}`,
          rank,
        },
      });
      if (rank === 3 && p.code !== 'SI') continue;
      const klass = await db.academicClass.create({
        data: {
          institutionId,
          academicYearId: year.id,
          programId: program.id,
          levelId: level.id,
          campusId: campus.id,
          code: `${p.code}-L${rank}-A`,
          name: `${p.code} L${rank} groupe A`,
          capacity: 45,
        },
      });
      classes.push({
        id: klass.id,
        programId: program.id,
        levelId: level.id,
        rank,
        tuition: p.tuition,
        weight: p.weight * (rank === 1 ? 0.5 : rank === 2 ? 0.32 : 0.18),
      });
    }
    await db.admissionCampaignProgram.create({
      data: {
        institutionId,
        campaignId: campaign.id,
        programId: program.id,
        levelId:
          (await db.level.findFirst({ where: { programId: program.id, rank: 1 } }))?.id ?? null,
        capacity: 45,
      },
    });
  }

  // ─── Étudiants et inscriptions ───
  const STUDENTS = 86;
  const nextMatricule = await reserve(
    db,
    institutionId,
    'student_matricule',
    STUDENTS,
    year,
    year.startDate.getUTCFullYear(),
  );
  const totalWeight = classes.reduce((s, c) => s + c.weight, 0);
  const monthWeight = MONTHS.reduce((s, [, w]) => s + w, 0);
  const pickWeighted = <T>(rows: T[], weight: (r: T) => number, total: number) => {
    let x = rnd() * total;
    for (const r of rows) {
      x -= weight(r);
      if (x <= 0) return r;
    }
    return rows[rows.length - 1]!;
  };
  type Enrolled = {
    studentId: string;
    enrollmentId: string;
    classId: string;
    tuition: bigint;
    enrolledOn: Date;
    name: string;
  };
  const enrolled: Enrolled[] = [];
  for (let i = 0; i < STUDENTS; i++) {
    const female = rnd() < 0.62; // formations de santé : majorité de femmes
    const firstName = pick(female ? FIRST_F : FIRST_M);
    const lastName = pick(LAST);
    const klass = pickWeighted(classes, (c) => c.weight, totalWeight);
    const [month] = pickWeighted(MONTHS, ([, w]) => w, monthWeight);
    const lastDay = month === '2026-12' ? Math.max(1, Math.min(today.getUTCDate(), 10)) : 28;
    const enrolledOn = minDate(
      day(`${month}-${String(between(1, lastDay)).padStart(2, '0')}`),
      today,
    );
    const student = await db.student.create({
      data: {
        institutionId,
        matricule: nextMatricule(),
        firstName,
        lastName,
        sex: female ? 'F' : 'M',
        birthDate: day(
          `${2007 - klass.rank - between(0, 3)}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`,
        ),
        birthPlace: pick(PLACES),
        nationality: 'Sénégalaise',
        phone: `+221 7${pick(['0', '6', '7', '8'])} ${between(100, 999)} ${between(10, 99)} ${between(10, 99)}`,
        lastDiploma: 'Baccalauréat',
        diplomaYear: 2026 - klass.rank,
        status: 'active',
        statusHistory: {
          create: [
            {
              institutionId,
              toStatus: 'pending',
              reason: 'Création du dossier (données de démonstration).',
            },
            {
              institutionId,
              fromStatus: 'pending',
              toStatus: 'active',
              reason: 'Inscription enregistrée.',
            },
          ],
        },
      },
    });
    const enrollment = await db.studentEnrollment.create({
      data: {
        institutionId,
        studentId: student.id,
        academicYearId: year.id,
        programId: klass.programId,
        levelId: klass.levelId,
        classId: klass.id,
        campusId: campus.id,
        type: klass.rank === 1 ? 'first' : 're_enrollment',
        enrolledOn,
      },
    });
    enrolled.push({
      studentId: student.id,
      enrollmentId: enrollment.id,
      classId: klass.id,
      tuition: klass.tuition,
      enrolledOn,
      name: `${firstName} ${lastName}`,
    });
  }
  // Les étudiants GL du seed de base sont facturés et délibérés eux aussi.
  const glEnrollments = await db.studentEnrollment.findMany({
    where: { institutionId, classId: glClass.id, status: 'active' },
    include: { student: { select: { firstName: true, lastName: true } } },
  });
  for (const e of glEnrollments) {
    enrolled.push({
      studentId: e.studentId,
      enrollmentId: e.id,
      classId: glClass.id,
      tuition: GL_TUITION,
      enrolledOn: e.enrolledOn,
      name: `${e.student.firstName} ${e.student.lastName}`,
    });
  }

  // ─── Paramètres financiers ───
  await db.feeType.createMany({
    data: FEE_TYPES.map((t) => ({ ...t, institutionId, isSystem: true })),
    skipDuplicates: true,
  });
  const feeTypes = new Map(
    (await db.feeType.findMany({ where: { institutionId } })).map((t) => [t.code, t.id]),
  );
  await db.paymentMethod.createMany({
    data: METHODS.map((m) => ({ ...m, institutionId, isSystem: true })),
    skipDuplicates: true,
  });
  const methods = new Map(
    (await db.paymentMethod.findMany({ where: { institutionId } })).map((m) => [
      m.kind as string,
      m,
    ]),
  );

  // ─── Factures, échéances, paiements ───
  const DUE = [day('2026-10-15'), day('2026-12-10'), day('2027-03-15')];
  const nextInvoice = await reserve(db, institutionId, 'invoice', enrolled.length, year, 2026);
  type Planned = { e: Enrolled; invoiceId: string; amount: bigint; paidOn: Date };
  const planned: Planned[] = [];
  let unpaidLate = 0;
  for (const e of enrolled) {
    const total = REGISTRATION + e.tuition;
    const third = (e.tuition / 3n / 5000n) * 5000n; // tranches arrondies à 5 000 FCFA
    const amounts = [REGISTRATION + third, third, e.tuition - 2n * third];
    const issueDate = e.enrolledOn;
    // Profil de paiement : soldé, deux tranches, une tranche (en retard), partiel ou rien.
    const r = rnd();
    const shares: Array<[bigint, Date]> = [];
    const first = minDate(addDays(issueDate, between(0, 12)), today);
    const late = (from: Date) =>
      minDate(addDays(from < day('2026-11-20') ? day('2026-11-20') : from, between(0, 21)), today);
    if (r < 0.22) {
      shares.push([amounts[0]!, first], [amounts[1]! + amounts[2]!, late(first)]);
    } else if (r < 0.62) {
      shares.push([amounts[0]!, first], [amounts[1]!, late(first)]);
    } else if (r < 0.84) {
      shares.push([amounts[0]!, first]);
      unpaidLate++;
    } else if (r < 0.95) {
      shares.push([(amounts[0]! / 2n / 5000n) * 5000n, first]);
      unpaidLate++;
    } else {
      unpaidLate++;
    }
    const paid = shares.reduce((s, [a]) => s + a, 0n);
    const invoice = await db.invoice.create({
      data: {
        institutionId,
        kind: 'invoice',
        status: 'draft', // lignes et échéances d'abord : une facture émise ne les accepte plus
        source: 'enrollment',
        studentId: e.studentId,
        academicYearId: year.id,
        enrollmentId: e.enrollmentId,
        label: `Frais de formation ${year.name}`,
        issueDate,
        total,
        lines: {
          create: [
            {
              institutionId,
              kind: 'fee',
              feeTypeId: feeTypes.get('INSCRIPTION') ?? null,
              label: 'Frais d’inscription',
              unitAmount: REGISTRATION,
              amount: REGISTRATION,
              inInstallments: true,
              sortOrder: 0,
            },
            {
              institutionId,
              kind: 'fee',
              feeTypeId: feeTypes.get('SCOLARITE') ?? null,
              label: 'Frais de scolarité',
              unitAmount: e.tuition,
              amount: e.tuition,
              inInstallments: true,
              sortOrder: 1,
            },
          ],
        },
        installments: {
          create: amounts.map((amount, k) => ({
            institutionId,
            rank: k + 1,
            label: k === 0 ? 'Inscription et 1re tranche' : `${k + 1}e tranche`,
            dueDate: DUE[k]!,
            amount,
          })),
        },
      },
    });
    await db.invoice.update({
      where: { id: invoice.id },
      data: {
        number: nextInvoice(),
        issuedAt: issueDate,
        status: paid === 0n ? 'issued' : paid >= total ? 'paid' : 'partially_paid',
        paidAmount: paid,
      },
    });
    for (const [amount, paidOn] of shares)
      planned.push({ e, invoiceId: invoice.id, amount, paidOn });
  }
  planned.sort((a, b) => a.paidOn.getTime() - b.paidOn.getTime());
  const nextReceipt = await reserve(db, institutionId, 'receipt', planned.length, year, 2026);
  const kinds = [
    'cash',
    'wave',
    'wave',
    'orange_money',
    'orange_money',
    'bank_transfer',
    'cash',
    'free_money',
    'check',
  ];
  let december = 0n;
  for (const p of planned) {
    const method = methods.get(pick(kinds)) ?? methods.get('cash')!;
    const payment = await db.payment.create({
      data: {
        institutionId,
        reference: nextReceipt(),
        studentId: p.e.studentId,
        methodId: method.id,
        channel: 'counter',
        amount: p.amount,
        allocatedAmount: p.amount,
        paidOn: p.paidOn,
        externalReference: method.requiresReference
          ? `${method.kind === 'bank_transfer' ? 'VIR' : method.kind === 'check' ? 'CHQ' : 'TX'}${between(100000, 999999)}`
          : null,
        payerName: p.e.name,
        createdAt: p.paidOn,
      },
    });
    await db.paymentAllocation.create({
      data: {
        institutionId,
        paymentId: payment.id,
        invoiceId: p.invoiceId,
        amount: p.amount,
        createdAt: p.paidOn,
      },
    });
    if (iso(p.paidOn).startsWith(iso(today).slice(0, 7))) december += p.amount;
  }

  // ─── Candidatures ───
  const programs = await db.program.findMany({
    where: { institutionId },
    include: { levels: { where: { rank: 1 } } },
  });
  const STATUSES: Array<[Prisma.ApplicationCreateInput['status'], number]> = [
    ['submitted', 11],
    ['under_review', 8],
    ['incomplete', 4],
    ['shortlisted', 5],
    ['pending_payment', 3],
    ['accepted', 10],
    ['refused', 4],
    ['waitlisted', 3],
  ];
  const count = STATUSES.reduce((s, [, n]) => s + n, 0);
  const nextApplication = await reserve(db, institutionId, 'application', count, year, 2026);
  let n = 0;
  for (const [status, howMany] of STATUSES) {
    for (let k = 0; k < howMany; k++) {
      n++;
      const female = rnd() < 0.6;
      const firstName = pick(female ? FIRST_F : FIRST_M);
      const lastName = pick(LAST);
      const email = `candidat${String(n).padStart(2, '0')}@${demo.domain}`;
      const user = await db.user.create({
        data: { email, firstName, lastName, passwordHash, emailVerifiedAt: new Date() },
      });
      const program = pick(programs);
      const submittedAt = minDate(addDays(day('2026-10-05'), between(0, 66)), today);
      const feePaid = status !== 'pending_payment' && campaign.applicationFee > 0n;
      await db.application.create({
        data: {
          institutionId,
          campaignId: campaign.id,
          applicantUserId: user.id,
          number: nextApplication(),
          status,
          programId: program.id,
          levelId: program.levels[0]?.id ?? null,
          firstName,
          lastName,
          sex: female ? 'F' : 'M',
          birthDate: day(
            `${between(2005, 2008)}-${String(between(1, 12)).padStart(2, '0')}-${String(between(1, 28)).padStart(2, '0')}`,
          ),
          birthPlace: pick(PLACES),
          nationality: 'Sénégalaise',
          phone: `+221 77 ${between(100, 999)} ${between(10, 99)} ${between(10, 99)}`,
          email,
          lastDiploma: 'Baccalauréat',
          diplomaYear: 2026,
          diplomaSeries: pick(['S1', 'S2', 'S2', 'L2']),
          diplomaAverage: `${between(10, 16)}.${between(0, 99)}`,
          previousSchool: `Lycée de ${pick(PLACES)}`,
          motivation: 'Je souhaite me former aux métiers de la santé pour servir ma communauté.',
          feeAmount: campaign.applicationFee,
          feePaidAt: feePaid ? submittedAt : null,
          feeReference: feePaid ? `WAVE${between(100000, 999999)}` : null,
          submittedAt,
          createdAt: submittedAt,
        },
      });
    }
  }

  // ─── Résultats validés du premier semestre ───
  const byClass = new Map<string, Enrolled[]>();
  for (const e of enrolled) byClass.set(e.classId, [...(byClass.get(e.classId) ?? []), e]);
  const classNames = new Map(
    (await db.academicClass.findMany({ where: { institutionId } })).map((c) => [c.id, c.name]),
  );
  let admitted = 0;
  let results = 0;
  for (const [classId, students] of byClass) {
    const validatedAt = day('2026-12-05');
    const deliberation = await db.deliberation.create({
      data: {
        institutionId,
        academicYearId: year.id,
        classId,
        kind: 'period',
        periodIndex: 1,
        session: 'normal',
        title: `Semestre 1 — ${classNames.get(classId) ?? ''}`.trim(),
        status: 'validated',
        meetingAt: day('2026-12-04'),
        location: 'Salle des délibérations',
        computedAt: validatedAt,
        validatedAt,
      },
    });
    const ranked = students
      .map((e) => ({ e, average: Math.round((6.5 + rnd() * 10) * 100) / 100 }))
      .sort((a, b) => b.average - a.average);
    for (const [index, { e, average }] of ranked.entries()) {
      const decision =
        average >= 10
          ? 'admitted'
          : average >= 9
            ? 'conditional'
            : average >= 7.5
              ? 'retake'
              : 'adjourned';
      const mention =
        average >= 16
          ? 'Très bien'
          : average >= 14
            ? 'Bien'
            : average >= 12
              ? 'Assez bien'
              : average >= 10
                ? 'Passable'
                : null;
      const earned =
        decision === 'admitted' ? 30 : decision === 'conditional' ? 24 : between(6, 18);
      if (decision === 'admitted' || decision === 'conditional') admitted++;
      results++;
      await db.deliberationResult.create({
        data: {
          institutionId,
          deliberationId: deliberation.id,
          studentId: e.studentId,
          average: average.toFixed(3),
          credits: 30,
          creditsEarned: earned,
          rank: index + 1,
          engineStatus: decision,
          proposedDecision: decision,
          proposedMention: mention,
          decision,
          mention,
          finalAverage: average.toFixed(3),
          absences: between(0, 6),
          details: {},
          lockedAt: validatedAt,
        },
      });
    }
  }

  console.log(
    `${demo.name} : 4 formations de santé, ${STUDENTS} étudiants de plus, ${enrolled.length} factures, ` +
      `${planned.length} paiements (dont ${Number(december).toLocaleString('fr-FR')} FCFA ce mois-ci), ` +
      `${unpaidLate} étudiants en retard, ${count} candidatures, ${admitted}/${results} étudiants admis au semestre 1.`,
  );
  return true;
}
