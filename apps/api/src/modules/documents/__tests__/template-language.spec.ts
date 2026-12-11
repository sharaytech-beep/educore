import { describe, expect, it } from 'vitest';
import { renderSource, sourceErrors } from '../template-language';

describe('langage des modèles', () => {
  const data = {
    student: { lastName: 'NDIAYE', firstName: 'Awa', birthPlace: null, tag: '<b>x</b>' },
    year: '2026-2027',
  };

  it('remplace les variables et échappe les valeurs', () => {
    expect(renderSource('<p>{{ student.lastName }} {{student.firstName}}</p>', data)).toBe(
      '<p>NDIAYE Awa</p>',
    );
    expect(renderSource('{{student.tag}}', data)).toBe('&lt;b&gt;x&lt;/b&gt;');
    expect(renderSource('[{{student.inconnu}}]', data)).toBe('[]');
  });

  it('gère les blocs conditionnels, avec sinon et imbriqués', () => {
    const src =
      '{{#if student.birthPlace}}né à {{student.birthPlace}}{{else}}lieu inconnu{{/if}} — {{#if year}}A{{#if student.lastName}}B{{/if}}{{/if}}';
    expect(renderSource(src, data)).toBe('lieu inconnu — AB');
  });

  it('signale les variables inconnues, les blocs non fermés et les scripts', () => {
    const known = ['student.lastName', 'year'];
    expect(sourceErrors('{{student.lastName}} {{#if year}}x{{/if}}', known)).toEqual([]);
    expect(sourceErrors('{{student.nom}}', known)[0]).toContain('student.nom');
    expect(sourceErrors('{{#if year}}x', known)[0]).toContain('{{/if}}');
    expect(sourceErrors('<script>alert(1)</script>', known)).toContain(
      'Les scripts ne sont pas permis dans un modèle.',
    );
  });
});
