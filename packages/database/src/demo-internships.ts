/* eslint-disable no-console -- script en ligne de commande : il affiche ce qu’il crée. */
/**
 * Stages de démonstration (modules 21 et 20, D-90) : trois terrains de stage FICTIFS (noms inventés, aucun
 * établissement réel), leurs services et encadreurs, des référentiels de compétences proposés, des stages en cours
 * avec présences, carnets remplis (actes validés ou en attente, niveaux d'acquisition) et un plan de rotations à
 * venir. Le compte prof@… devient encadreur : il voit ses stagiaires. Ajouté une seule fois (repère : partenaire
 * « Hôpital Principal de Démo »).
 */
import type { Prisma } from '@prisma/client';

type Db = Prisma.TransactionClient;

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

const day = (offset: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  return d;
};

const act = (name: string, mode: 'observe' | 'perform', target: number) => ({ name, mode, target });
/** Propositions de référentiels (les mêmes que dans l'écran « Référentiels »), à valider par l'école. */
const FRAMEWORKS: Record<
  string,
  Array<{ code: string; name: string; acts: ReturnType<typeof act>[] }>
> = {
  SI: [
    {
      code: 'C1',
      name: 'Évaluer l’état de santé et les besoins de la personne',
      acts: [
        act('Recueil de données à l’admission', 'perform', 3),
        act('Prise des constantes', 'perform', 10),
        act('Transmissions écrites et orales', 'perform', 5),
      ],
    },
    {
      code: 'C2',
      name: 'Réaliser les soins sur prescription',
      acts: [
        act('Injection intramusculaire ou sous-cutanée', 'perform', 5),
        act('Pose de voie veineuse périphérique', 'perform', 3),
        act('Pansement simple', 'perform', 5),
      ],
    },
    {
      code: 'C3',
      name: 'Appliquer l’hygiène et la prévention des infections',
      acts: [
        act('Lavage et friction hydro-alcoolique des mains', 'perform', 10),
        act('Gestion des déchets d’activités de soins', 'perform', 3),
      ],
    },
  ],
  SF: [
    {
      code: 'C1',
      name: 'Assurer le suivi prénatal',
      acts: [
        act('Consultation prénatale', 'perform', 5),
        act('Mesure de la hauteur utérine', 'perform', 5),
        act('Auscultation des bruits du cœur fœtal', 'perform', 5),
      ],
    },
    {
      code: 'C2',
      name: 'Surveiller le travail et l’accouchement',
      acts: [
        act('Tenue du partogramme', 'perform', 3),
        act('Accouchement eutocique', 'observe', 3),
      ],
    },
    {
      code: 'C3',
      name: 'Prendre en charge le nouveau-né',
      acts: [
        act('Examen du nouveau-né', 'perform', 3),
        act('Soins immédiats au nouveau-né', 'perform', 3),
      ],
    },
  ],
  BM: [
    {
      code: 'C1',
      name: 'Réaliser les prélèvements',
      acts: [
        act('Prélèvement veineux', 'perform', 10),
        act('Identification et étiquetage des échantillons', 'perform', 10),
      ],
    },
    {
      code: 'C2',
      name: 'Réaliser les analyses courantes',
      acts: [act('Numération formule sanguine', 'perform', 5), act('Glycémie', 'perform', 5)],
    },
  ],
};

const SITES = [
  {
    name: 'Hôpital Principal de Démo',
    kind: 'hospital',
    city: 'Dakar',
    units: [
      ['Maternité', 4],
      ['Pédiatrie', 4],
      ['Médecine interne', 5],
      ['Urgences', 3],
    ] as const,
    supervisors: [
      ['Aminata', 'Diallo', 'Sage-femme major'],
      ['Ibrahima', 'Ndoye', 'Infirmier major'],
    ] as const,
  },
  {
    name: 'Centre de santé Liberté (démo)',
    kind: 'health_center',
    city: 'Dakar',
    units: [
      ['Consultations prénatales', 3],
      ['Soins infirmiers', 4],
    ] as const,
    supervisors: [['Mariama', 'Sarr', 'Sage-femme d’État']] as const,
  },
  {
    name: 'Clinique Les Palmiers (démo)',
    kind: 'hospital',
    city: 'Thiès',
    units: [
      ['Laboratoire', 4],
      ['Chirurgie', 3],
    ] as const,
    supervisors: [
      ['Cheikh', 'Fall', 'Biologiste'],
      ['Rokhaya', 'Mbaye', 'Infirmière de bloc'],
    ] as const,
  },
];

