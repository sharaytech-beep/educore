'use client';

import type { CampusOption } from '@educore/validation';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Menu, MenuItem } from '@/components/ui/menu';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Sélecteur de campus du header, affiché seulement si l'établissement a plusieurs campus actifs. Le choix est
 * mémorisé dans la session côté serveur et sert de filtre par défaut aux listes (classes, étudiants, départements,
 * salles) ; « Tous les campus » retire ce filtre.
 */
export function CampusSelect() {
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useApi<{
    selected: CampusOption | null;
    campuses: CampusOption[];
  }>('/campuses/options');

  if (error || !data || data.campuses.length < 2) return null;

  async function choose(campus: CampusOption | null) {
    const result = await apiFetch('/campuses/select', { body: { campusId: campus?.id ?? null } });
    if (!result.ok) {
      toast.error(result.error.message);
      return;
    }
    toast.success(campus ? `Campus ${campus.name} sélectionné.` : 'Tous les campus.');
    reload();
    router.refresh();
  }

  const options: (CampusOption | null)[] = [null, ...data.campuses];

  return (
    <Menu
      label="Campus"
      trigger={(open) => (
        <span className="flex items-center gap-2 whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-sm text-navy hover:bg-surface">
          <MapPin className="size-4 text-primary" aria-hidden />
          <span className="max-w-32 truncate font-medium">
            {data.selected?.name ?? 'Tous les campus'}
          </span>
          <ChevronDown
            className={`size-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </span>
      )}
    >
      {(close) => (
        <>
          <p className="px-2.5 pb-1.5 pt-1 text-xs font-medium text-muted">Campus de travail</p>
          {options.map((c) => {
            const active = (c?.id ?? null) === (data.selected?.id ?? null);
            return (
              <MenuItem
                key={c?.id ?? 'all'}
                active={active}
                icon={active ? <Check className="size-4" /> : <span className="size-4" />}
                onClick={() => {
                  close();
                  void choose(c);
                }}
              >
                <span className="flex items-center justify-between gap-3">
                  {c ? c.name : 'Tous les campus'}
                  {c && <span className="text-xs text-muted">{c.code}</span>}
                </span>
              </MenuItem>
            );
          })}
        </>
      )}
    </Menu>
  );
}
