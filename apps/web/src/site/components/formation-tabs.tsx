'use client';
import { useState, type ReactNode } from 'react';

const TABS = [
  { key: 'presentation', label: 'Présentation' },
  { key: 'admission', label: 'Admission' },
  { key: 'outlets', label: 'Débouchés' },
] as const;

/** Onglets d'une fiche formation (Présentation, Admission, Débouchés) sur la bande violette du logo ; le contenu apparaît en fondu. */
export function FormationTabs(panels: Record<(typeof TABS)[number]['key'], ReactNode>) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('presentation');
  return (
    <>
      <div className="relative bg-gradient-to-r from-[#561C96] via-[#4A1585] to-[#3B0F73]">
        <span className="site-crosses absolute inset-0 opacity-60" aria-hidden />
        <div
          role="tablist"
          aria-label="Fiche de la formation"
          className="relative mx-auto flex max-w-[1140px] gap-2 overflow-x-auto px-4"
        >
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              type="button"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`shrink-0 border-b-4 px-8 py-6 font-[family-name:var(--font-poppins)] text-[16px] font-semibold transition duration-300 ${
                tab === t.key
                  ? 'border-[#22A33A] bg-white/10 text-white'
                  : 'border-transparent text-white/75 hover:border-white/40 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div key={tab} role="tabpanel" className="site-rise mx-auto max-w-[1140px] px-4 py-12">
        {panels[tab]}
      </div>
    </>
  );
}
