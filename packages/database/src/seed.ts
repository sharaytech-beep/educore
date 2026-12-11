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
 *    périodes, un signataire.
 */
import { PrismaClient } from '@prisma/client';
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
    }
  } finally {
    await prisma.$disconnect();
  }
}

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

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

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
