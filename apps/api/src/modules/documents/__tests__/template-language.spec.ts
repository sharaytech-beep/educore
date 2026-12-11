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

  it('répète les listes, imbriquées, avec index et variables générales', () => {
    const relevé = {
      year: '2026-2027',
      units: [
        { code: 'UE1', subjects: [{ name: 'Anatomie' }, { name: '<i>Bio</i>' }] },
        { code: 'UE2', subjects: [] },
      ],
    };
    const src =
      '{{#each units}}[{{index}}:{{code}} {{year}}{{#each subjects}}({{name}}{{#if last}}.{{/if}}){{/each}}{{#if subjects}}{{else}} vide{{/if}}]{{/each}}';
    expect(renderSource(src, relevé)).toBe(
      '[1:UE1 2026-2027(Anatomie)(&lt;i&gt;Bio&lt;/i&gt;.)][2:UE2 2026-2027 vide]',
    );
    // Une donnée contenant « {{…}} » n'est jamais interprétée comme une variable.
    expect(
      renderSource('{{#each units}}{{code}}{{/each}}', {
        units: [{ code: '{{year}}' }],
        year: 'X',
      }),
    ).toBe('&#123;&#123;year}}');
  });

  it('contrôle les champs des listes déclarés « liste[].champ »', () => {
    const known = ['year', 'units', 'units[].code', 'units[].subjects', 'units[].subjects[].name'];
    const ok =
      '{{#each units}}{{code}}{{index}}{{year}}{{#each subjects}}{{name}}{{code}}{{/each}}{{/each}}';
    expect(sourceErrors(ok, known)).toEqual([]);
    expect(sourceErrors('{{#each units}}{{nom}}{{/each}}', known)[0]).toContain('nom');
    expect(sourceErrors('{{#each units}}x', known)[0]).toContain('{{/each}}');
  });
});
