/* eslint-disable no-console -- commande d'administration : elle affiche son résultat. */
/**
 * Crée l'établissement de DÉMONSTRATION « IUP-Santé — Démo » (D-86), y compris en production, rempli de données
 * fictives (campus, formation, classes, étudiants, enseignants, emploi du temps, présences, admissions, portails).
 * Le vrai établissement n'est jamais touché : tout est écrit dans un établissement séparé, dans une seule
 * transaction placée dans son contexte (RLS, compte applicatif).
 *
 *   node node_modules/@educore/database/dist/seed-demo-institution.js <e-mail> [autres e-mails…]
 *
 * - Chaque compte donné reçoit le rôle « Directeur général » de la démo : il y passe avec le sélecteur
 *   d'établissement (mot de passe et code par e-mail habituels). Un compte qui n'existe pas encore est créé avec un
 *   mot de passe temporaire affiché UNE seule fois, à changer à la première connexion.
 * - Les comptes de démonstration (prof@, etudiant@, parent@, candidat…@iup-demo.test) partagent un mot de passe
 *   aléatoire affiché UNE seule fois. Ce sont des profils non sensibles : pas de code par e-mail.
 * - Relancée sur une démo existante, elle ajoute seulement les comptes donnés et l'activité de démonstration
 *   (formations de santé, inscriptions, candidatures, factures, paiements, résultats) si elle manque.
 */
import { randomBytes } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { seedDemoActivity } from './demo-activity';
import { seedDemoData, type DemoProfile } from './demo-data';
import { seedDemoGrades } from './demo-grades';
import { seedDemoInternships } from './demo-internships';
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

const randomPassword = () => `${randomBytes(9).toString('base64url')}7a`;

async function main(): Promise<void> {
  const emails = [...new Set(process.argv.slice(2).map((e) => e.trim().toLowerCase()))].filter(
    Boolean,
  );
  if (emails.length === 0 || emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) {
    throw new Error(
      'Usage : seed-demo-institution.js <e-mail> [autres e-mails…] (comptes qui dirigeront la démo)',
    );
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.institution.findUnique({ where: { slug: DEMO.slug } });
    if (!existing) {
      const taken = await prisma.user.findFirst({
        where: { email: { endsWith: `@${DEMO.domain}` } },
        select: { email: true },
      });
      if (taken) throw new Error(`Le compte ${taken.email} existe déjà. Rien n'a été modifié.`);
    }
    const accounts = await Promise.all(
      emails.map(async (email) => ({
        email,
        user: await prisma.user.findUnique({ where: { email } }),
        temporary: randomPassword(),
      })),
    );
    if (accounts.some((a) => a.user?.deletedAt)) {
      throw new Error("Un des comptes donnés est supprimé. Rien n'a été modifié.");
    }
    const demoPassword = randomPassword();
    const demoHash = await hashPassword(demoPassword);
    const newAccounts = accounts.filter((a) => !a.user);
    const hashes = new Map(
      await Promise.all(
        newAccounts.map(async (a) => [a.email, await hashPassword(a.temporary)] as const),
      ),
    );

    let activityAdded = false;
    let gradesAdded = false;
    await prisma.$transaction(
      async (tx) => {
        const institution =
          existing ?? (await tx.institution.create({ data: { name: DEMO.name, slug: DEMO.slug } }));
        // Contexte de l'établissement pour la RLS (valable jusqu'à la fin de la transaction).
        await tx.$executeRaw(
          Prisma.sql`SELECT set_config('app.current_institution_id', ${institution.id}, true)`,
        );
        const roleIds = await provisionDefaultRoles(tx, institution.id);
        const roleId = roleIds.institution_admin;
        if (!roleId) throw new Error('Rôle « Directeur général » introuvable.');

        const directors = [];
        for (const a of accounts) {
          const user =
            a.user ??
            (await tx.user.create({
              data: {
                email: a.email,
                firstName: 'Invité',
                lastName: 'Démo',
                passwordHash: hashes.get(a.email)!,
                mustChangePassword: true,
                emailVerifiedAt: new Date(),
              },
            }));
          directors.push(user);
          await tx.userInstitution.upsert({
            where: { institutionId_userId: { institutionId: institution.id, userId: user.id } },
            update: { status: 'active' },
            create: { institutionId: institution.id, userId: user.id, status: 'active' },
          });
          const hasRole = await tx.userRole.findFirst({
            where: { institutionId: institution.id, userId: user.id, roleId },
          });
          if (!hasRole) {
            await tx.userRole.create({
              data: {
                institutionId: institution.id,
                userId: user.id,
                roleId,
                scopeType: 'institution',
              },
            });
          }
        }
        if (!existing) {
          const head = directors[0]!;
          await seedDemoData(
            tx,
            institution.id,
            { ...DEMO, firstName: head.firstName, lastName: head.lastName },
            demoHash,
            roleIds,
          );
        }
        activityAdded = await seedDemoActivity(tx, institution.id, DEMO, demoHash);
        gradesAdded = await seedDemoGrades(tx, institution.id);
        await seedDemoInternships(tx, institution.id);
      },
      { timeout: 600_000, maxWait: 30_000 },
    );

    console.log('');
    console.log(
      existing
        ? `Établissement de démonstration complété : ${DEMO.name}`
        : `Établissement de démonstration créé : ${DEMO.name}`,
    );
    for (const a of accounts) {
      console.log(
        a.user
          ? `Directeur général : ${a.email} (son mot de passe habituel).`
          : `Directeur général : ${a.email} — nouveau compte, mot de passe temporaire (affiché une seule fois) : ${a.temporary}`,
      );
    }
    console.log("Ils passent sur la démo avec le sélecteur d'établissement, en haut de l'écran.");
    if (!existing) {
      console.log(`Comptes de démonstration : prof@, etudiant@, parent@, candidat@${DEMO.domain}`);
      console.log(`Mot de passe de ces comptes (affiché une seule fois) : ${demoPassword}`);
    } else if (activityAdded) {
      console.log(
        `Les comptes candidatNN@${DEMO.domain} ajoutés ont ce mot de passe (affiché une seule fois) : ${demoPassword}`,
      );
    } else if (!gradesAdded) {
      console.log('Activité de démonstration déjà présente : rien d’autre à ajouter.');
    }
    if (gradesAdded) {
      console.log(
        'Étape suivante : délibérations calculées à partir des notes — node dist/scripts/demo-deliberations.js (pod api).',
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
