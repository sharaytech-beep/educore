import { esc } from './document-generator';

/**
 * Langage des modèles personnalisables (D-30), volontairement minimal :
 *  - `{{student.lastName}}` : valeur échappée (aucun HTML ne peut être injecté par les données) ;
 *  - `{{#if student.birthPlace}}…{{else}}…{{/if}}` : bloc conditionnel (imbrication permise) ;
 *  - `{{#each units}}…{{/each}}` : répétition sur une liste (UE, matières d'un relevé) ; dans le bloc, les champs
 *    de l'élément sont accessibles directement (`{{code}}`), avec `index` (1, 2…), `first` et `last` ; les
 *    variables générales restent accessibles. Imbrication permise (`{{#each subjects}}` dans une UE).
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

const EACH_OPEN = /\{\{#each\s+([a-zA-Z][\w.]*)\s*\}\}/g;
const EACH_TOKEN = /\{\{#each\s+[a-zA-Z][\w.]*\s*\}\}|\{\{\/each\}\}/g;
const EACH_CLOSE = '{{/each}}';

/** Position du `{{/each}}` qui ferme le bloc ouvert juste avant `from`, ou -1. */
function matchingClose(source: string, from: number): number {
  let depth = 1;
  EACH_TOKEN.lastIndex = from;
  for (let m = EACH_TOKEN.exec(source); m; m = EACH_TOKEN.exec(source)) {
    depth += m[0] === EACH_CLOSE ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

/** Déroule les blocs `{{#each}}` les plus externes ; chaque élément est rendu avec son propre contexte. */
function expandEach(source: string, data: unknown): string {
  let out = '';
  let cursor = 0;
  for (;;) {
    EACH_OPEN.lastIndex = cursor;
    const open = EACH_OPEN.exec(source);
    if (!open) return out + source.slice(cursor);
    out += source.slice(cursor, open.index);
    const start = open.index + open[0].length;
    const close = matchingClose(source, start);
    if (close < 0) return out + source.slice(open.index);
    const body = source.slice(start, close);
    const list = lookup(data, open[1]!);
    const parent = data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
    if (Array.isArray(list)) {
      list.forEach((item, i) => {
        const own =
          item && typeof item === 'object' ? (item as Record<string, unknown>) : { value: item };
        out += renderSource(body, {
          ...parent,
          ...own,
          index: i + 1,
          first: i === 0,
          last: i === list.length - 1,
        });
      });
    }
    cursor = close + EACH_CLOSE.length;
  }
}

export function renderSource(source: string, data: unknown): string {
  let html = expandEach(source, data);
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
  // `{` échappé : une donnée ne peut pas former une variable rendue par un bloc englobant.
  return html.replace(VARIABLE, (_, path: string) =>
    esc(lookup(data, path)).replace(/\{/g, '&#123;'),
  );
}

/** Erreurs de syntaxe et variables inconnues d'un modèle (vide si le modèle est correct). */
export function sourceErrors(source: string, known: readonly string[]): string[] {
  const errors: string[] = [];
  const opens = (source.match(/\{\{#if\b/g) ?? []).length;
  const closes = (source.match(/\{\{\/if\}\}/g) ?? []).length;
  if (opens !== closes) errors.push('Chaque {{#if …}} doit être fermé par {{/if}}.');
  const eachOpens = (source.match(/\{\{#each\b/g) ?? []).length;
  const eachCloses = (source.match(/\{\{\/each\}\}/g) ?? []).length;
  if (eachOpens !== eachCloses) errors.push('Chaque {{#each …}} doit être fermé par {{/each}}.');
  // Les champs d'un élément de liste sont déclarés « liste[].champ » (« units[].subjects[].name »).
  const names = new Set(known);
  const unknown = new Set<string>();
  const stack: string[] = [];
  const TOKEN = /\{\{\s*(#if\s+|#each\s+|\/each)?\s*([a-zA-Z][\w.]*)?\s*\}\}/g;
  for (const m of source.matchAll(TOKEN)) {
    const kind = m[1]?.trim();
    const name = m[2];
    if (kind === '/each') {
      stack.pop();
      continue;
    }
    if (!name || name === 'else') continue;
    const scopes = stack.map((path) => `${path}[].`).reverse();
    const local = ['index', 'first', 'last', 'value'];
    const found =
      names.has(name) ||
      (stack.length > 0 && local.includes(name)) ||
      scopes.some((prefix) => names.has(prefix + name));
    if (!found) unknown.add(name);
    if (kind === '#each') {
      const resolved = scopes.find((prefix) => names.has(prefix + name));
      stack.push(resolved ? resolved + name : name);
    }
  }
  if (unknown.size > 0) errors.push(`Variable(s) inconnue(s) : ${[...unknown].join(', ')}.`);
  if (/<script\b/i.test(source)) errors.push('Les scripts ne sont pas permis dans un modèle.');
  return errors;
}
