'use client';
import { useTr } from '../i18n/client';
import { useState, type ReactNode } from 'react';

const TABS = [
  { key: 'presentation', label: 'Présentation' },
  { key: 'admission', label: 'Admission' },
  { key: 'outlets', label: 'Débouchés' },
] as const;

/** Onglets d'une fiche formation (Présentation, Admission, Débouchés) sur la bande violette. */
export function FormationTabs(panels: Record<(typeof TABS)[number]['key'], ReactNode>) {
  const T = useTr();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('presentation');
  return (
    <>
      <div className="bg-[#B530F5]">
        <div
          role="tablist"
          aria-label={T('Fiche de la formation')}
          className="mx-auto flex max-w-[1140px] gap-2 overflow-x-auto px-4"
        >
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`shrink-0 border-b-4 px-5 py-5 sm:px-8 sm:py-6 font-[family-name:var(--font-poppins)] text-[16px] font-semibold text-white transition ${
                tab === t.key ? 'border-[#0ABA00]' : 'border-transparent hover:border-white/50'
              }`}
            >
              {T(t.label)}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" className="mx-auto max-w-[1140px] px-4 py-12">
        {panels[tab]}
      </div>
    </>
  );
}
