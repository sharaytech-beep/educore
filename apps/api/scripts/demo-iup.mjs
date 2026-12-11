#!/usr/bin/env node
/**
 * Démonstration du format IUP-Santé (développement uniquement) : crée, par l'API et donc avec toutes les règles
 * métier, une formation « Licence en sciences infirmières et obstétricales », sa maquette de 3e année (S5, S6),
 * la règle « examen d'UE » (EF 40 % par élément constitutif, ES 60 % par UE), une classe de 8 étudiants, les notes
 * saisies par l'enseignant et validées par la direction, puis les délibérations S5, S6 et annuelle jusqu'à la
 * publication. Les relevés et attestations se téléchargent ensuite depuis Délibérations. Enfin, une grille
 * tarifaire de démonstration (montants fictifs), les factures de la classe et deux remises (module 14).
 *
 * Prérequis : seed de développement (`pnpm db:seed`), API et site lancés.
 * Usage : node apps/api/scripts/demo-iup.mjs [http://localhost:3000]
 * Variables : DEMO_DIRECTOR_EMAIL, DEMO_TEACHER_EMAIL, SEED_DEMO_PASSWORD (défaut : comptes du seed).
 */
const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const DIRECTOR = process.env.DEMO_DIRECTOR_EMAIL ?? 'directeur@institut-a.test';
const TEACHER = process.env.DEMO_TEACHER_EMAIL ?? DIRECTOR.replace('directeur@', 'prof@');
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'Demo-Dev-2026!';

