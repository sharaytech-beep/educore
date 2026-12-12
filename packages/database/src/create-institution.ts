/* eslint-disable no-console -- commande d'administration : elle affiche son résultat. */
/**
 * Crée un établissement et son Directeur général, en production comme en développement, en attendant la console
 * du Super Admin (module 19).
 *
 *   node node_modules/@educore/database/dist/create-institution.js "IUP-Santé" directeur@exemple.sn [Prénom] [Nom]
 *
 * - Rôles par défaut créés dans l'établissement ; le directeur reçoit le rôle « Directeur général ».
 * - Mot de passe temporaire aléatoire, affiché UNE seule fois, à changer à la première connexion ; le code de
 *   connexion lui est ensuite envoyé par e-mail (profil sensible).
 * - Fonctionne avec le compte applicatif soumis à la RLS : les lignes de l'établissement sont écrites dans son
 *   contexte (app.current_institution_id).
 * - Refuse si un établissement de même identifiant ou un compte de même adresse existe déjà.
 */
import { randomBytes } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { hashPassword } from './passwords';
import { provisionDefaultRoles } from './provisioning';

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

async function main(): Promise<void> {
  const [rawName, rawEmail, firstName = 'Directeur', lastName = 'Général'] = process.argv.slice(2);
  const name = rawName?.trim();
  const email = rawEmail?.trim().toLowerCase();
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      'Usage : create-institution.js "<nom de l\'établissement>" <e-mail du directeur> [prénom] [nom]',
    );
  }
  const slug = slugify(name);
  if (!slug) throw new Error('Nom d’établissement invalide.');

  const prisma = new PrismaClient();
  try {
    if (await prisma.institution.findUnique({ where: { slug } })) {
      throw new Error(`Un établissement « ${slug} » existe déjà. Rien n'a été modifié.`);
    }
    if (await prisma.user.findUnique({ where: { email } })) {
      throw new Error(`Un compte existe déjà pour ${email}. Rien n'a été modifié.`);
    }
    const temporary = `${randomBytes(18).toString('base64url')}7`;
    const passwordHash = await hashPassword(temporary);

    await prisma.$transaction(async (tx) => {
      const institution = await tx.institution.create({ data: { name, slug } });
      // Contexte de l'établissement pour la RLS (valable jusqu'à la fin de la transaction).
      await tx.$executeRaw(
        Prisma.sql`SELECT set_config('app.current_institution_id', ${institution.id}, true)`,
      );
      const roleIds = await provisionDefaultRoles(tx, institution.id);
      const roleId = roleIds.institution_admin;
      if (!roleId) throw new Error('Rôle « Directeur général » introuvable.');

      const director = await tx.user.create({
        data: {
          email,
          firstName,
          lastName,
          passwordHash,
          mustChangePassword: true,
          emailVerifiedAt: new Date(),
        },
      });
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
    });

    console.log(`Établissement créé : ${name} (${slug})`);
    console.log(`Directeur général : ${email}`);
    console.log(`Mot de passe temporaire (affiché une seule fois) : ${temporary}`);
    console.log(
      'À la première connexion : code reçu par e-mail, puis nouveau mot de passe. Paramètres, logo et couleurs dans « Établissement ».',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
