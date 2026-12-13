'use client';
import { LIBRARY_KIND_LABELS, LIBRARY_KINDS, type LibraryKind } from '@educore/validation';
import { ArrowRight, ChevronDown, FileText, Headset, Search } from 'lucide-react';
import { useState } from 'react';
import { LibraryBrowser } from '@/components/library/library-browser';
import { ToastProvider } from '@/components/ui/toast';
import { SITE } from '../content/site';

const heading = 'font-[family-name:var(--font-poppins)]';

/**
 * Bibliothèque numérique sur le site (maquette validée) : grande recherche, filtre par type, catalogue d'EDUCORE
 * (vitrine sans connexion, lecture après connexion) et contact.
 */
export function SiteLibrary() {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<LibraryKind | ''>('');
  const [applied, setApplied] = useState({ q: '', kind: '' as LibraryKind | '' });
  const apply = () => setApplied({ q: q.trim(), kind });

  return (
    <>
      <div className="relative z-20 mx-auto -mt-9 max-w-[860px] px-5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          className="flex items-center gap-2 rounded-full bg-white p-2 pl-6 shadow-[0_16px_40px_rgba(42,11,82,0.18)]"
        >
          <Search className="size-6 shrink-0 text-[#278500]" />
          <label className="sr-only" htmlFor="library-q">
            Rechercher un ouvrage, un auteur, un thème
          </label>
          <input
            id="library-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un ouvrage, un auteur, un thème…"
            className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          />
          <button
            type="submit"
            aria-label="Rechercher"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-[#36A900] text-white hover:bg-[#278500]"
          >
            <Search className="size-5" />
          </button>
        </form>
      </div>

      <div className="mx-auto max-w-[1200px] px-5 pt-10">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          className="flex flex-wrap items-end gap-4 rounded-2xl bg-[#F4EEFD] p-5"
        >
          <label className="min-w-[220px] flex-1">
            <span
              className={`${heading} flex items-center gap-2 text-[15px] font-semibold text-[#710B83]`}
            >
              <FileText className="size-5" /> Type de ressource
            </span>
            <span className="relative mt-2 block">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as LibraryKind | '')}
                className="h-12 w-full appearance-none rounded-xl border border-[#E4D5F5] bg-white px-4 text-[15px] outline-none focus:border-[#710B83]"
              >
                <option value="">Tous les types</option>
                {LIBRARY_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {LIBRARY_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" />
            </span>
          </label>
          <button
            type="submit"
            className={`${heading} inline-flex h-12 items-center gap-2 rounded-xl bg-[#36A900] px-7 text-[15px] font-semibold text-white hover:bg-[#278500]`}
          >
            <Search className="size-5" /> Rechercher
          </button>
        </form>
      </div>

      <section className="mx-auto max-w-[1200px] px-5 py-10 font-sans text-base">
        <ToastProvider>
          <LibraryBrowser
            key={`${applied.q}|${applied.kind}`}
            variant="site"
            query={applied.q}
            kind={applied.kind}
            loginPath="/bibliotheque-numerique"
            publicSlug={SITE.institutionSlug}
          />
        </ToastProvider>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 pb-12">
        <div className="flex flex-wrap items-center gap-6 rounded-2xl bg-gradient-to-r from-[#710B83] to-[#4C075D] p-7 text-white">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15">
            <Headset className="size-8" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className={`${heading} text-[22px] font-bold`}>
              Besoin d’aide pour vos recherches ?
            </h2>
            <p className="mt-1 text-[15px] text-white/85">
              Une question sur la bibliothèque numérique ? Écrivez-nous.
            </p>
          </div>
          <a
            href={`mailto:${SITE.email}?subject=${encodeURIComponent('Bibliothèque numérique')}`}
            className={`${heading} inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-extrabold text-[14px] font-semibold text-[#710B83] hover:bg-[#36A900] hover:text-white`}
          >
            Contacter la bibliothèque <ArrowRight className="size-4" />
          </a>
        </div>
      </section>
    </>
  );
}
