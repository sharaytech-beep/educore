/* eslint-disable no-console -- script en ligne de commande : il affiche ce qu’il crée. */
/**
 * Seed de DÉVELOPPEMENT uniquement (CLAUDE.md §5.3) : jamais exécuté en production.
 * Exécuté avec le compte propriétaire des tables (pnpm db:seed), il n'est donc pas soumis à la RLS.
 *
 * Crée :
 *  - le catalogue des permissions ;
 *  - le Super Admin (SUPER_ADMIN_EMAIL / SUPER_ADMIN_INITIAL_PASSWORD), mot de passe à changer à la 1re connexion ;
 *  - « Institut A » et « Institut B », leurs rôles par défaut et un directeur général chacun (SEED_DEMO_PASSWORD) ;
 *  - pour chacun (une seule fois) : un campus, deux départements, trois salles, l'année 2026-2027 courante et ses
 *    périodes, un signataire ;
 *  - pour chacun (une seule fois) : une licence LMD, une formation et ses niveaux, des matières, la maquette de L1
 *    pour l'année courante, une classe et la règle de calcul de l'établissement (module 04) ;
 *  - pour chacun (une seule fois) : une campagne d'admission ouverte et un compte candidat (module 06), une douzaine
 *    d'étudiants inscrits en GL L1 avec leurs tuteurs (module 07) ;
 *  - des comptes de démonstration des portails (module 17) : etudiant@… (Aminata Ndiaye), parent@… (sa mère,
 *    tutrice d'Aminata et de Pape) ; l'enseignant prof@… est créé avec les enseignants (module 09).
 */
