'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useTransition, type ReactNode } from 'react';
import { DICTS, LANGS, LANG_COOKIE, LANG_LABELS, type Dict, type Lang } from './dict';
import { translator, type Tr } from './tr';

const LangContext = createContext<Lang>('fr');

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

/** Traducteur du texte français vers la langue choisie, pour les composants client du site. */
export function useTr(): Tr {
  return translator(useContext(LangContext));
}

/** Textes de la langue choisie, pour les composants client du site. */
export function useT(): { lang: Lang; t: Dict } {
  const lang = useContext(LangContext);
  return { lang, t: DICTS[lang] };
}

/** Sélecteur FR / EN : mémorise le choix un an et recharge la page dans la langue choisie. */
export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const choose = (l: Lang) => {
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  };
  return (
    <div
      role="group"
      aria-label={t.lang.choose}
      className={`inline-flex items-center rounded-full p-0.5 text-[12px] font-semibold ${
        dark ? 'bg-white/10 ring-1 ring-white/15' : 'bg-[#F1E8FD]'
      } ${pending ? 'opacity-60' : ''}`}
    >
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          title={LANG_LABELS[l].name}
          aria-pressed={lang === l}
          onClick={() => choose(l)}
          className={`rounded-full px-2.5 py-1 transition ${
            lang === l
              ? dark
                ? 'bg-white text-[#2A0B52]'
                : 'bg-[#561C96] text-white'
              : dark
                ? 'text-white/80 hover:text-white'
                : 'text-[#561C96] hover:bg-white'
          }`}
        >
          {LANG_LABELS[l].short}
        </button>
      ))}
    </div>
  );
}
