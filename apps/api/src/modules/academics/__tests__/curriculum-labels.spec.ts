import { describe, expect, it } from 'vitest';
import {
  isPlaceholder,
  labelSheetRows,
  planLabels,
  readLabelRows,
  suggestUnitCode,
  type LabelTarget,
} from '../curriculum-labels';
import { relabelSnapshot } from '../../deliberations/deliberations.labels';
import type { DeliberationSnapshot } from '../../deliberations/deliberations.service';

const place = { levelRank: 1, levelName: 'Licence 1', periodIndex: 1, unitCode: 'SIO111' };
const unit = (id: string, code: string, name: string, rank = 1): LabelTarget => ({
  kind: 'unit',
  id,
  code,
  name,
  sortOrder: 0,
  ...place,
  levelRank: rank,
  unitCode: code,
});
const line = (id: string, code: string, name: string, fiche = name): LabelTarget => ({
  kind: 'subject',
  id,
  code,
  name,
  sortOrder: 0,
  ...place,
  catalogue: { id: `cat-${code}`, code, name: fiche },
});

describe('intitulés des maquettes (D-102)', () => {
  it('reconnaît les intitulés provisoires posés par l’import d’une promotion', () => {
    expect(isPlaceholder({ kind: 'unit', code: 'SIO111', name: 'UE SIO111' })).toBe(true);
    expect(isPlaceholder({ kind: 'subject', code: 'SIO1111', name: 'sio1111' })).toBe(true);
    expect(isPlaceholder({ kind: 'unit', code: 'SIO111', name: 'Connaissances de base' })).toBe(
      false,
    );
  });

  it('lit les colonnes Code et Intitulé, quels que soient leur place et les accents', () => {
    const rows = [
      ['Intitulés de la Licence SIO'],
      ['Type', 'Code', 'INTITULE'],
      ['UE', 'sio111', '  Connaissances   de base '],
      ['Matière', 'SIO1111', ''],
      ['Matière', '', 'sans code'],
    ];
    const labels = readLabelRows(rows);
    expect([...labels!]).toEqual([['SIO111', { name: 'Connaissances de base', code: null }]]);
    expect(readLabelRows([['Nom', 'Prénom']])).toBeNull();
  });

  it('renomme chaque année du même code, le catalogue seulement s’il ne porte que son code', () => {
    const targets = [
      unit('u1', 'SIO111', 'UE SIO111'),
      unit('u2', 'SIO111', 'UE SIO111', 2),
      line('l1', 'SIO1111', 'SIO1111'),
      line('l2', 'SIO1112', 'SIO1112', 'Système national de santé'),
      line('l3', 'SIO1113', 'Législation du travail'),
    ];
    const plan = planLabels(
      targets,
      new Map(
        (
          [
            ['SIO111', 'Connaissances de base'],
            ['SIO1111', 'Déontologie et éthique professionnelle'],
            ['SIO1112', 'Système National de Santé'],
            ['SIO1113', 'Législation du travail'],
            ['XX999', 'Inconnu'],
          ] as const
        ).map(([c, name]) => [c, { name, code: null }]),
      ),
    );
    expect(plan.changes.map((c) => [c.target.id, c.after])).toEqual([
      ['u1', 'Connaissances de base'],
      ['u2', 'Connaissances de base'],
      ['l1', 'Déontologie et éthique professionnelle'],
      ['l2', 'Système National de Santé'],
    ]);
    // Fiche déjà nommée par l'établissement : on n'y touche pas.
    expect(plan.catalogue).toEqual([
      { id: 'cat-SIO1111', before: 'SIO1111', after: 'Déontologie et éthique professionnelle' },
    ]);
    expect(plan.unchanged).toBe(1);
    expect(plan.unknownCodes).toEqual(['XX999']);
  });

  it('propose le code d’une UE importée avec un simple numéro, d’après ses matières', () => {
    expect(suggestUnitCode('111', ['SIO1111', 'SIO1112', 'SIO1114'])).toBe('SIO111');
    expect(suggestUnitCode('351', ['SIO3511'])).toBe('SIO351');
    expect(suggestUnitCode('116', ['SIO1161', 'SIO1162'])).toBe('SIO116');
    // Déjà le bon code, préfixe incohérent ou UE vide : rien à proposer.
    expect(suggestUnitCode('SIO111', ['SIO1111', 'SIO1112'])).toBeNull();
    expect(suggestUnitCode('111', ['ANAT', 'PHYS'])).toBeNull();
    expect(suggestUnitCode('111', [])).toBeNull();
  });

  it('change le code d’une UE avec la colonne « Nouveau code », refuse un code invalide', () => {
    const plan = planLabels(
      [unit('u1', '111', 'UE 111'), line('l1', 'SIO1111', 'SIO1111')],
      new Map([
        ['111', { name: 'Connaissances de base', code: 'SIO111' }],
        ['SIO1111', { name: null, code: 'IGNORE' }],
      ]),
    );
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0]).toMatchObject({
      after: 'Connaissances de base',
      code: { before: '111', after: 'SIO111' },
    });
    // Une matière ne change pas de code ; sans intitulé, elle reste telle quelle.
    expect(plan.unchanged).toBe(1);
    const bad = planLabels(
      [unit('u1', '111', 'UE 111')],
      new Map([['111', { name: null, code: 'SIO 111' }]]),
    );
    expect(bad.invalidCodes).toEqual(['SIO 111']);
  });

  it('liste chaque code une fois, dans l’ordre du cursus, intitulé provisoire laissé vide', () => {
    const rows = labelSheetRows([
      line('l1', 'SIO1111', 'SIO1111'),
      unit('u2', 'SIO111', 'Connaissances de base', 2),
      unit('u1', 'SIO111', 'UE SIO111'),
    ]);
    expect(rows.map((r) => [r.kind, r.code, r.name])).toEqual([
      ['UE', 'SIO111', 'Connaissances de base'],
      ['Matière', 'SIO1111', ''],
    ]);
  });

  it('corrige les intitulés figés d’une délibération sans toucher au reste', () => {
    const snapshot = {
      passMark: 10,
      structure: [
        {
          index: 1,
          label: 'Semestre 1',
          units: [
            {
              id: 'u1',
              code: 'SIO111',
              name: 'UE SIO111',
              credits: 4,
              coefficient: 1,
              periodIndex: 1,
              subjects: [
                {
                  lineId: 'l1',
                  subjectId: 's1',
                  code: 'SIO1111',
                  name: 'SIO1111',
                  coefficient: 1,
                  credits: 0,
                },
              ],
            },
          ],
        },
      ],
    } as unknown as DeliberationSnapshot;
    const next = relabelSnapshot(snapshot, {
      units: { u1: 'Connaissances de base' },
      lines: { l1: 'Déontologie' },
      unitCodes: { u1: 'SIO111X' },
    });
    expect(next!.structure[0]!.units[0]!.name).toBe('Connaissances de base');
    expect(next!.structure[0]!.units[0]!.code).toBe('SIO111X');
    expect(next!.structure[0]!.units[0]!.subjects[0]!.name).toBe('Déontologie');
    expect(next!.structure[0]!.units[0]!.credits).toBe(4);
    expect(next!.passMark).toBe(10);
    expect(relabelSnapshot(snapshot, { units: { other: 'x' }, lines: {} })).toBeNull();
  });
});
