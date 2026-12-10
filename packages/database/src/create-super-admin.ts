/* eslint-disable no-console -- commande d'administration : elle affiche son résultat. */
/**
 * Crée le Super Admin initial, en production comme en développement (PRD : « compte Super Admin initial créé de
 * manière sécurisée »).
 *
 *   node node_modules/@educore/database/dist/create-super-admin.js admin@exemple.sn
 *
 * - Mot de passe temporaire aléatoire, affiché UNE seule fois, à changer à la première connexion.
 * - La double authentification lui sera imposée dès la première connexion.
 * - Refuse si un compte existe déjà pour cette adresse.
 */
import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from './passwords';

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage : create-super-admin.js <adresse e-mail>');
  }
  const prisma = new PrismaClient();
  try {
    if (await prisma.user.findUnique({ where: { email } })) {
      throw new Error(`Un compte existe déjà pour ${email}. Rien n'a été modifié.`);
    }
    // 18 octets aléatoires + un chiffre : respecte la politique (lettre, chiffre, 10 caractères au moins).
    const temporary = `${randomBytes(18).toString('base64url')}7`;
    await prisma.user.create({
      data: {
        email,
        firstName: 'Super',
        lastName: 'Admin',
        isPlatformAdmin: true,
        passwordHash: await hashPassword(temporary),
        mustChangePassword: true,
      },
    });
    console.log(`Super Admin créé : ${email}`);
    console.log(`Mot de passe temporaire (affiché une seule fois) : ${temporary}`);
    console.log(
      'À la première connexion : configuration de la double authentification, puis nouveau mot de passe.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
