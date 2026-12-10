'use client';

import type { AcademicYearOption } from '@educore/validation';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { useApi } from '@/lib/use-api';

/**
 * Sélecteur d'année académique du header. Le choix est mémorisé dans la session côté serveur :
 * il est donc transmis à l'API à chaque requête, et conservé d'une page à l'autre.
 */
export function AcademicYearSelect() {
  const router = useRouter();
  const { data, error, reload } = useApi<{
    selected: AcademicYearOption | null;
    years: AcademicYearOption[];
  }>('/academic-years/options');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  if (error || !data || data.years.length === 0) return null;

  async function choose(id: string) {
    setSaving(true);
    setFailed(null);
    const result = await apiFetch('/academic-years/select', { body: { academicYearId: id } });
    setSaving(false);
    if (!result.ok) {
      setFailed(result.error.message);
      return;
    }
    reload();
    router.refresh();
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-white/70">Année</span>
      <select
        className="h-8 rounded-md bg-white/10 px-2 text-white ring-1 ring-white/20 [&>option]:text-navy"
        value={data.selected?.id ?? ''}
        disabled={saving}
        onChange={(e) => void choose(e.target.value)}
        title={failed ?? 'Année académique de travail'}
        aria-invalid={failed ? true : undefined}
      >
        {!data.selected && <option value="">Choisir…</option>}
        {data.years.map((y) => (
          <option key={y.id} value={y.id}>
            {y.name}
            {y.isCurrent ? ' (courante)' : y.status === 'closed' ? ' (clôturée)' : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
