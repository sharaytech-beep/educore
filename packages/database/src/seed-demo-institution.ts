/* eslint-disable no-console -- commande d'administration : elle affiche son résultat. */
/**
 * Crée l'établissement de DÉMONSTRATION « IUP-Santé — Démo » (D-86), y compris en production, rempli de données
 * fictives (campus, formation, classes, étudiants, enseignants, emploi du temps, présences, admissions, portails).
 * Le vrai établissement n'est jamais touché : tout est écrit dans un établissement séparé, dans une seule
 * transaction placée dans son contexte (RLS, compte applicatif).
 *
 *   node node_modules/@educore/database/dist/seed-demo-institution.js <e-mail d'un compte existant>
 *
 * - Le compte existant donné reçoit le rôle « Directeur général » de l'établissement de démonstration : il y passe
 *   avec le sélecteur d'établissement, avec son mot de passe et son code par e-mail habituels.
 * - Les comptes de démonstration (prof@, etudiant@, parent@, candidat@iup-demo.test) partagent un mot de passe
 *   aléatoire affiché UNE seule fois. Ce sont des profils non sensibles : pas de code par e-mail.
 * - Refuse si l'établissement de démonstration existe déjà.
 */
import { randomBytes } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { seedDemoData, type DemoProfile } from './demo-data';
import { hashPassword } from './passwords';
import { provisionDefaultRoles } from './provisioning';

const DEMO: Omit<DemoProfile, 'firstName' | 'lastName'> = {
  name: 'IUP-Santé — Démo',
  slug: 'iup-sante-demo',
  domain: 'iup-demo.test',
  city: 'Dakar',
  campusCode: 'DKR',
  applicationFee: 10000n,
  iupProposal: true,
};

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    throw new Error('Usage : seed-demo-institution.js <e-mail du compte qui dirigera la démo>');
  }

  const prisma = new PrismaClient();
  try {
    if (await prisma.institution.findUnique({ where: { slug: DEMO.slug } })) {
      throw new Error(
        `L'établissement de démonstration « ${DEMO.slug} » existe déjà. Rien n'a été modifié.`,
      );
    }
    const director = await prisma.user.findUnique({ where: { email } });
    if (!director || director.deletedAt) {
      throw new Error(`Aucun compte pour ${email}. Rien n'a été modifié.`);
    }
    const taken = await prisma.user.findFirst({
      where: { email: { endsWith: `@${DEMO.domain}` } },
      select: { email: true },
    });
    if (taken) throw new Error(`Le compte ${taken.email} existe déjà. Rien n'a été modifié.`);

    const password = `${randomBytes(9).toString('base64url')}7a`;
    const demoHash = await hashPassword(password);

    await prisma.$transaction(
      async (tx) => {
        const institution = await tx.institution.create({
          data: { name: DEMO.name, slug: DEMO.slug },
        });
        // Contexte de l'établissement pour la RLS (valable jusqu'à la fin de la transaction).
        await tx.$executeRaw(
          Prisma.sql`SELECT set_config('app.current_institution_id', ${institution.id}, true)`,
        );
        const roleIds = await provisionDefaultRoles(tx, institution.id);
        const roleId = roleIds.institution_admin;
        if (!roleId) throw new Error('Rôle « Directeur général » introuvable.');
        await tx.userInstitution.create({
          data: { institutionId: institution.id, userId: director.id, status: 'active' },
        });
        await tx.userRole.create({
          data: {
            institutionId: institution.id,
            userId: director.id,
            roleId,
            scopeType: 'institution',
          },
        });
        await seedDemoData(
          tx,
          institution.id,
          { ...DEMO, firstName: director.firstName, lastName: director.lastName },
          demoHash,
          roleIds,
        );
      },
      { timeout: 300_000, maxWait: 30_000 },
    );

    console.log('');
    console.log(`Établissement de démonstration créé : ${DEMO.name}`);
    console.log(`Directeur général : ${email} (sélecteur d'établissement, en haut de l'écran).`);
    console.log(`Comptes de démonstration : prof@, etudiant@, parent@, candidat@${DEMO.domain}`);
    console.log(`Mot de passe de ces comptes (affiché une seule fois) : ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
