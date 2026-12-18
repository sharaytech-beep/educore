import {
  missingLevels,
  programBulletins,
  programFormatOf,
  PROGRAM_FORMAT_PRESETS,
  suggestProgramCode,
} from '@educore/validation';
import { describe, expect, it } from 'vitest';
import {
  classNames,
  freeCode,
  matchDegree,
  planFormat,
  readFormat,
  readProgramRows,
} from '../program-setup';

const levels = (format: keyof typeof PROGRAM_FORMAT_PRESETS) =>
  PROGRAM_FORMAT_PRESETS[format].levels.map((l, i) => ({ id: l.code, name: l.name, rank: i + 1 }));
const bulletins = (format: keyof typeof PROGRAM_FORMAT_PRESETS) =>
  programBulletins(PROGRAM_FORMAT_PRESETS[format].degree, levels(format)).map((b) => b.label);

describe('changement de type', () => {
  it('reconnaît le type actuel ; aucun pour 2 ans découpés en semestres', () => {
    for (const format of ['licence', 'one_year', 'two_years', 'master'] as const) {
      const { degree } = PROGRAM_FORMAT_PRESETS[format];
      expect(programFormatOf(degree, levels(format))).toBe(format);
    }
    const pro = {
      name: 'Diplôme professionnel',
      periodKind: 'semester',
      periodsPerLevel: 2,
    } as const;
    expect(programFormatOf(pro, [1, 2])).toBeNull();
  });

  it('2 ans → 10 mois : la 1re année est reprise, la 2e retirée', () => {
    const plan = planFormat('one_year', levels('two_years'));
    expect(plan.kept.map((l) => [l.id, l.name])).toEqual([['AN1', 'Année unique']]);
    expect(plan.removed.map((l) => l.id)).toEqual(['AN2']);
    expect(plan.added).toEqual([]);
  });

  it('une Licence 3 seule reste la 3e année ; L1 et L2 sont ajoutées', () => {
    const plan = planFormat('licence', [{ id: 'x', rank: 3 }]);
    expect(plan.kept).toEqual([{ id: 'x', code: 'L3', name: 'Licence 3', rank: 3, moved: false }]);
    expect(plan.added.map((l) => l.rank)).toEqual([1, 2]);
    expect(plan.removed).toEqual([]);
  });
});

describe('bulletins attendus selon le type de formation', () => {
  it('licence : 6 semestres ; 10 mois : un seul ; 2 ans : un par an ; master : 4', () => {
    expect(bulletins('licence')).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Semestre ${n}`));
    expect(bulletins('one_year')).toEqual(['Bulletin unique']);
    expect(bulletins('two_years')).toEqual(['1re année', '2e année']);
    expect(bulletins('master')).toHaveLength(4);
  });

  it('signale les niveaux manquants d’une licence, jamais ceux d’une formation courte', () => {
    const { degree } = PROGRAM_FORMAT_PRESETS.licence;
    expect(missingLevels(degree, [{ code: 'L3', rank: 3 }]).map((l) => l.code)).toEqual([
      'L1',
      'L2',
    ]);
    expect(
      missingLevels(degree, [
        { code: 'L1', rank: 1 },
        { code: 'L2', rank: 2 },
        { code: 'L3', rank: 3 },
      ]),
    ).toEqual([]);
    expect(missingLevels(PROGRAM_FORMAT_PRESETS.one_year.degree, [])).toEqual([]);
  });
});

describe('règles de création des filières', () => {
  it('propose un code d’après le nom', () => {
    expect(suggestProgramCode('Licence en Biologie Médicale')).toBe('LBM');
    expect(suggestProgramCode('Délégué Médical')).toBe('DM');
    expect(suggestProgramCode('  ')).toBe('');
  });

  it('reconnaît le type écrit de plusieurs façons, sans deviner', () => {
    expect(readFormat('LICENCE')).toBe('licence');
    expect(readFormat('Formation de 10 mois')).toBe('one_year');
    expect(readFormat('10mois')).toBe('one_year');
    expect(readFormat('Formation de 2 ans')).toBe('two_years');
    expect(readFormat('Master')).toBe('master');
    expect(readFormat('BTS')).toBeNull();
  });

  it('reprend le diplôme existant de même découpage, jamais un diplôme archivé', () => {
    const base = { id: '1', code: 'L', name: 'Licence', cycle: null, periodKind: 'semester' };
    const ok = { ...base, periodsPerLevel: 2, archivedAt: null };
    expect(matchDegree('licence', [ok])).toBe(ok);
    expect(matchDegree('master', [ok])).toBeNull();
    expect(matchDegree('licence', [{ ...ok, periodsPerLevel: 1 }])).toBeNull();
    expect(matchDegree('licence', [{ ...ok, archivedAt: new Date() }])).toBeNull();
  });

  it('réserve les codes et nomme les groupes', () => {
    const taken = new Set(['lbm']);
    expect(freeCode('LBM', taken)).toBe('LBM-2');
    expect(freeCode('LBM', taken)).toBe('LBM-3');
    const l1 = { code: 'L1', name: 'Licence 1' };
    expect(classNames('LBM', l1, 1)).toEqual([{ code: 'LBM-L1', name: 'LBM Licence 1' }]);
    expect(classNames('LBM', l1, 2).map((c) => c.code)).toEqual(['LBM-L1-A', 'LBM-L1-B']);
  });

  it('lit les colonnes par leur titre, quel que soit leur ordre', () => {
    const rows = readProgramRows([
      ['Liste 2026'],
      ['Type de formation', 'Code', 'Nom de la filière'],
      ['Licence', 'LBM', 'Biologie médicale'],
      ['', '', ''],
    ]);
    expect(rows).toEqual([
      {
        line: 3,
        name: 'Biologie médicale',
        code: 'LBM',
        format: 'Licence',
        classes: '',
        capacity: '',
      },
    ]);
    expect(readProgramRows([['Nom', 'Prénom']])).toBeNull();
  });
});
