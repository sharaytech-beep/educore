import { describe, expect, it } from 'vitest';
import { analyzeHistory, detectMapping } from '../history-import.analysis';
import { PROMOTION, RULE, sheet } from './history-import.fixture';

describe("import d'une promotion : analyse", () => {
  it('reconnaît le format d’IUP-Santé (onglet de semestre, identité, blocs d’UE)', () => {
    const mapping = detectMapping([sheet(PROMOTION)]);
    expect(mapping?.semesters).toEqual([{ sheet: 'Relevés_notes S1', year: 1, semester: 1 }]);
    expect(mapping?.identity).toEqual({
      matricule: 'Matricule',
      lastName: 'Nom',
      firstName: 'Prénom',
      identityLine: 'Première ligne',
    });
    expect(detectMapping([{ name: 'Feuil1', rows: [['Nom', 'Note']] }])).toBeNull();
  });

  it('déduit la maquette des notes et retrouve tous les résultats du fichier', () => {
    const data = [sheet(PROMOTION)];
    const result = analyzeHistory(data, detectMapping(data)!, { name: 'IUP', config: RULE });
    expect(result.semesters[0]!.units).toEqual([
      {
        code: 'U1',
        credits: 3,
        coefficient: 2,
        subjects: [
          { code: 'A1', coefficient: 2 },
          { code: 'A2', coefficient: 1 },
        ],
      },
      { code: 'U2', credits: 2, coefficient: 1, subjects: [{ code: 'B1', coefficient: 2 }] },
    ]);
    expect(result.students).toHaveLength(PROMOTION.length);
    expect(result.anomalies).toEqual([]);
    const c = result.comparison!;
    expect(c.units).toEqual({ checked: 14, equal: 14 });
    expect(c.semesters).toEqual({ checked: 7, equal: 7 });
    expect(c.decisions).toEqual({ checked: 7, equal: 7 });
    expect(c.differences).toEqual([]);
  });

  it('lit le rattrapage dans la note de l’UE quand la colonne n’affiche que le plafond', () => {
    const data = [sheet(PROMOTION)];
    const mapping = detectMapping(data)!;
    const fromColumn = analyzeHistory(
      data,
      { ...mapping, retakeFromMark: false },
      { name: 'IUP', config: RULE },
    );
    // La colonne affiche « 10.00 » : lue telle quelle, l'UE vaudrait 10 au lieu de 4.
    expect(fromColumn.comparison!.differences).toContainEqual(
      expect.objectContaining({ matricule: 'M006', item: 'U1', file: '4,00', educore: '10,00' }),
    );
  });

  it('signale les notes illisibles ou hors barème sans bloquer les autres étudiants', () => {
    const data = [sheet([...PROMOTION, { a1: 'abc', a2: 12, es1: 12, b1: 25, es2: 12 }])];
    const result = analyzeHistory(data, detectMapping(data)!, { name: 'IUP', config: RULE });
    expect(result.anomalies.map((a) => [a.matricule, a.column, a.message])).toEqual([
      ['M008', 'A1', 'Note illisible.'],
      ['M008', 'B1', 'Note hors barème (0 à 20).'],
    ]);
    expect(result.comparison!.semesters).toEqual({ checked: 7, equal: 7 });
  });
});
