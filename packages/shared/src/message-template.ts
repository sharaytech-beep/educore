/**
 * Modèles de messages (module 16) : variables `{{nom}}` (lettres minuscules, chiffres, tiret bas), remplacées par
 * leur valeur ; une variable inconnue ou sans valeur est remplacée par une chaîne vide. Pas de logique : ni
 * condition ni boucle, pour qu'un modèle saisi par l'établissement ne puisse rien exécuter.
 */
const VARIABLE = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;

export type TemplateValues = Record<string, string | number | null | undefined>;

/** Variables citées par un texte, dans l'ordre et sans doublon. */
export function templateVariables(text: string): string[] {
  return [...new Set([...text.matchAll(VARIABLE)].map((m) => m[1]!))];
}

/** Variables citées qui ne figurent pas dans la liste autorisée. */
export function unknownVariables(text: string, allowed: readonly string[]): string[] {
  return templateVariables(text).filter((v) => !allowed.includes(v));
}

export function renderTemplate(text: string, values: TemplateValues): string {
  return text.replace(VARIABLE, (_, name: string) => {
    const value = values[name];
    return value === null || value === undefined ? '' : String(value);
  });
}

/** Texte d'un SMS : une ligne, espaces resserrés, coupé proprement à `max` caractères. */
export function smsText(text: string, max = 459): string {
  // Espaces insécables (montants), apostrophes et guillemets typographiques : hors alphabet GSM, ils feraient passer
  // le SMS en Unicode (70 caractères par segment au lieu de 160).
  const flat = text
    .replace(/«\s*/g, '"')
    .replace(/\s*»/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 3).trimEnd()}...`;
}

/**
 * Numéro au format international (E.164). Un numéro national sénégalais à 9 chiffres reçoit l'indicatif +221 ;
 * renvoie null si le numéro n'est pas exploitable.
 */
export function toE164(phone: string | null | undefined, defaultCountry = '221'): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('00')) digits = `+${digits.slice(2)}`;
  if (digits.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
  if (!/^\d+$/.test(digits)) return null;
  if (defaultCountry === '221' && /^[37]\d{8}$/.test(digits)) return `+221${digits}`;
  if (digits.startsWith(defaultCountry) && digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return null;
}
