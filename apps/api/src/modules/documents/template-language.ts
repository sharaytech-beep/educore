import { esc } from './document-generator';

/**
 * Langage des modèles personnalisables (D-30), volontairement minimal :
 *  - `{{student.lastName}}` : valeur échappée (aucun HTML ne peut être injecté par les données) ;
 *  - `{{#if student.birthPlace}}…{{else}}…{{/if}}` : bloc conditionnel (imbrication permise).
 * Le HTML du modèle lui-même est écrit par un agent habilité et rendu par Chromium sans JavaScript ni réseau.
 */
const VARIABLE = /\{\{\s*([a-zA-Z][\w.]*)\s*\}\}/g;
const INNER_IF =
  /\{\{#if\s+([a-zA-Z][\w.]*)\s*\}\}((?:(?!\{\{#if)[\s\S])*?)(?:\{\{else\}\}((?:(?!\{\{#if)[\s\S])*?))?\{\{\/if\}\}/;

export function lookup(data: unknown, path: string): unknown {
  let current: unknown = data;
  for (const part of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined && value !== false && value !== '' && value !== 0;
}

export function renderSource(source: string, data: unknown): string {
  let html = source;
  // Blocs les plus internes d'abord, jusqu'à ce qu'il n'en reste aucun.
  for (let guard = 0; guard < 500; guard++) {
    const match = INNER_IF.exec(html);
    if (!match) break;
    const [whole, path, then, otherwise] = match;
    html =
      html.slice(0, match.index) +
      (truthy(lookup(data, path!)) ? then! : (otherwise ?? '')) +
      html.slice(match.index + whole.length);
  }
  return html.replace(VARIABLE, (_, path: string) => esc(lookup(data, path)));
}

/** Erreurs de syntaxe et variables inconnues d'un modèle (vide si le modèle est correct). */
export function sourceErrors(source: string, known: readonly string[]): string[] {
  const errors: string[] = [];
  const opens = (source.match(/\{\{#if\b/g) ?? []).length;
  const closes = (source.match(/\{\{\/if\}\}/g) ?? []).length;
  if (opens !== closes) errors.push('Chaque {{#if …}} doit être fermé par {{/if}}.');
  const names = new Set(known);
  const unknown = new Set<string>();
  for (const m of source.matchAll(/\{\{\s*(?:#if\s+)?([a-zA-Z][\w.]*)\s*\}\}/g)) {
    if (m[1] !== 'else' && !names.has(m[1]!)) unknown.add(m[1]!);
  }
  if (unknown.size > 0) errors.push(`Variable(s) inconnue(s) : ${[...unknown].join(', ')}.`);
  if (/<script\b/i.test(source)) errors.push('Les scripts ne sont pas permis dans un modèle.');
  return errors;
}
