'use client';

import type { AcademicYearOption } from '@educore/validation';
import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Sélecteur d'année académique du header. Le choix est mémorisé dans la session côté serveur :
 * il est donc transmis à l'API à chaque requête, et conservé d'une page à l'autre.
 */
export function AcademicYearSelect() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useApi<{
    selected: AcademicYearOption | null;
    years: AcademicYearOption[];
  }>('/academic-years/options');

  if (error || !data || data.years.length === 0) return null;

  async function choose(year: AcademicYearOption) {
    const result = await apiFetch('/academic-years/select', { body: { academicYearId: year.id } });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(`Année ${year.name} sélectionnée.`);
    reload();
    router.refresh();
  }

  return (
    <Menu
      label="Année académique"
      trigger={(open) => (
        <span className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-sm text-navy hover:bg-surface">
          <CalendarDays className="size-4 text-primary" aria-hidden />
          <span className="font-medium">{data.selected?.name ?? 'Choisir une année'}</span>
          {data.selected?.isCurrent && (
            <span
              className="hidden size-1.5 rounded-full bg-success sm:block"
              title="Année courante"
            />
          )}
          <ChevronDown
            className={`size-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </span>
      )}
    >
      {(close) => (
        <>
          <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted">
            Année académique de travail
          </p>
          {data.years.map((y) => (
            <MenuItem
              key={y.id}
              active={y.id === data.selected?.id}
              icon={
                y.id === data.selected?.id ? (
                  <Check className="size-4" />
                ) : (
                  <span className="size-4" />
                )
              }
              onClick={() => {
                close();
                void choose(y);
              }}
            >
              <span className="flex items-center justify-between gap-3">
                {y.name}
                <span className="text-xs text-muted">
                  {y.isCurrent ? 'Courante' : y.status === 'closed' ? 'Clôturée' : ''}
                </span>
              </span>
            </MenuItem>
          ))}
        </>
      )}
    </Menu>
  );
}