import {
  DEFAULT_NUMBERING,
  GRADING_PRESETS,
  addDays,
  formatNumber,
  fromZoned,
  isoWeekday,
  numberingPeriodKey,
} from '@educore/shared';
import { PrismaClient, type Prisma } from '@prisma/client';
import { hashPassword } from './passwords';
import { provisionDefaultRoles, syncModuleCatalog, syncPermissionCatalog } from './provisioning';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} est obligatoire pour le seed (voir .env.example).`);
  return value;
}

const DEMO_INSTITUTIONS = [
  {
    name: 'Institut A',
    slug: 'institut-a',
    director: 'directeur@institut-a.test',
    firstName: 'Awa',
    lastName: 'Diop',
    city: 'Dakar',
    campusCode: 'DKR',
  },
  {
    name: 'Institut B',
    slug: 'institut-b',
    director: 'directeur@institut-b.test',
    firstName: 'Moussa',
    lastName: 'Ndiaye',
    city: 'Thiès',
    campusCode: 'THS',
  },
] as const;

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Le seed de développement est interdit en production.');
  }
  const adminEmail = required('SUPER_ADMIN_EMAIL').toLowerCase();
  const adminPassword = required('SUPER_ADMIN_INITIAL_PASSWORD');
  const demoPassword = required('SEED_DEMO_PASSWORD');

  const prisma = new PrismaClient();
  try {
    await syncModuleCatalog(prisma);
    const added = await syncPermissionCatalog(prisma);
    console.log(`Permissions : ${added} ajoutée(s) au catalogue.`);

    const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!admin) {
      await prisma.user.create({
        data: {
          email: adminEmail,
          firstName: 'Super',
          lastName: 'Admin',
          isPlatformAdmin: true,
          passwordHash: await hashPassword(adminPassword),
          mustChangePassword: true,
          emailVerifiedAt: new Date(),
        },
      });
      console.log(
        `Super Admin créé : ${adminEmail} (mot de passe à changer à la première connexion).`,
      );
    } else {
      console.log(`Super Admin déjà présent : ${adminEmail}.`);
    }

    const demoHash = await hashPassword(demoPassword);
    for (const demo of DEMO_INSTITUTIONS) {
      const institution = await prisma.institution.upsert({
        where: { slug: demo.slug },
        update: {},
        create: { name: demo.name, slug: demo.slug },
      });
      const roleIds = await provisionDefaultRoles(prisma, institution.id);

      const director = await prisma.user.upsert({
        where: { email: demo.director },
        update: {},
        create: {
          email: demo.director,
          firstName: demo.firstName,
          lastName: demo.lastName,
          passwordHash: demoHash,
          emailVerifiedAt: new Date(),
        },
      });
      await prisma.userInstitution.upsert({
        where: { institutionId_userId: { institutionId: institution.id, userId: director.id } },
        update: {},
        create: { institutionId: institution.id, userId: director.id, status: 'active' },
      });
      const roleId = roleIds.institution_admin;
      if (!roleId) throw new Error('Rôle institution_admin introuvable.');
      const hasRole = await prisma.userRole.findFirst({
        where: {
          institutionId: institution.id,
          userId: director.id,
          roleId,
          scopeType: 'institution',
        },
      });
      if (!hasRole) {
        await prisma.userRole.create({
          data: {
            institutionId: institution.id,
            userId: director.id,
            roleId,
            scopeType: 'institution',
          },
        });
      }
      console.log(`${demo.name} : directeur général ${demo.director}.`);
      await seedStructure(prisma, institution.id, demo);
      await seedAcademics(prisma, institution.id, demo);
      await seedAdmissions(prisma, institution.id, demo, demoHash);
      await seedStudents(prisma, institution.id, demo);
      await seedTeachers(prisma, institution.id, demo, demoHash, roleIds);
      await seedSchedules(prisma, institution.id, demo);
      await seedAttendance(prisma, institution.id);
      await seedGradeScales(prisma, institution.id);
      await seedPortalAccounts(prisma, institution.id, demo, demoHash, roleIds);
    }
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Comptes de démonstration des portails (module 17), au mot de passe SEED_DEMO_PASSWORD : l'étudiante Aminata Ndiaye
 * et sa mère Seynabou Ndiaye (tutrice de deux enfants). Rattachés une seule fois (dossier ou tuteur sans compte).
 */
async function seedPortalAccounts(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
  demoHash: string,
  roleIds: Record<string, string>,
): Promise<void> {
  const mother = await prisma.guardian.findFirst({
    where: { institutionId, firstName: 'Seynabou', lastName: 'Ndiaye', deletedAt: null },
  });
  const student = await prisma.student.findFirst({
    where: { institutionId, firstName: 'Aminata', lastName: 'Ndiaye', deletedAt: null },
    orderBy: { createdAt: 'asc' },
  });
  const account = async (
    email: string,
    firstName: string,
    lastName: string,
    role: string,
  ): Promise<string> => {
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, firstName, lastName, passwordHash: demoHash, emailVerifiedAt: new Date() },
    });
    await prisma.userInstitution.upsert({
      where: { institutionId_userId: { institutionId, userId: user.id } },
      update: {},
      create: { institutionId, userId: user.id, status: 'active' },
    });
    const roleId = roleIds[role];
    if (
      roleId &&
      !(await prisma.userRole.findFirst({ where: { institutionId, userId: user.id, roleId } }))
    ) {
      await prisma.userRole.create({
        data: { institutionId, userId: user.id, roleId, scopeType: 'institution' },
      });
    }
    return user.id;
  };
  const domain = demo.director.split('@')[1]!;
  if (student && !student.userId) {
    const userId = await account(
      `etudiant@${domain}`,
      student.firstName,
      student.lastName,
      'student',
    );
    if (!(await prisma.student.findFirst({ where: { institutionId, userId } }))) {
      await prisma.student.update({ where: { id: student.id }, data: { userId } });
      console.log(`${demo.name} : compte étudiant etudiant@${domain}.`);
    }
  }
  if (mother && !mother.userId) {
    const userId = await account(`parent@${domain}`, mother.firstName, mother.lastName, 'guardian');
    await prisma.guardian.update({ where: { id: mother.id }, data: { userId } });
    console.log(`${demo.name} : compte parent parent@${domain}.`);
  }
}

/**
 * Présences (module 11) : réglages par défaut (verrouillage 48 h, retard QR après 15 min) et un seuil d'alerte
 * par défaut, valable pour toutes les filières. Aucun appel n'est pré-saisi : l'historique se construit à l'usage.
 */
async function seedAttendance(prisma: PrismaClient, institutionId: string): Promise<void> {
  await prisma.attendanceSettings.upsert({
    where: { institutionId },
    create: { institutionId },
    update: {},
  });
  const existing = await prisma.attendanceThreshold.count({
    where: { institutionId, programId: null },
  });
  if (existing === 0) {
    await prisma.attendanceThreshold.create({
      data: { institutionId, maxAbsences: 10, maxAbsenceRate: 20, maxLates: 8 },
    });
  }
}

/**
 * Barèmes de départ (module 12) : sur 10, 20 et 100, pourcentage, lettres A à E et acquis / non acquis. L'établissement
 * en ajoute ou en archive ; aucune évaluation n'est pré-saisie.
 */
async function seedGradeScales(prisma: PrismaClient, institutionId: string): Promise<void> {
  if ((await prisma.gradeScale.count({ where: { institutionId } })) > 0) return;
  const numeric = (name: string, max: number, isPercent = false) => ({
    institutionId,
    name,
    kind: 'numeric' as const,
    max,
    isPercent,
  });
  await prisma.gradeScale.createMany({
    data: [
      numeric('Sur 20', 20),
      numeric('Sur 10', 10),
      numeric('Sur 100', 100),
      numeric('Pourcentage', 100, true),
    ],
  });
  const levels = (name: string, rows: [string, string, number | null][]) => ({
    institutionId,
    name,
    kind: 'levels' as const,
    levels: rows.map(([code, label, ratio]) => ({ code, label, ratio })),
  });
  for (const data of [
    levels('Lettres A à E', [
      ['A', 'Excellent', 1],
      ['B', 'Très bien', 0.8],
      ['C', 'Bien', 0.6],
      ['D', 'Passable', 0.5],
      ['E', 'Insuffisant', 0.25],
    ]),
    levels('Acquis / non acquis', [
      ['ACQ', 'Acquis', null],
      ['ECA', 'En cours d’acquisition', null],
      ['NA', 'Non acquis', null],
    ]),
  ]) {
    await prisma.gradeScale.create({ data });
  }
}

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/**
 * Enseignants de démonstration (module 09) : un permanent avec un compte (prof@…, rôle Enseignant), deux vacataires,
 * leurs contrats et des affectations dans la classe GL-L1-A de l'année courante. Aucune heure n'est pré-saisie.
 */
async function seedTeachers(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
  demoHash: string,
  roleIds: Record<string, string>,
): Promise<void> {
  if ((await prisma.teacher.count({ where: { institutionId } })) > 0) return;
  const year = await prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const klass = await prisma.academicClass.findFirst({ where: { institutionId, code: 'GL-L1-A' } });
  if (!year || !klass) return;
  const email = demo.director.replace('directeur@', 'prof@');
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      firstName: 'Ousmane',
      lastName: 'Sy',
      passwordHash: demoHash,
      emailVerifiedAt: new Date(),
    },
  });
  await prisma.userInstitution.upsert({
    where: { institutionId_userId: { institutionId, userId: user.id } },
    update: {},
    create: { institutionId, userId: user.id, status: 'active' },
  });
  const teacherRole = roleIds.teacher;
  if (teacherRole) {
    const has = await prisma.userRole.findFirst({
      where: { institutionId, userId: user.id, roleId: teacherRole },
    });
    if (!has) {
      await prisma.userRole.create({
        data: { institutionId, userId: user.id, roleId: teacherRole, scopeType: 'institution' },
      });
    }
  }
  const subjects = new Map(
    (
      await prisma.subject.findMany({ where: { institutionId }, select: { id: true, code: true } })
    ).map((s) => [s.code, s.id]),
  );
  const people = [
    {
      data: {
        userId: user.id,
        title: 'Dr',
        firstName: 'Ousmane',
        lastName: 'Sy',
        sex: 'M',
        email,
        status: 'permanent' as const,
        employeeNumber: 'ENS-001',
        specialties: ['Algorithmique', 'Programmation'],
        highestDegree: 'Doctorat en informatique',
        experienceYears: 12,
      },
      contract: { type: 'permanent' as const, hourlyRate: 12_000n, annualHours: 192 },
      courses: [
        ['ALG1', 'lecture', 30],
        ['PRG1', 'practical', 30],
      ] as const,
    },
    {
      data: {
        firstName: 'Mariama',
        lastName: 'Ba',
        sex: 'F',
        status: 'adjunct' as const,
        specialties: ['Mathématiques'],
        highestDegree: 'Master de mathématiques',
        experienceYears: 6,
      },
      contract: { type: 'adjunct' as const, hourlyRate: 8_000n, annualHours: null },
      courses: [['MATH1', 'lecture', 40]] as const,
    },
    {
      data: {
        firstName: 'John',
        lastName: 'Mendy',
        sex: 'M',
        status: 'adjunct' as const,
        specialties: ['Anglais'],
        highestDegree: 'Master d’anglais',
        experienceYears: 4,
      },
      contract: { type: 'adjunct' as const, hourlyRate: 7_000n, annualHours: null },
      courses: [['ANG1', 'tutorial', 30]] as const,
    },
  ];
  for (const p of people) {
    const teacher = await prisma.teacher.create({ data: { institutionId, ...p.data } });
    await prisma.teacherContract.create({
      data: {
        institutionId,
        teacherId: teacher.id,
        startDate: year.startDate,
        endDate: p.contract.type === 'adjunct' ? year.endDate : null,
        type: p.contract.type,
        hourlyRate: p.contract.hourlyRate,
        annualHours: p.contract.annualHours,
      },
    });
    for (const [code, courseType, plannedHours] of p.courses) {
      const subjectId = subjects.get(code);
      if (!subjectId) continue;
      await prisma.teachingAssignment.create({
        data: {
          institutionId,
          teacherId: teacher.id,
          subjectId,
          classId: klass.id,
          academicYearId: year.id,
          courseType,
          plannedHours,
        },
      });
    }
  }
  console.log(`${demo.name} : 3 enseignants, compte enseignant ${email}.`);
}

/**
 * Emploi du temps de démonstration (module 10) : celui de la classe GL-L1-A pour l'année courante, avec une série
 * hebdomadaire par affectation, matérialisée en séances sur toute l'année (comme le fait l'API, D-38).
 */
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

async function seedSchedules(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
): Promise<void> {
  if ((await prisma.schedule.count({ where: { institutionId } })) > 0) return;
  const institution = await prisma.institution.findUnique({ where: { id: institutionId } });
  const year = await prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const klass = await prisma.academicClass.findFirst({ where: { institutionId, code: 'GL-L1-A' } });
  if (!institution || !year || !klass) return;
  const rooms = new Map(
    (await prisma.room.findMany({ where: { institutionId } })).map((r) => [r.name, r.id]),
  );
  const assignments = await prisma.teachingAssignment.findMany({
    where: { institutionId, classId: klass.id, endedAt: null },
    include: { subject: { select: { code: true } } },
  });
  const plan: Record<string, { weekday: number; start: string; end: string; room: string }> = {
    ALG1: { weekday: 1, start: '08:00', end: '10:00', room: 'Salle 101' },
    MATH1: { weekday: 2, start: '08:00', end: '10:00', room: 'Salle 101' },
    PRG1: { weekday: 3, start: '10:00', end: '12:00', room: 'Labo informatique 1' },
    ANG1: { weekday: 4, start: '14:00', end: '16:00', room: 'Salle 101' },
  };
  const from = year.startDate.toISOString().slice(0, 10);
  const until = year.endDate.toISOString().slice(0, 10);
  const schedule = await prisma.schedule.create({
    data: {
      institutionId,
      classId: klass.id,
      academicYearId: year.id,
      name: `${klass.name} — ${year.name}`,
      startDate: year.startDate,
      endDate: year.endDate,
    },
  });
  let count = 0;
  for (const a of assignments) {
    const slot = plan[a.subject.code];
    if (!slot) continue;
    const roomId = rooms.get(slot.room) ?? null;
    // Autant de semaines que le volume prévu le demande (un semestre environ), pas toute l'année.
    const weeks = Math.ceil(a.plannedHours / ((toMin(slot.end) - toMin(slot.start)) / 60));
    const dates: string[] = [];
    for (
      let d = addDays(from, (slot.weekday - isoWeekday(from) + 7) % 7);
      d <= until && dates.length < weeks;
      d = addDays(d, 7)
    ) {
      dates.push(d);
    }
    const series = await prisma.scheduleSeries.create({
      data: {
        institutionId,
        scheduleId: schedule.id,
        assignmentId: a.id,
        roomId,
        weekday: slot.weekday,
        startTime: slot.start,
        endTime: slot.end,
        fromDate: year.startDate,
        untilDate: day(dates[dates.length - 1] ?? until),
      },
    });
    await prisma.scheduleSession.createMany({
      data: dates.map((d) => ({
        institutionId,
        scheduleId: schedule.id,
        seriesId: series.id,
        assignmentId: a.id,
        teacherId: a.teacherId,
        classId: klass.id,
        roomId,
        startsAt: fromZoned(d, slot.start, institution.timezone),
        endsAt: fromZoned(d, slot.end, institution.timezone),
      })),
    });
    count += dates.length;
  }
  console.log(`${demo.name} : emploi du temps ${schedule.name}, ${count} séances.`);
}

/**
 * Admissions de démonstration (module 06) : une campagne publiée et ouverte, ses pièces exigées et un compte
 * candidat (sans appartenance à l'établissement, D-25) pour essayer le parcours /candidater/<slug>.
 */
async function seedAdmissions(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
  passwordHash: string,
): Promise<void> {
  if ((await prisma.admissionCampaign.count({ where: { institutionId } })) > 0) return;
  const year = await prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const program = await prisma.program.findFirst({ where: { institutionId, code: 'GL' } });
  const level = program
    ? await prisma.level.findFirst({ where: { programId: program.id, rank: 1 } })
    : null;
  if (!year || !program) return;
  const today = new Date();
  const shift = (days: number) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days));
  const campaign = await prisma.admissionCampaign.create({
    data: {
      institutionId,
      academicYearId: year.id,
      title: `Admissions ${year.name} — Licence 1`,
      description: 'Candidature en première année de licence, sur dossier puis entretien.',
      conditions:
        'Être titulaire du baccalauréat (ou en classe de terminale). Dossier complet exigé : pièce d’identité, relevé du baccalauréat, photo d’identité.',
      opensOn: shift(-30),
      closesOn: shift(90),
      applicationFee: demo.slug === 'institut-a' ? 10000n : 0n,
      criteria: [
        { key: 'dossier', label: 'Qualité du dossier', max: 10 },
        { key: 'entretien', label: 'Entretien de motivation', max: 10 },
      ],
      status: 'published',
    },
  });
  await prisma.admissionCampaignProgram.create({
    data: {
      institutionId,
      campaignId: campaign.id,
      programId: program.id,
      levelId: level?.id ?? null,
      capacity: 40,
    },
  });
  await prisma.requiredDocument.createMany({
    data: [
      {
        institutionId,
        code: 'CNI',
        label: 'Pièce d’identité (CNI ou passeport)',
        acceptedFormats: ['pdf', 'jpeg', 'png'],
        maxSizeMb: 5,
        sortOrder: 1,
      },
      {
        institutionId,
        code: 'BAC',
        label: 'Relevé de notes du baccalauréat',
        acceptedFormats: ['pdf'],
        maxSizeMb: 5,
        sortOrder: 2,
      },
      {
        institutionId,
        code: 'PHOTO',
        label: 'Photo d’identité récente',
        acceptedFormats: ['jpeg', 'png'],
        maxSizeMb: 2,
        sortOrder: 3,
      },
    ],
  });
  const email = demo.director.replace('directeur@', 'candidat@');
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      firstName: 'Fatou',
      lastName: 'Sarr',
      passwordHash,
      emailVerifiedAt: new Date(),
    },
  });
  console.log(`${demo.name} : campagne d’admission ouverte, compte candidat ${email}.`);
}

const DEMO_STUDENTS: Array<[string, string, 'F' | 'M', string, string]> = [
  ['Ndiaye', 'Aminata', 'F', '2005-02-11', 'Dakar'],
  ['Fall', 'Mamadou', 'M', '2004-07-23', 'Thiès'],
  ['Diop', 'Khady', 'F', '2005-11-02', 'Saint-Louis'],
  ['Sow', 'Ibrahima', 'M', '2004-04-17', 'Kaolack'],
  ['Ba', 'Mariama', 'F', '2005-09-30', 'Ziguinchor'],
  ['Gueye', 'Cheikh', 'M', '2003-12-05', 'Dakar'],
  ['Faye', 'Ndèye', 'F', '2005-06-14', 'Fatick'],
  ['Sy', 'Ousmane', 'M', '2004-01-28', 'Louga'],
  ['Mbaye', 'Awa', 'F', '2005-03-19', 'Rufisque'],
  ['Cissé', 'Moussa', 'M', '2004-10-08', 'Tambacounda'],
  ['Diallo', 'Fatoumata', 'F', '2005-08-25', 'Kolda'],
  ['Ndiaye', 'Pape', 'M', '2006-05-03', 'Dakar'],
];

/**
 * Étudiants de démonstration (module 07) : inscrits en GL L1 groupe A pour l'année courante, un dossier en attente,
 * deux tuteurs dont un qui suit deux enfants (fratrie). Les matricules passent par le compteur de numérotation :
 * l'API continue la série sans doublon.
 */
async function seedStudents(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
): Promise<void> {
  if ((await prisma.student.count({ where: { institutionId } })) > 0) return;
  const year = await prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const klass = await prisma.academicClass.findFirst({ where: { institutionId, code: 'GL-L1-A' } });
  if (!year || !klass) return;
  const defaults = DEFAULT_NUMBERING.student_matricule;
  const sequence = await prisma.numberingSequence.upsert({
    where: { institutionId_type: { institutionId, type: 'student_matricule' } },
    update: {},
    create: { institutionId, type: 'student_matricule', ...defaults },
  });
  const periodKey = numberingPeriodKey(sequence.reset, year.startDate.getUTCFullYear(), year.id);
  const counter = await prisma.numberingCounter.upsert({
    where: { sequenceId_periodKey: { sequenceId: sequence.id, periodKey } },
    update: { value: { increment: DEMO_STUDENTS.length } },
    create: { institutionId, sequenceId: sequence.id, periodKey, value: DEMO_STUDENTS.length },
  });
  const first = counter.value - DEMO_STUDENTS.length + 1;
  const ids: string[] = [];
  for (const [i, [lastName, firstName, sex, birthDate, birthPlace]] of DEMO_STUDENTS.entries()) {
    const pending = i === DEMO_STUDENTS.length - 1;
    const student = await prisma.student.create({
      data: {
        institutionId,
        matricule: formatNumber(sequence.format, {
          prefix: sequence.prefix,
          seq: first + i,
          year: year.startDate.getUTCFullYear(),
          academicYear: year.name,
        }),
        firstName,
        lastName,
        sex,
        birthDate: day(birthDate),
        birthPlace,
        nationality: 'Sénégalaise',
        phone: `+221 77 ${String(100 + i).padStart(3, '0')} ${String(10 + i * 3).padStart(2, '0')} ${String(40 + i).padStart(2, '0')}`,
        lastDiploma: 'Baccalauréat',
        diplomaYear: 2024,
        status: pending ? 'pending' : 'active',
        statusHistory: {
          create: [
            {
              institutionId,
              toStatus: 'pending',
              reason: 'Création du dossier (données de démonstration).',
            },
            ...(pending
              ? []
              : [
                  {
                    institutionId,
                    fromStatus: 'pending' as const,
                    toStatus: 'active' as const,
                    reason: 'Inscription enregistrée.',
                  },
                ]),
          ],
        },
      },
    });
    ids.push(student.id);
    if (!pending) {
      await prisma.studentEnrollment.create({
        data: {
          institutionId,
          studentId: student.id,
          academicYearId: year.id,
          programId: klass.programId,
          levelId: klass.levelId,
          classId: klass.id,
          campusId: klass.campusId,
          type: 'first',
          enrolledOn: year.startDate,
        },
      });
    }
  }
  // Fratrie : la même mère pour Aminata et Pape Ndiaye ; un père pour Mamadou Fall.
  const mother = await prisma.guardian.create({
    data: {
      institutionId,
      firstName: 'Seynabou',
      lastName: 'Ndiaye',
      phone: '+221 77 555 12 34',
      profession: 'Commerçante',
    },
  });
  const father = await prisma.guardian.create({
    data: {
      institutionId,
      firstName: 'Abdoulaye',
      lastName: 'Fall',
      phone: '+221 76 444 98 76',
      profession: 'Enseignant',
    },
  });
  await prisma.studentGuardian.createMany({
    data: [
      {
        institutionId,
        studentId: ids[0]!,
        guardianId: mother.id,
        relationship: 'mother',
        isPrimary: true,
      },
      {
        institutionId,
        studentId: ids[11]!,
        guardianId: mother.id,
        relationship: 'mother',
        isPrimary: true,
      },
      {
        institutionId,
        studentId: ids[1]!,
        guardianId: father.id,
        relationship: 'father',
        isPrimary: true,
      },
    ],
  });
  console.log(`${demo.name} : ${DEMO_STUDENTS.length} étudiants (dont 1 en attente) et 2 tuteurs.`);
}

/** Structure de démonstration (module 02), créée seulement si l'établissement n'a encore aucun campus. */
async function seedStructure(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
): Promise<void> {
  if ((await prisma.campus.count({ where: { institutionId } })) > 0) return;

  await prisma.institution.update({
    where: { id: institutionId },
    data: {
      officialName: `${demo.name} d'enseignement supérieur`,
      city: demo.city,
      country: 'SN',
      legalStatus: 'Établissement privé',
    },
  });
  const campus = await prisma.campus.create({
    data: {
      institutionId,
      code: demo.campusCode,
      name: `Campus de ${demo.city}`,
      city: demo.city,
      isMain: true,
    },
  });
  await prisma.department.createMany({
    data: [
      { institutionId, campusId: campus.id, code: 'INFO', name: 'Informatique' },
      { institutionId, campusId: campus.id, code: 'GEST', name: 'Gestion' },
    ],
  });
  await prisma.room.createMany({
    data: [
      {
        institutionId,
        campusId: campus.id,
        building: 'Bâtiment A',
        name: 'Amphi A',
        type: 'amphitheater',
        capacity: 200,
      },
      {
        institutionId,
        campusId: campus.id,
        building: 'Bâtiment A',
        name: 'Salle 101',
        type: 'classroom',
        capacity: 40,
      },
      {
        institutionId,
        campusId: campus.id,
        building: 'Bâtiment B',
        name: 'Labo informatique 1',
        type: 'computer_lab',
        capacity: 30,
      },
    ],
  });
  const year = await prisma.academicYear.create({
    data: {
      institutionId,
      name: '2026-2027',
      startDate: day('2026-10-01'),
      endDate: day('2027-07-31'),
      status: 'open',
      isCurrent: true,
    },
  });
  await prisma.academicPeriod.createMany({
    data: [
      {
        institutionId,
        academicYearId: year.id,
        name: 'Inscriptions',
        type: 'enrollment',
        startDate: day('2026-10-01'),
        endDate: day('2026-10-31'),
      },
      {
        institutionId,
        academicYearId: year.id,
        name: 'Semestre 1',
        type: 'semester',
        startDate: day('2026-10-01'),
        endDate: day('2027-02-15'),
        sortOrder: 1,
      },
      {
        institutionId,
        academicYearId: year.id,
        name: 'Semestre 2',
        type: 'semester',
        startDate: day('2027-02-16'),
        endDate: day('2027-07-31'),
        sortOrder: 2,
      },
    ],
  });
  await prisma.institutionSignatory.create({
    data: {
      institutionId,
      fullName: `${demo.firstName} ${demo.lastName}`,
      title: 'Le Directeur général',
    },
  });
  console.log(`${demo.name} : campus, départements, salles, année 2026-2027 et signataire créés.`);
}

