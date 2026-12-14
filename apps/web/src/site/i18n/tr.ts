import { EN } from './en';
import type { Lang } from './dict';

/**
 * Traduction du contenu du site par son texte français (référence) : l'anglais est lu dans le catalogue `EN` ;
 * un texte absent du catalogue reste en français (jamais de texte vide).
 */
export type Tr = (fr: string) => string;

export function translator(lang: Lang): Tr {
  if (lang === 'fr') return (fr) => fr;
  return (fr) => EN[fr] ?? EN[fr.trim()] ?? fr;
}
