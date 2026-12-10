/**
 * Hachage des mots de passe en argon2id (CLAUDE.md §3), paramètres recommandés par l'OWASP
 * (19 Mio de mémoire, 2 itérations, 1 fil). Utilisé par l'API et par le seed.
 */
import { hash, verify } from '@node-rs/argon2';

const ARGON2ID = 2;
const OPTIONS = { algorithm: ARGON2ID, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}
