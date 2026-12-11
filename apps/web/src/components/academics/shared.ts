'use client';

import type { AcademicTreeDegree, AcademicYearOption } from '@educore/validation';
import { useApi } from '@/lib/use-api';

/** Années académiques (sélecteur du header) : l'année choisie sert de valeur par défaut des filtres. */
export function useYearOptions() {
  const { data } = useApi<{ selected: AcademicYearOption | null; years: AcademicYearOption[] }>(
    '/academic-years/options',
  );
  return { years: data?.years ?? [], selected: data?.selected ?? null, loaded: data !== null };
}

/** Arborescence diplômes → formations → niveaux (éléments actifs). */
export function useAcademicTree() {
  return useApi<AcademicTreeDegree[]>('/academics/tree');
}

/** Formations actives à plat, pour les listes de choix. */
export function programOptions(tree: AcademicTreeDegree[] | null) {
  return (tree ?? []).flatMap((d) =>
    d.programs.map((p) => ({ ...p, degreeName: d.name, degree: d })),
  );
}

/** Nombre décimal français : 1,5. */
export function frNumber(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return '—';
  return value.toLocaleString('fr-SN', { maximumFractionDigits: digits });
}
