import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** Jeton aléatoire de 256 bits, encodé en base64url (cookie de session, liens envoyés par e-mail). */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Empreinte SHA-256 : seule elle est stockée en base pour les jetons (un vol de la base ne donne aucun jeton). */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Chiffre un secret (AES-256-GCM). Format : v1.<iv>.<tag>.<chiffré>, en base64url. */
export function encryptSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), encrypted]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function decryptSecret(payload: string, key: Buffer): string {
  const [version, iv, tag, data] = payload.split('.');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Secret chiffré illisible.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(data, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Code de secours MFA lisible : XXXXX-XXXXX (sans 0/O ni 1/I). */
export function randomRecoveryCode(): string {
  const bytes = randomBytes(10);
  const chars = [...bytes].map((b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

/** Forme canonique d'un code de secours avant hachage (majuscules, sans tiret). */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
