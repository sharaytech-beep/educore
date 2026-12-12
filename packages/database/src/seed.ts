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
import { PrismaClient } from '@prisma/client';
import { seedDemoData, type DemoProfile } from './demo-data';
import { hashPassword } from './passwords';
import { provisionDefaultRoles, syncModuleCatalog, syncPermissionCatalog } from './provisioning';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} est obligatoire pour le seed (voir .env.example).`);
  return value;
}

const DEMO_INSTITUTIONS: Array<DemoProfile & { director: string }> = [
  {
    name: 'Institut A',
    slug: 'institut-a',
    director: 'directeur@institut-a.test',
    domain: 'institut-a.test',
    applicationFee: 10000n,
    iupProposal: true,
    firstName: 'Awa',
    lastName: 'Diop',
    city: 'Dakar',
    campusCode: 'DKR',
  },
  {
    name: 'Institut B',
    slug: 'institut-b',
    director: 'directeur@institut-b.test',
    domain: 'institut-b.test',
    applicationFee: 0n,
    iupProposal: false,
    firstName: 'Moussa',
    lastName: 'Ndiaye',
    city: 'Thiès',
    campusCode: 'THS',
  },
];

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
      await seedDemoData(prisma, institution.id, demo, demoHash, roleIds);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
