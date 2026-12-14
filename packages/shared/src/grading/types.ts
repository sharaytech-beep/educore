/**
 * Règle de calcul des notes (stockée en base, table `grading_rules`, champ `config`), version 1.
 * Le schéma Zod qui la valide est dans `@educore/validation` (`gradingConfigSchema`).
 * Toutes les notes et tous les seuils sont exprimés sur le barème (`scale.max`, 20 en général).
 */
export type GradingSystem = 'lmd' | 'classic';
export type RoundingMode = 'half_up' | 'truncate' | 'none';
export type WeightBasis = 'coefficient' | 'credits';
export type ComponentLevel = 'subject' | 'unit';

export interface GradingConfig {
  version: 1;
  /** LMD : UE, crédits, compensation, capitalisation. Classique : moyennes pondérées par coefficients. */
  system: GradingSystem;
  scale: {
    /** Note maximale (20, 100…). */
    max: number;
    /** Décimales des moyennes calculées. */
    decimals: number;
    /** Arrondi appliqué à chaque moyenne calculée (matière, UE, période, année). */
    rounding: RoundingMode;
  };
  /**
   * Composantes de la note (contrôle continu, examen…) et leur poids. `level` : notée dans chaque matière (défaut)
   * ou une seule fois pour l'UE (examen d'UE). Avec au moins une composante d'UE, la moyenne de l'UE est
   * Σ poids × note / Σ poids, où la part « matières » est la moyenne des matières (pondérée selon `unit.average`).
   */
  assessments: { key: string; label: string; weight: number; level?: ComponentLevel }[];
  /** Composante non saisie : comptée 0, ignorée (les autres sont repondérées) ou matière incomplète. */
  missingAssessment: 'zero' | 'ignore' | 'incomplete';
  subject: {
    /** Moyenne à partir de laquelle une matière est acquise. */
    passMark: number;
    /** Note éliminatoire : en dessous, ni l'UE ni la période ne peuvent être validées par compensation. */
    eliminatoryMark: number | null;
  };
  /** Unités d'enseignement (système LMD). */
  unit: {
    /** Pondération des matières dans la moyenne de l'UE. */
    average: WeightBasis;
    passMark: number;
    /** Compensation entre les matières d'une UE (sinon chaque matière doit être acquise). */
    compensation: boolean;
  };
  /** Semestre ou trimestre. */
  period: {
    /** Pondération : des UE (LMD) ou des matières (classique). */
    average: WeightBasis;
    passMark: number;
    /** Compensation entre UE d'une même période (LMD). */
    compensation: boolean;
    /** Moyenne d'UE minimale pour qu'elle soit compensée (null : pas de plancher). */
    compensationFloor: number | null;
  };
  year: {
    passMark: number;
    /** Compensation entre les périodes de l'année (S1 et S2 en LMD). */
    compensation: boolean;
    /**
     * Passage avec dettes (LMD) : pourcentage minimal des crédits de l'année pour passer au niveau suivant sans les
     * avoir tous. null : tous les crédits sont exigés.
     */
    conditionalCreditsPercent: number | null;
    /**
     * Poids des périodes dans la moyenne annuelle : selon la pondération des périodes (somme des crédits ou
     * coefficients de leurs UE ; défaut) ou à égalité (moyenne simple des semestres).
     */
    periodWeight?: 'basis' | 'equal';
  };
  /** Les UE validées restent acquises en cas de redoublement (LMD). */
  capitalizeUnits: boolean;
  /**
   * Seconde session (rattrapage) : meilleure note, remplacement, note de rattrapage plafonnée (meilleure des deux),
   * ou remplacement plafonné (la note de rattrapage, même plus basse, remplace la première et ne dépasse pas le plafond).
   */
  retake: {
    policy: 'best' | 'replace' | 'capped' | 'replace_capped';
    cap: number | null;
    /** Rattrapage par matière (défaut) ou une note par UE, appliquée à la moyenne de l'UE. */
    level?: ComponentLevel;
  };
}

/** Une note saisie : nombre ou décimal en texte ; 'ABS' = absent (compte 0) ; null = non saisie. */
export type MarkValue = number | string | 'ABS' | null;

export interface GradingSubject {
  id: string;
  label: string;
  coefficient: number;
  credits: number;
}

export interface GradingUnit {
  id: string;
  label: string;
  credits: number;
  coefficient: number;
  subjects: GradingSubject[];
  /** UE capitalisée lors d'une année précédente : acquise, avec sa moyenne d'alors. */
  capitalizedAverage?: number | string | null;
}

export interface GradingPeriod {
  id: string;
  label: string;
  units: GradingUnit[];
}

export interface GradingInput {
  periods: GradingPeriod[];
  /** Notes par matière puis par composante (clé de `assessments`). */
  marks: Record<string, Record<string, MarkValue> | undefined>;
  /** Notes de seconde session, par matière. */
  retakeMarks?: Record<string, MarkValue | undefined>;
  /** Notes des composantes d'UE, par UE puis par composante. */
  unitMarks?: Record<string, Record<string, MarkValue> | undefined>;
  /** Notes de seconde session par UE (rattrapage d'UE). */
  unitRetakeMarks?: Record<string, MarkValue | undefined>;
}

export type SubjectStatus = 'validated' | 'failed' | 'incomplete';
export type UnitStatus = 'validated' | 'compensated' | 'capitalized' | 'failed' | 'incomplete';
export type PeriodStatus = 'validated' | 'compensated' | 'failed' | 'incomplete';
export type YearDecision = 'admitted' | 'admitted_with_debts' | 'repeat' | 'incomplete';

export interface SubjectResult {
  id: string;
  label: string;
  /** Moyenne retenue (après rattrapage éventuel), arrondie selon la règle. */
  average: number | null;
  /** Moyenne de première session. */
  firstSessionAverage: number | null;
  retakeApplied: boolean;
  eliminatory: boolean;
  status: SubjectStatus;
  /** Notes des composantes de matière (barème de la règle ; ABS compté 0). */
  marks: Record<string, number | null>;
}

/** Composante dans le calcul d'une UE : note (moyenne des matières pour une composante de matière) et part. */
export interface UnitComponentResult {
  key: string;
  label: string;
  level: ComponentLevel;
  /** Part de la composante dans la note de l'UE, en pourcentage. */
  share: number;
  mark: number | null;
  /** Note × part (ex. 12 × 40 % = 4,80). */
  weighted: number | null;
}

export interface UnitResult {
  id: string;
  label: string;
  average: number | null;
  credits: number;
  creditsEarned: number;
  status: UnitStatus;
  subjects: SubjectResult[];
  /** Moyenne de première session de l'UE. */
  firstSessionAverage: number | null;
  /** Note de rattrapage d'UE retenue, et si elle a été appliquée. */
  retakeMark: number | null;
  retakeApplied: boolean;
  /** Détail par composante (présent quand la règle a des composantes ou un rattrapage d'UE). */
  components: UnitComponentResult[] | null;
}

export interface PeriodResult {
  id: string;
  label: string;
  average: number | null;
  credits: number;
  creditsEarned: number;
  status: PeriodStatus;
  units: UnitResult[];
}

export interface GradingResult {
  system: GradingSystem;
  average: number | null;
  credits: number;
  creditsEarned: number;
  decision: YearDecision;
  periods: PeriodResult[];
  /** Explications en français, dans l'ordre du calcul (simulateur). */
  notes: string[];
}