export async function seedDemoInternships(db: Db, institutionId: string): Promise<boolean> {
  if (await db.partnerOrganization.findFirst({ where: { institutionId, name: SITES[0]!.name } })) {
    return false;
  }
  const year = await db.academicYear.findFirst({ where: { institutionId, isCurrent: true } });
  if (!year) return false;
  const rnd = random(20261213);
  const prof = await db.user.findFirst({
    where: { email: { startsWith: 'prof@' }, memberships: { some: { institutionId } } },
  });

  // ─── Terrains, services, encadreurs ───
  const units: Array<{ id: string; organizationId: string; name: string; capacity: number }> = [];
  const supervisors: Array<{ id: string; organizationId: string }> = [];
  for (const site of SITES) {
    const org = await db.partnerOrganization.create({
      data: {
        institutionId,
        name: site.name,
        kind: site.kind,
        city: site.city,
        contactName: `${site.supervisors[0]![0]} ${site.supervisors[0]![1]}`,
        agreementStart: day(-200),
        agreementEnd: day(530),
        notes: 'Terrain de stage fictif (établissement de démonstration).',
      },
    });
    for (const [name, capacity] of site.units) {
      const u = await db.careUnit.create({
        data: { institutionId, organizationId: org.id, name, capacity },
      });
      units.push({ id: u.id, organizationId: org.id, name, capacity });
    }
    for (const [first, last, title] of site.supervisors) {
      const s = await db.internshipSupervisor.create({
        data: { institutionId, organizationId: org.id, firstName: first, lastName: last, title },
      });
      supervisors.push({ id: s.id, organizationId: org.id });
    }
  }
  // Le compte prof@… encadre à l'Hôpital Principal : il voit ses stagiaires dans son espace.
  if (prof && supervisors[0]) {
    await db.internshipSupervisor.update({
      where: { id: supervisors[0].id },
      data: { userId: prof.id },
    });
  }

  // ─── Référentiels proposés ───
  const frameworks = new Map<
    string,
    Map<string, Array<{ id: string; target: number; mode: string }>>
  >();
  for (const [code, competencies] of Object.entries(FRAMEWORKS)) {
    const program = await db.program.findFirst({ where: { institutionId, code, deletedAt: null } });
    if (!program) continue;
    const fw = await db.competencyFramework.create({
      data: { institutionId, programId: program.id, name: `Carnet de stage ${code} (proposition)` },
    });
    const byComp = new Map<string, Array<{ id: string; target: number; mode: string }>>();
    for (const [i, c] of competencies.entries()) {
      const comp = await db.competency.create({
        data: { institutionId, frameworkId: fw.id, code: c.code, name: c.name, sortOrder: i },
      });
      const acts = [];
      for (const [j, a] of c.acts.entries()) {
        const row = await db.clinicalAct.create({
          data: {
            institutionId,
            competencyId: comp.id,
            name: a.name,
            mode: a.mode,
            targetCount: a.target,
            sortOrder: j,
          },
        });
        acts.push({ id: row.id, target: a.target, mode: a.mode });
      }
      byComp.set(comp.id, acts);
    }
    frameworks.set(program.id, byComp);
  }

  // ─── Stages en cours (L2 SI, SF, BM) avec présences et carnet ───
  const load = new Map<string, number>();
  const unitFor = (prefer: string[]) => {
    for (const name of prefer) {
      const u = units.find((x) => x.name === name && (load.get(x.id) ?? 0) < x.capacity);
      if (u) {
        load.set(u.id, (load.get(u.id) ?? 0) + 1);
        return u;
      }
    }
    return null;
  };
  const PREFS: Record<string, string[]> = {
    SI: ['Médecine interne', 'Urgences', 'Pédiatrie', 'Soins infirmiers', 'Chirurgie'],
    SF: ['Maternité', 'Consultations prénatales'],
    BM: ['Laboratoire'],
  };
  let internships = 0;
  let entries = 0;
  for (const code of ['SI', 'SF', 'BM']) {
    const klass = await db.academicClass.findFirst({
      where: { institutionId, code: `${code}-L2-A`, academicYearId: year.id, deletedAt: null },
    });
    if (!klass) continue;
    const roster = await db.studentEnrollment.findMany({
      where: {
        classId: klass.id,
        status: 'active',
        student: { deletedAt: null, status: 'active' },
      },
      select: { studentId: true },
      take: 8,
    });
    const byComp = frameworks.get(klass.programId);
    for (const { studentId } of roster) {
      const unit = unitFor(PREFS[code]!);
      if (!unit) continue;
      const supervisor = supervisors.find((s) => s.organizationId === unit.organizationId);
      const start = day(-21);
      const internship = await db.internship.create({
        data: {
          institutionId,
          studentId,
          organizationId: unit.organizationId,
          careUnitId: unit.id,
          supervisorId: supervisor?.id ?? null,
          title: `Stage clinique — ${unit.name}`,
          objectives:
            'Mettre en pratique les compétences du semestre sous la supervision de l’encadreur.',
          startDate: start,
          endDate: day(35),
          status: 'ongoing',
        },
      });
      internships++;
      // Présences des jours ouvrés écoulés.
      for (let d = -21; d < 0; d++) {
        const date = day(d);
        if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
        const r = rnd();
        await db.internshipAttendance.create({
          data: {
            institutionId,
            internshipId: internship.id,
            date,
            status: r < 0.9 ? 'present' : r < 0.95 ? 'late' : 'absent',
            recordedById: prof?.id ?? null,
          },
        });
      }
      // Carnet : actes validés (et quelques-uns en attente), niveau d'acquisition.
      for (const [competencyId, acts] of byComp ?? []) {
        for (const a of acts) {
          const done = Math.floor(rnd() * (a.target + 1));
          if (done > 0) {
            await db.logbookEntry.create({
              data: {
                institutionId,
                internshipId: internship.id,
                studentId,
                actId: a.id,
                date: day(-Math.ceil(rnd() * 18) - 1),
                mode: a.mode === 'observe' ? 'observed' : 'performed',
                count: done,
                status: 'validated',
                reviewedById: prof?.id ?? null,
                reviewedAt: day(-1),
              },
            });
            entries++;
          }
          if (rnd() < 0.3) {
            await db.logbookEntry.create({
              data: {
                institutionId,
                internshipId: internship.id,
                studentId,
                actId: a.id,
                date: day(-1),
                mode: a.mode === 'observe' ? 'observed' : 'performed',
                count: 1,
                note: 'Réalisé sous supervision.',
              },
            });
            entries++;
          }
        }
        const r = rnd();
        await db.competencyEvaluation.create({
          data: {
            institutionId,
            internshipId: internship.id,
            competencyId,
            level: r < 0.45 ? 'acquired' : r < 0.85 ? 'in_progress' : 'not_acquired',
            evaluatedById: prof?.id ?? null,
          },
        });
      }
    }
  }

  // ─── Plan de rotations à venir (SI L1), brouillon : la répartition se propose depuis l'écran ───
  const siL1 = await db.academicClass.findFirst({
    where: { institutionId, code: 'SI-L1-A', academicYearId: year.id, deletedAt: null },
  });
  if (siL1) {
    await db.rotationPlan.create({
      data: {
        institutionId,
        classId: siL1.id,
        title: 'Rotations du semestre 2',
        periods: [1, 2, 3].map((i) => ({
          index: i,
          startDate: day(60 + (i - 1) * 21)
            .toISOString()
            .slice(0, 10),
          endDate: day(60 + (i - 1) * 21 + 18)
            .toISOString()
            .slice(0, 10),
        })),
        careUnitIds: units
          .filter((u) =>
            ['Médecine interne', 'Pédiatrie', 'Urgences', 'Soins infirmiers', 'Chirurgie'].includes(
              u.name,
            ),
          )
          .map((u) => u.id),
      },
    });
  }

  console.log(
    `Stages de démonstration : ${SITES.length} terrains fictifs, ${units.length} services, ${supervisors.length} encadreurs, ` +
      `${internships} stages en cours, ${entries} actes au carnet, 1 plan de rotations à répartir.`,
  );
  return true;
}
