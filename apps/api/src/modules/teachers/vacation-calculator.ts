import type { TeacherContractType, VacationLine } from '@educore/validation';

/** Heure validée d'un enseignant, telle que la lit le calcul (dates AAAA-MM-JJ). */
export interface CalcHours {
  id: string;
  date: string;
  minutes: number;
  /** Année académique de l'affectation : le service dû se décompte par année. */
  academicYearId: string;
  /** Déjà rattachée à un état de vacation (validé ou payé). */
  billed: boolean;
  /** Dans la période demandée. */
  inPeriod: boolean;
}

export interface CalcContract {
  id: string;
  type: TeacherContractType;
  startDate: string;
  endDate: string | null;
  hourlyRate: number | null;
  annualHours: number | null;
}

export interface VacationComputation {
  validatedMinutes: number;
  billableMinutes: number;
  amount: number;
  lines: VacationLine[];
  /** Heures rattachées à l'état (au moins une minute payable). */
  hoursIds: string[];
  warnings: string[];
}

/** Montant en FCFA entiers d'un volume de minutes à un taux horaire (arrondi au franc le plus proche). */
export function amountFor(hourlyRate: number, minutes: number): number {
  return Math.round((hourlyRate * minutes) / 60);
}

export function contractOn(contracts: CalcContract[], date: string): CalcContract | null {
  return contracts.find((c) => c.startDate <= date && (!c.endDate || c.endDate >= date)) ?? null;
}

const fmtHours = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};

/**
 * Calcul d'un état de vacation (D-35) :
 *  - seules les heures validées, non encore rattachées à un état, de la période, sont candidates ;
 *  - le contrat applicable est celui en vigueur à la date de l'heure ; sans contrat ou sans taux : non payable ;
 *  - pour un contrat permanent ou CDD avec service annuel, les premières heures validées de l'année académique
 *    (dans l'ordre chronologique, toutes périodes confondues) couvrent le service dû et ne sont pas payées ;
 *    seules les heures au-delà (complémentaires) le sont ;
 *  - un contrat de vacation paie toutes les heures ;
 *  - montant par contrat = arrondi(taux × minutes / 60), en FCFA entiers.
 * `hours` doit contenir toutes les heures validées de l'enseignant pour les années concernées jusqu'à la fin de
 * la période, triées par date puis par création.
 */
export function computeVacation(
  hours: CalcHours[],
  contracts: CalcContract[],
): VacationComputation {
  const consumed = new Map<string, number>();
  const perContract = new Map<string, { contract: CalcContract; minutes: number }>();
  const hoursIds: string[] = [];
  const warnings = new Set<string>();
  let validatedMinutes = 0;
  let noContract = 0;
  let noRate = 0;
  let inService = 0;

  for (const h of hours) {
    const contract = contractOn(contracts, h.date);
    const service =
      contract && contract.type !== 'adjunct' && contract.annualHours
        ? contract.annualHours * 60
        : 0;
    const before = consumed.get(h.academicYearId) ?? 0;
    consumed.set(h.academicYearId, before + h.minutes);
    if (!h.inPeriod || h.billed) continue;

    validatedMinutes += h.minutes;
    if (!contract) {
      noContract += h.minutes;
      continue;
    }
    const left = Math.max(0, service - before);
    const covered = Math.min(h.minutes, left);
    const billable = h.minutes - covered;
    inService += covered;
    if (billable === 0) continue;
    if (!contract.hourlyRate) {
      noRate += billable;
      continue;
    }
    const line = perContract.get(contract.id) ?? { contract, minutes: 0 };
    line.minutes += billable;
    perContract.set(contract.id, line);
    hoursIds.push(h.id);
  }

  if (noContract) {
    warnings.add(`${fmtHours(noContract)} sans contrat en vigueur à leur date : non payées.`);
  }
  if (noRate) warnings.add(`${fmtHours(noRate)} sur un contrat sans taux horaire : non payées.`);
  if (inService) warnings.add(`${fmtHours(inService)} couvertes par le service annuel dû.`);

  const lines: VacationLine[] = [...perContract.values()].map(({ contract, minutes }) => ({
    contractId: contract.id,
    contractType: contract.type,
    hourlyRate: contract.hourlyRate ?? 0,
    minutes,
    amount: amountFor(contract.hourlyRate ?? 0, minutes),
  }));
  return {
    validatedMinutes,
    billableMinutes: lines.reduce((s, l) => s + l.minutes, 0),
    amount: lines.reduce((s, l) => s + l.amount, 0),
    lines,
    hoursIds,
    warnings: [...warnings],
  };
}

/** Volume en heures décimales (arrondi au centième) à partir de minutes. */
export function toHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

/** Volume horaire d'une affectation : prévu, fait (validé), en attente, restant (jamais négatif). */
export function hourVolume(plannedHours: number, validatedMinutes: number, pendingMinutes: number) {
  const done = toHours(validatedMinutes);
  return {
    planned: plannedHours,
    done,
    pending: toHours(pendingMinutes),
    remaining: Math.max(0, Math.round((plannedHours - done) * 100) / 100),
  };
}

/** Heures complémentaires : heures validées de l'année au-delà du service dû (0 sans service). */
export function overtimeHours(serviceHours: number | null, doneHours: number): number {
  if (serviceHours === null) return 0;
  return Math.max(0, Math.round((doneHours - serviceHours) * 100) / 100);
}
