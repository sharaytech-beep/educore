'use client';
import { BookOpenText, BriefcaseMedical, ClipboardCheck, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useT } from '../i18n/client';

const TABS: ReadonlyArray<{ key: 'presentation' | 'admission' | 'outlets'; icon: LucideIcon }> = [
  { key: 'presentation', icon: BookOpenText },
  { key: 'admission', icon: ClipboardCheck },
  { key: 'outlets', icon: BriefcaseMedical },
];

/** Onglets d'une fiche formation (Présentation, Admission, Débouchés) en pastilles ; le contenu apparaît en fondu. */
export function FormationTabs(panels: Record<(typeof TABS)[number]['key'], ReactNode>) {
  const { t } = useT();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('presentation');
  return (
    <>
      <div
        role="tablist"
        aria-label={t.formations.tabsLabel}
        className="inline-flex max-w-full gap-1.5 overflow-x-auto rounded-full border border-[#EEE9F1] bg-white p-1.5 shadow-[0_6px_18px_rgba(44,22,48,0.05)]"
      >
        {TABS.map(({ key, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-2.5 font-[family-name:var(--font-poppins)] text-[14.5px] font-extrabold transition duration-300 sm:px-6 ${
                active
                  ? 'bg-[#710B83] text-white shadow-[0_7px_18px_rgba(113,11,131,0.25)]'
                  : 'text-[#4C075D] hover:bg-[#F4EEFD]'
              }`}
            >
              <Icon className="size-4" />
              {t.formations.tabs[key]}
            </button>
          );
        })}
      </div>
      <div key={tab} role="tabpanel" className="site-rise pt-8">
        {panels[tab]}
      </div>
    </>
  );
}