/** Proposition de règles d'évaluation d'IUP-Santé : seuils à 10, éliminatoire 6, plancher 7, dettes à 75 %. */
const IUP_SANTE_PROPOSAL = {
  ...GRADING_PRESETS.lmd_compensation.config,
  missingAssessment: 'incomplete',
  subject: { passMark: 10, eliminatoryMark: 6 },
  unit: { average: 'credits', passMark: 10, compensation: true },
  period: { average: 'credits', passMark: 10, compensation: true, compensationFloor: 7 },
  year: { passMark: 10, compensation: true, conditionalCreditsPercent: 75 },
  retake: { policy: 'best', cap: null },
};

/** Structure académique de démonstration (module 04), créée seulement si l'établissement n'a aucun diplôme. */
async function seedAcademics(
  prisma: PrismaClient,
  institutionId: string,
  demo: (typeof DEMO_INSTITUTIONS)[number],
): Promise<void> {
  if ((await prisma.degree.count({ where: { institutionId } })) > 0) return;
  const year = await prisma.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  const department = await prisma.department.findFirst({ where: { institutionId, code: 'INFO' } });
  const campus = await prisma.campus.findFirst({ where: { institutionId, isMain: true } });
  if (!year) return;

  const degree = await prisma.degree.create({
    data: {
      institutionId,
      code: 'LIC',
      name: 'Licence',
      cycle: 'Premier cycle',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    },
  });
  const program = await prisma.program.create({
    data: {
      institutionId,
      degreeId: degree.id,
      departmentId: department?.id ?? null,
      code: 'GL',
      name: 'Licence Génie logiciel',
      type: 'university',
    },
  });
  const levels = await Promise.all(
    [1, 2, 3].map((rank) =>
      prisma.level.create({
        data: {
          institutionId,
          programId: program.id,
          code: `L${rank}`,
          name: `Licence ${rank}`,
          rank,
        },
      }),
    ),
  );
  const catalog = [
    {
      code: 'ALG1',
      name: 'Algorithmique 1',
      hours: 60,
      coef: 3,
      credits: 6,
      types: ['lecture', 'tutorial'],
    },
    {
      code: 'PRG1',
      name: 'Programmation C',
      hours: 60,
      coef: 3,
      credits: 6,
      types: ['lecture', 'practical'],
    },
    {
      code: 'MATH1',
      name: 'Analyse 1',
      hours: 45,
      coef: 2,
      credits: 5,
      types: ['lecture', 'tutorial'],
    },
    {
      code: 'ALGB1',
      name: 'Algèbre 1',
      hours: 45,
      coef: 2,
      credits: 5,
      types: ['lecture', 'tutorial'],
    },
    { code: 'ANG1', name: 'Anglais 1', hours: 30, coef: 1, credits: 4, types: ['tutorial'] },
    {
      code: 'TEC1',
      name: 'Techniques d’expression',
      hours: 30,
      coef: 1,
      credits: 4,
      types: ['tutorial'],
    },
    {
      code: 'ALG2',
      name: 'Algorithmique 2',
      hours: 60,
      coef: 3,
      credits: 6,
      types: ['lecture', 'tutorial'],
    },
    {
      code: 'BDD1',
      name: 'Bases de données',
      hours: 60,
      coef: 3,
      credits: 6,
      types: ['lecture', 'practical'],
    },
    {
      code: 'SYS1',
      name: 'Systèmes d’exploitation',
      hours: 45,
      coef: 2,
      credits: 5,
      types: ['lecture', 'practical'],
    },
    {
      code: 'PROB1',
      name: 'Probabilités',
      hours: 45,
      coef: 2,
      credits: 5,
      types: ['lecture', 'tutorial'],
    },
    { code: 'ANG2', name: 'Anglais 2', hours: 30, coef: 1, credits: 4, types: ['tutorial'] },
    {
      code: 'ECO1',
      name: 'Économie d’entreprise',
      hours: 30,
      coef: 1,
      credits: 4,
      types: ['lecture'],
    },
  ] as const;
  type Item = { hours: number; types: readonly string[] };
  /** Volume horaire réparti entre les types de cours (entiers, le premier type reçoit le reste). */
  const split = (c: Item, type: string): number => {
    const i = c.types.indexOf(type);
    if (i < 0) return 0;
    const share = Math.floor(c.hours / c.types.length);
    return i === 0 ? c.hours - share * (c.types.length - 1) : share;
  };
  const subjects = new Map<string, { id: string; c: (typeof catalog)[number] }>();
  for (const c of catalog) {
    const row = await prisma.subject.create({
      data: {
        institutionId,
        code: c.code,
        name: c.name,
        courseTypes: [...c.types],
        defaultHours: c.hours,
        defaultCoefficient: c.coef,
        defaultCredits: c.credits,
      },
    });
    subjects.set(c.code, { id: row.id, c });
  }

  const curriculum = await prisma.curriculum.create({
    data: { institutionId, programId: program.id, academicYearId: year.id },
  });
  const l1 = levels[0]!;
  const units = [
    { period: 1, code: 'UE11', name: 'Informatique fondamentale 1', subjects: ['ALG1', 'PRG1'] },
    { period: 1, code: 'UE12', name: 'Mathématiques 1', subjects: ['MATH1', 'ALGB1'] },
    { period: 1, code: 'UE13', name: 'Langues et communication 1', subjects: ['ANG1', 'TEC1'] },
    { period: 2, code: 'UE21', name: 'Informatique fondamentale 2', subjects: ['ALG2', 'BDD1'] },
    { period: 2, code: 'UE22', name: 'Systèmes et mathématiques', subjects: ['SYS1', 'PROB1'] },
    { period: 2, code: 'UE23', name: 'Langues et entreprise', subjects: ['ANG2', 'ECO1'] },
  ];
  for (const [i, u] of units.entries()) {
    const lines = u.subjects.map((code) => subjects.get(code)!);
    const unit = await prisma.teachingUnit.create({
      data: {
        institutionId,
        curriculumId: curriculum.id,
        levelId: l1.id,
        periodIndex: u.period,
        code: u.code,
        name: u.name,
        credits: lines.reduce((sum, l) => sum + l.c.credits, 0),
        sortOrder: i,
      },
    });
    for (const [j, { id, c }] of lines.entries()) {
      await prisma.curriculumSubject.create({
        data: {
          institutionId,
          curriculumId: curriculum.id,
          teachingUnitId: unit.id,
          subjectId: id,
          code: c.code,
          name: c.name,
          coefficient: c.coef,
          credits: c.credits,
          lectureHours: split(c, 'lecture'),
          tutorialHours: split(c, 'tutorial'),
          practicalHours: split(c, 'practical'),
          courseTypes: [...c.types],
          sortOrder: j,
        },
      });
    }
  }
  await prisma.academicClass.create({
    data: {
      institutionId,
      academicYearId: year.id,
      programId: program.id,
      levelId: l1.id,
      campusId: campus?.id ?? null,
      code: 'GL-L1-A',
      name: 'GL L1 groupe A',
      capacity: 40,
    },
  });
  // Institut A (aux couleurs d'IUP-Santé) reçoit la proposition de règlement soumise à la direction des études ;
  // Institut B garde le modèle « LMD avec compensation ».
  const preset = GRADING_PRESETS.lmd_compensation;
  const rule =
    demo.slug === 'institut-a'
      ? {
          name: 'Proposition IUP-Santé (à valider)',
          config: IUP_SANTE_PROPOSAL,
          changeNote: 'Proposition de règlement soumise à la direction des études.',
        }
      : {
          name: preset.label,
          config: preset.config,
          changeNote: 'Règle de démonstration (seed de développement).',
        };
  await prisma.gradingRule.create({
    data: {
      institutionId,
      scope: 'institution',
      name: rule.name,
      version: 1,
      config: rule.config as unknown as Prisma.InputJsonValue,
      changeNote: rule.changeNote,
    },
  });
  console.log(
    `${demo.name} : licence, formation GL (L1 à L3), 12 matières, maquette L1, classe et règle créées.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
