import type { GradingConfig } from '@educore/shared';
import type { SheetData } from '../history-import.analysis';

/** Données d'essai de l'import d'une promotion (tests unitaires et d'intégration). */

/** Règle d'IUP-Santé (docs/modules/24-import-promotions.md §3). */
export const RULE: GradingConfig = {
  version: 1,
  system: 'lmd',
  scale: { max: 20, decimals: 2, rounding: 'none' },
  assessments: [
    { key: 'ef', label: 'Évaluation formative', weight: 40, level: 'subject' },
    { key: 'es', label: 'Évaluation sommative', weight: 60, level: 'unit' },
  ],
  missingAssessment: 'zero',
  subject: { passMark: 10, eliminatoryMark: null },
  unit: { average: 'coefficient', passMark: 10, compensation: true },
  period: { average: 'coefficient', passMark: 10, compensation: false, compensationFloor: null },
  year: { passMark: 10, compensation: false, conditionalCreditsPercent: 70, periodWeight: 'equal' },
  capitalizeUnits: true,
  retake: { policy: 'replace_capped', cap: 10, level: 'unit' },
};

const f = (v: number) => v.toFixed(2).replace('.', ',');

/**
 * Onglet au format d'IUP-Santé : UE U1 (EC A1 poids 2, A2 poids 1 ; 3 crédits ; coefficient 2) et UE U2 (EC B1 ;
 * 2 crédits ; coefficient 1). `retake` : note de rattrapage de U1 (la colonne DS affiche alors le plafond « 10.00 »).
 */
export function sheet(
  students: {
    a1: number | string;
    a2: number;
    es1: number;
    b1: number;
    es2: number;
    retake?: number;
  }[],
): SheetData {
  const head = [
    'N°',
    'Matricule',
    'Prénom',
    'Nom',
    'Première ligne',
    'A1',
    'A2',
    'EF20U1',
    'EF40U1',
    'ES20U1',
    'ES60U1',
    'PS20U1',
    'DS20U1',
    'UEU1M',
    'UEU1C',
    'UEU1D',
    'B1',
    'EF20U2',
    'EF40U2',
    'ES20U2',
    'ES60U2',
    'PS20U2',
    'DS20U2',
    'UEU2M',
    'UEU2C',
    'UEU2D',
    'MS1',
    'Me1',
    'Cr1',
    'De1',
  ];
  const rows = students.map((s, i) => {
    const a1 = typeof s.a1 === 'number' ? s.a1 : 0;
    const ef1 = (2 * a1 + s.a2) / 3;
    const ps1 = 0.4 * ef1 + 0.6 * s.es1;
    const m1 = s.retake === undefined ? ps1 : Math.min(s.retake, 10);
    const m2 = 0.4 * s.b1 + 0.6 * s.es2;
    const ms = (2 * m1 + m2) / 3;
    const ok = m1 >= 10 && m2 >= 10;
    return [
      String(i + 1),
      `M${String(i + 1).padStart(3, '0')}`,
      `Prénom${i}`,
      `NOM${i}`,
      `Prénom${i} NOM${i}, né le 01/01/2000 à DAKAR`,
      typeof s.a1 === 'number' ? f(s.a1) : s.a1,
      f(s.a2),
      f(ef1),
      f(0.4 * ef1),
      f(s.es1),
      f(0.6 * s.es1),
      f(ps1),
      s.retake === undefined ? '' : '10.00',
      f(m1),
      m1 >= 10 ? '3,00' : '0,00',
      m1 >= 10 ? 'Validée' : 'Non validée',
      f(s.b1),
      f(s.b1),
      f(0.4 * s.b1),
      f(s.es2),
      f(0.6 * s.es2),
      f(m2),
      '',
      f(m2),
      m2 >= 10 ? '2,00' : '0,00',
      m2 >= 10 ? 'Validée' : 'Non validée',
      f(ms),
      '',
      ok ? '5,00' : '0,00',
      ok ? 'Validé' : 'Non validé',
    ];
  });
  return { name: 'Relevés_notes S1', rows: [head, ...rows] };
}

export const PROMOTION = [
  { a1: 12, a2: 14, es1: 11, b1: 13, es2: 12 },
  { a1: 15, a2: 9, es1: 13, b1: 10, es2: 16 },
  { a1: 8, a2: 17, es1: 14, b1: 15, es2: 11 },
  { a1: 16, a2: 12, es1: 9, b1: 12, es2: 14 },
  { a1: 11, a2: 11, es1: 15, b1: 9, es2: 13 },
  { a1: 6, a2: 7, es1: 5, b1: 14, es2: 15, retake: 4 },
  { a1: 13, a2: 16, es1: 12, b1: 11, es2: 10 },
];