class Session {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }
  async call(method, path, body) {
    const res = await fetch(`${BASE}/api/v1${path}`, {
      method,
      headers: {
        Origin: BASE,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    const json =
      text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
    if (!res.ok) {
      const err = new Error(
        `${this.name} ${method} ${path} → ${res.status} ${JSON.stringify(json?.error ?? json)}`,
      );
      err.status = res.status;
      err.body = json;
      throw err;
    }
    return json;
  }
  get = (p) => this.call('GET', p);
  post = (p, b = {}) => this.call('POST', p, b);
  put = (p, b) => this.call('PUT', p, b);
  patch = (p, b) => this.call('PATCH', p, b);
  async login(email) {
    const r = await this.post('/auth/login', { email, password: PASSWORD });
    if (r.state && r.state !== 'active') {
      throw new Error(`${email} : connexion incomplète (${r.state}). Utilisez un compte sans MFA.`);
    }
    return this;
  }
}

// ─── Maquette : S5 et S6 de la 3e année (30 crédits chacun) ───
const CURRICULUM = [
  {
    period: 5,
    units: [
      [
        'SIO351',
        'Soins infirmiers en médecine et chirurgie',
        10,
        [
          ['SIO3511', 'Soins en médecine', 2, 5],
          ['SIO3512', 'Soins en chirurgie', 2, 5],
        ],
      ],
      [
        'SIO352',
        'Santé de la mère et de l’enfant',
        8,
        [
          ['SIO3521', 'Soins en pédiatrie', 1, 4],
          ['SIO3522', 'Soins en maternité', 1, 4],
        ],
      ],
      [
        'SIO353',
        'Santé publique et épidémiologie',
        6,
        [
          ['SIO3531', 'Épidémiologie', 1, 3],
          ['SIO3532', 'Programmes nationaux de santé', 1, 3],
        ],
      ],
      [
        'SIO354',
        'Législation et gestion des services de soins',
        6,
        [
          ['SIO3541', 'Législation sanitaire', 1, 3],
          ['SIO3542', 'Gestion d’une unité de soins', 1, 3],
        ],
      ],
    ],
  },
  {
    period: 6,
    units: [
      [
        'SIO361',
        'Soins d’urgence et de réanimation',
        10,
        [
          ['SIO3611', 'Urgences médico-chirurgicales', 2, 5],
          ['SIO3612', 'Réanimation', 2, 5],
        ],
      ],
      [
        'SIO362',
        'Santé mentale et psychiatrie',
        6,
        [
          ['SIO3621', 'Psychiatrie', 1, 3],
          ['SIO3622', 'Relation d’aide', 1, 3],
        ],
      ],
      [
        'SIO363',
        'Méthodologie de la recherche',
        6,
        [
          ['SIO3631', 'Méthodes de recherche', 1, 3],
          ['SIO3632', 'Biostatistiques', 1, 3],
        ],
      ],
      ['SIO364', 'Mémoire de fin d’études', 8, [['SIO3641', 'Mémoire', 1, 8]]],
    ],
  },
];

// ─── Étudiants : profil de notes (décalage par rapport à une base de 12) ───
const STUDENTS = [
  ['DIALLO', 'Khadidiatou', 'F', '2003-12-04', 'Nioro du Rip (Sénégal)', 2.5],
  ['NDIAYE', 'Mame Diarra', 'F', '2002-05-17', 'Dakar (Sénégal)', 4.5],
  ['SARR', 'Ousmane', 'M', '2001-09-02', 'Kaolack (Sénégal)', 0.5],
  ['FAYE', 'Aïssatou', 'F', '2003-03-21', 'Fatick (Sénégal)', 1.2],
  ['GUEYE', 'Babacar', 'M', '2002-11-30', 'Thiès (Sénégal)', -1.6],
  ['MBENGUE', 'Fatou', 'F', '2003-07-08', 'Saint-Louis (Sénégal)', -0.4],
  ['CISSÉ', 'Lamine', 'M', '2001-01-15', 'Ziguinchor (Sénégal)', -3.8],
  ['DIOUF', 'Ndèye Astou', 'F', '2002-08-26', 'Mbour (Sénégal)', 3.3],
];

/** Note déterministe sur 20, au quart de point, bornée. */
function mark(shift, seed) {
  const wobble = ((seed * 7919) % 13) / 4 - 1.5;
  return Math.max(3, Math.min(19.5, Math.round((12 + shift + wobble) * 4) / 4));
}

const log = (m) => console.log(`• ${m}`);

async function main() {
  const dg = await new Session('direction').login(DIRECTOR);
  const prof = await new Session('enseignant').login(TEACHER);
  log(`Connecté : ${DIRECTOR} et ${TEACHER}`);

  const existing = await dg.get('/programs?q=LSIO&pageSize=50');
  if ((existing.data ?? []).some((p) => p.code === 'LSIO')) {
    console.log(
      'La démonstration IUP existe déjà (formation LSIO) : seule la partie finances est complétée.',
    );
    await finances(dg);
    return;
  }

  const years = await dg.get('/academic-years/options');
  const yearId = years.selected?.id;
  if (!yearId) throw new Error('Aucune année académique courante.');
  const scales = await dg.get('/grade-scales');
  const scale = scales.find((s) => s.label === '/20');
  if (!scale) throw new Error('Barème /20 introuvable (lancez pnpm db:seed).');

  // Formation, niveau, option, classe.
  const degrees = await dg.get('/degrees?pageSize=100');
  const degree =
    (degrees.data ?? []).find((d) => d.code === 'LIC' && d.system === 'lmd') ??
    (await dg.post('/degrees', {
      code: 'LICS',
      name: 'Licence',
      system: 'lmd',
      periodKind: 'semester',
      periodsPerLevel: 2,
    }));
  const program = await dg.post('/programs', {
    degreeId: degree.id,
    code: 'LSIO',
    name: 'Licence en sciences infirmières et obstétricales',
    type: 'professional',
  });
  const level = await dg.post(`/programs/${program.id}/levels`, {
    code: 'L3',
    name: 'Licence 3',
    rank: 3,
  });
  const spec = await dg.post(`/programs/${program.id}/specializations`, {
    code: 'I',
    name: 'Infirmier',
  });
  const klass = await dg.post('/classes', {
    academicYearId: yearId,
    programId: program.id,
    levelId: level.id,
    specializationId: spec.id,
    code: 'LSIO3-I',
    name: 'LSIO 3 — Infirmier',
  });
  log(`Classe ${klass.name} (${degree.name})`);

  // Maquette (UE et éléments constitutifs avec coefficients et crédits).
  const cur = await dg.post('/curricula', { programId: program.id, academicYearId: yearId });
  const units = [];
  const ecs = [];
  for (const p of CURRICULUM) {
    for (const [code, name, credits, subjects] of p.units) {
      const unit = await dg.post(`/curricula/${cur.id}/units`, {
        levelId: level.id,
        // Les semestres 5 et 6 sont les périodes 1 et 2 de la 3e année.
        periodIndex: p.period - 4,
        code,
        name,
        credits,
      });
      units.push({ ...unit, code });
      for (const [scode, sname, coefficient, scredits] of subjects) {
        const subject = await dg.post('/subjects', {
          code: scode,
          name: sname,
          courseTypes: ['lecture'],
        });
        await dg.post(`/teaching-units/${unit.id}/subjects`, {
          subjectId: subject.id,
          coefficient: String(coefficient),
          credits: scredits,
          lectureHours: 20 * scredits,
        });
        ecs.push({ id: subject.id, code: scode, unitId: unit.id });
      }
    }
  }
  log(`Maquette : ${units.length} UE, ${ecs.length} éléments constitutifs, 60 crédits`);

  // Règle IUP-Santé : examen d'UE, compensation, 2e session par UE.
  const presets = await dg.get('/grading-rules/presets');
  const base = (Array.isArray(presets) ? presets : (presets.data ?? [])).find(
    (p) => p.key === 'lmd_unit_exam',
  );
  if (!base) throw new Error('Préréglage « examen d’UE » introuvable.');
  await dg.post('/grading-rules', {
    scope: 'program',
    programId: program.id,
    name: 'IUP-Santé — EF 40 % par EC, ES 60 % par UE',
    config: {
      ...base.config,
      missingAssessment: 'incomplete',
      subject: { passMark: 10, eliminatoryMark: null },
      unit: { ...base.config.unit, passMark: 10, compensation: true },
      period: { ...base.config.period, passMark: 10, compensation: true },
      year: { ...base.config.year, passMark: 10, compensation: true },
    },
  });
  log('Règle de calcul : EF 40 % (par EC) + ES 60 % (par UE), 2e session par UE');

  // Enseignant : affecté à tous les EC et responsable de toutes les UE.
  const teachers = await dg.get(`/teachers?q=${encodeURIComponent(TEACHER)}&pageSize=10`);
  const teacher = (teachers.data ?? [])[0];
  if (!teacher) throw new Error(`Enseignant ${TEACHER} introuvable.`);
  for (const ec of ecs) {
    await dg.post('/teaching-assignments', {
      teacherId: teacher.id,
      classId: klass.id,
      subjectId: ec.id,
      courseType: 'lecture',
      plannedHours: 20,
    });
  }
  for (const u of units) {
    await dg.put('/unit-responsibles', {
      classId: klass.id,
      teachingUnitId: u.id,
      teacherId: teacher.id,
    });
  }
  log('Enseignant affecté aux EC et responsable des UE');

  // Étudiants.
  const students = [];
  for (const [lastName, firstName, sex, birthDate, birthPlace, shift] of STUDENTS) {
    const s = await dg.post('/students', {
      student: { lastName, firstName, sex, birthDate, birthPlace, nationality: 'Sénégalaise' },
      enrollment: {
        academicYearId: yearId,
        programId: program.id,
        levelId: level.id,
        classId: klass.id,
      },
      confirmDuplicate: true,
    });
    students.push({ id: s.id, shift, name: `${firstName} ${lastName}` });
  }
  log(`${students.length} étudiants inscrits`);

  // Notes : EF par EC, ES par UE ; saisies par l'enseignant, validées par la direction.
  let seed = 1;
  async function graded(target, component, title, marks) {
    const a = await prof.post('/assessments', {
      classId: klass.id,
      ...target,
      component,
      type: component === 'ef' ? 'continuous' : 'exam',
      title,
      gradeScaleId: scale.id,
      coefficient: '1',
    });
    await prof.post(`/assessments/${a.id}/open`);
    await prof.put(`/assessments/${a.id}/grades`, {
      entries: students.map((s, i) => ({
        studentId: s.id,
        state: 'graded',
        value: String(marks(s, i)),
      })),
    });
    await prof.post(`/assessments/${a.id}/close`);
    await dg.post(`/assessments/${a.id}/validate`);
  }
  for (const ec of ecs)
    await graded({ subjectId: ec.id }, 'ef', `EF ${ec.code}`, (s) => mark(s.shift, seed++));
  for (const u of units)
    await graded({ teachingUnitId: u.id }, 'es', `ES ${u.code}`, (s) =>
      mark(s.shift - 0.5, seed++),
    );
  log(`Notes saisies et validées : ${ecs.length} EF et ${units.length} ES`);

  // Réglages : jury et modèle de relevé IUP (s'ils n'ont jamais été modifiés, les valeurs par défaut conviennent).
  const meetingAt = new Date();
  meetingAt.setUTCHours(9, 0, 0, 0);
  const jury = {
    meetingAt: meetingAt.toISOString(),
    location: 'Salle du conseil',
    members: [
      { name: 'Pr Awa Diop', role: 'president' },
      { name: 'Dr Ousmane Sy', role: 'member', teacherId: teacher.id },
      { name: 'Mme Fatou Kane', role: 'secretary' },
    ],
  };

  async function deliberate(body, label) {
    let d = await dg.post('/deliberations', { classId: klass.id, ...body });
    for (const step of ['verification', 'entry_closed', 'computed']) {
      d = await dg.post(`/deliberations/${d.id}/advance`);
      if (d.status !== step)
        throw new Error(`${label} : étape ${step} non atteinte (${d.status}).`);
    }
    await dg.put(`/deliberations/${d.id}/jury`, jury);
    await dg.post(`/deliberations/${d.id}/advance`); // préparée
    await dg.post(`/deliberations/${d.id}/advance`); // réunion du jury
    const sheet = await dg.get(`/deliberations/${d.id}/sheet`);
    for (const r of sheet.results) {
      const appreciation =
        r.average >= 15
          ? 'Félicitations'
          : r.average >= 13
            ? 'Encouragements'
            : r.average < 10
              ? 'Avertissement'
              : null;
      await dg.patch(`/deliberation-results/${r.id}`, {
        decision: r.proposedDecision === 'pending' ? 'adjourned' : r.proposedDecision,
        reason: r.proposedDecision === 'pending' ? 'Résultats incomplets' : null,
        appreciation,
      });
    }
    await dg.post(`/deliberations/${d.id}/advance`); // décisions
    await dg.post(`/deliberations/${d.id}/validate`);
    await dg.post(`/deliberations/${d.id}/publish`);
    const counts = sheet.results.reduce(
      (m, r) => ((m[r.proposedDecision] = (m[r.proposedDecision] ?? 0) + 1), m),
      {},
    );
    log(
      `${label} : validée et publiée (${Object.entries(counts)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')})`,
    );
    return d;
  }
  await deliberate(
    { kind: 'period', periodIndex: 1, session: 'normal', title: 'Semestre 5 — session normale' },
    'Semestre 5',
  );
  await deliberate(
    { kind: 'period', periodIndex: 2, session: 'normal', title: 'Semestre 6 — session normale' },
    'Semestre 6',
  );
  const year = await deliberate(
    { kind: 'year', session: 'normal', title: 'Année — session normale' },
    'Délibération annuelle',
  );

  console.log(
    `\nTerminé. Ouvrez ${BASE}/deliberations/${year.id} (relevés, attestations des admis, PV).`,
  );
  console.log(`Réglages du modèle de relevé : ${BASE}/deliberations/reglages`);
  await finances(dg);
}

const day = (offset) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

/**
 * Finances (module 14) avec des montants FICTIFS, en attendant les tarifs d'IUP-Santé : une grille pour la LSIO 3
 * (dossier et inscription à la 1re échéance, scolarité en 3 tranches dont la première déjà échue), la facture de
 * chaque étudiant de la classe selon la grille, une réduction appliquée (sous le seuil) et une bourse en attente de
 * validation (au-delà du seuil). Ne refait rien si la grille de démonstration existe déjà.
 */
async function finances(dg) {
  const years = await dg.get('/academic-years/options');
  const yearId = years.selected?.id;
  const programs = await dg.get('/programs?q=LSIO&pageSize=50');
  const program = (programs.data ?? []).find((p) => p.code === 'LSIO');
  if (!yearId || !program) return;
  const name = 'LSIO 3 — tarif de démonstration (montants fictifs)';
  const grids = await dg.get(`/finance/fee-structures?academicYearId=${yearId}&pageSize=100`);
  if ((grids.data ?? []).some((g) => g.name === name)) {
    console.log('Finances : la grille de démonstration existe déjà. Rien à faire.');
    return;
  }
  const detail = await dg.get(`/programs/${program.id}`);
  const level = detail.levels.find((l) => l.code === 'L3');
  const types = Object.fromEntries((await dg.get('/finance/fee-types')).map((t) => [t.code, t.id]));
  const grid = await dg.post('/finance/fee-structures', {
    academicYearId: yearId,
    name,
    programId: program.id,
    levelId: level.id,
    items: [
      { feeTypeId: types.DOSSIER, label: 'Frais de dossier', amount: 25000, inInstallments: false },
      {
        feeTypeId: types.INSCRIPTION,
        label: 'Frais d’inscription',
        amount: 150000,
        inInstallments: false,
      },
      { feeTypeId: types.SCOLARITE, label: 'Frais de scolarité', amount: 1200000 },
    ],
    plans: [
      {
        name: '3 tranches',
        isDefault: true,
        steps: [
          { label: '1re tranche', dueDate: day(-10), share: 3334 },
          { label: '2e tranche', dueDate: day(75), share: 3333 },
          { label: '3e tranche', dueDate: day(165), share: 3333 },
        ],
      },
      {
        name: 'Paiement intégral',
        steps: [{ label: 'Paiement intégral', dueDate: day(20), share: 10000 }],
      },
    ],
  });
  log(`Grille « ${grid.name} » : ${grid.total.toLocaleString('fr-FR')} FCFA`);

  const list = await dg.get(`/students?programId=${program.id}&pageSize=100&sort=lastName`);
  const invoices = [];
  for (const s of list.data ?? []) {
    const student = await dg.get(`/students/${s.id}`);
    const enrollment = student.enrollments.find(
      (e) => e.status === 'active' && e.academicYearId === yearId && e.levelId === level.id,
    );
    if (!enrollment) continue;
    try {
      invoices.push(
        await dg.post('/invoices/from-structure', {
          enrollmentId: enrollment.id,
          structureId: grid.id,
        }),
      );
    } catch (error) {
      if (error.body?.error?.code !== 'ALREADY_INVOICED') throw error;
    }
  }
  log(`${invoices.length} facture(s) émise(s) selon la grille`);

  const [first, second] = invoices;
  if (first) {
    await dg.post('/discounts', {
      invoiceId: first.id,
      kind: 'reduction',
      mode: 'amount',
      amount: 50000,
      justification: 'Démonstration : fratrie inscrite dans l’établissement',
    });
    log(`Réduction de 50 000 FCFA appliquée (avoir) sur ${first.number}`);
  }
  if (second) {
    await dg.post('/discounts', {
      invoiceId: second.id,
      kind: 'scholarship',
      mode: 'percent',
      rate: 25,
      feeTypeId: types.SCOLARITE,
      label: 'Bourse d’excellence',
      justification: 'Démonstration : major de promotion en L2',
    });
    log(`Bourse de 25 % sur la scolarité en attente de validation (${second.number})`);
  }
  console.log(`Factures : ${BASE}/finances · remises à valider : ${BASE}/finances/remises`);
}

main().catch((error) => {
  console.error(`Échec : ${error.message}`);
  process.exit(1);
});
