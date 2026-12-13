'use client';
/* eslint-disable @next/next/no-img-element -- photos du site servies telles quelles depuis public */
import { ArrowRight, ChevronDown, GraduationCap, Search, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';

export interface CatalogItem {
  slug: string;
  code: string;
  title: string;
  option: string | null;
  kind: 'universitaire' | 'professionnel';
  level: string;
  years: string;
  image: string;
  /** Mensualité publiée (« 60 000 FCFA »). */
  monthly: string | null;
}

const heading = 'font-[family-name:var(--font-poppins)]';
const normalize = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Catalogue des formations : onglets (ancres), recherche et filtre par niveau, appliqués aussitôt. */
export function FormationsCatalog({ items }: { items: CatalogItem[] }) {
  const { t } = useT();
  const [q, setQ] = useState('');
  // Recherche lancée depuis la loupe de l'en-tête : /formations?q=…
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) setQ(initial);
  }, []);
  const [level, setLevel] = useState('');
  const levels = [...new Set(items.map((i) => i.level))];
  const shown = useMemo(
    () =>
      items.filter(
        (i) =>
          (!level || i.level === level) &&
          (!q || normalize(`${i.code} ${i.title} ${i.option ?? ''}`).includes(normalize(q))),
      ),
    [items, q, level],
  );
  const groups = [
    {
      key: 'universitaire',
      title: t.formations.university,
      icon: GraduationCap,
      list: shown.filter((i) => i.kind === 'universitaire'),
    },
    {
      key: 'professionnel',
      title: t.formations.professional,
      icon: Stethoscope,
      list: shown.filter((i) => i.kind === 'professionnel'),
    },
  ] as const;

  return (
    <div>
      <div className="flex flex-wrap justify-center gap-4">
        {groups.map((g, i) => (
          <a
            key={g.key}
            href={`#${g.key}`}
            className={`${heading} inline-flex items-center gap-3 rounded-xl px-7 py-3.5 text-[15px] font-semibold shadow-[0_10px_24px_rgba(42,11,82,0.12)] transition ${
              i === 0
                ? 'bg-gradient-to-r from-[#710B83] to-[#4C075D] text-white'
                : 'bg-white text-[#278500] ring-1 ring-[#E2D6F7] hover:ring-[#36A900]'
            }`}
          >
            <g.icon className="size-6" /> {g.title}
          </a>
        ))}
      </div>

      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="mt-6 grid gap-3 rounded-2xl bg-[#F4EEFD] p-4 md:grid-cols-[1.4fr_1fr_auto]"
      >
        <label className="relative">
          <span className="sr-only">{t.formations.search}</span>
          <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#278500]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t.formations.search}
            className="h-12 w-full rounded-xl border border-[#E4D5F5] bg-white pr-4 pl-12 text-[15px] outline-none focus:border-[#710B83]"
          />
        </label>
        <label className="relative">
          <span className="sr-only">{t.formations.level}</span>
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="h-12 w-full appearance-none rounded-xl border border-[#E4D5F5] bg-white px-4 text-[15px] outline-none focus:border-[#710B83]"
          >
            <option value="">{t.formations.allLevels}</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-[#4C075D]" />
        </label>
        <button
          type="submit"
          className={`${heading} inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#36A900] px-6 text-[15px] font-semibold text-white hover:bg-[#278500]`}
        >
          {t.formations.searchButton} <ArrowRight className="size-4" />
        </button>
      </form>

      {shown.length === 0 && (
        <p className="mt-10 text-center text-[16px] text-[#5F5866]">{t.formations.none}</p>
      )}

      {groups.map(
        (g) =>
          g.list.length > 0 && (
            <section key={g.key} id={g.key} className="scroll-mt-32 pt-12">
              <h2
                className={`${heading} flex items-center gap-4 text-[28px] font-bold text-[#710B83]`}
              >
                <span className="h-[4px] w-10 rounded-full bg-[#36A900]" aria-hidden />
                {g.title}
              </h2>
              <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {g.list.map((f, i) => (
                  <li
                    key={f.slug}
                    data-reveal
                    style={{ '--reveal-delay': `${(i % 3) * 110}ms` } as CSSProperties}
                  >
                    <Link
                      href={`/${f.slug}`}
                      className="site-glow group relative flex h-full flex-col rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#EEE9F1] transition hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(42,11,82,0.16)]"
                    >
                      <div className="relative overflow-hidden rounded-t-2xl">
                        <img
                          src={f.image}
                          alt={f.title}
                          loading="lazy"
                          className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <span
                          className="absolute inset-0 bg-gradient-to-t from-[#4C075D]/70 via-transparent to-transparent opacity-60 transition duration-500 group-hover:opacity-90"
                          aria-hidden
                        />
                        <span className="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[13px] font-bold text-[#278500] shadow backdrop-blur">
                          {f.code}
                        </span>
                        {f.monthly && (
                          <span className="absolute bottom-3 left-3 rounded-full bg-[#36A900] px-3 py-1 text-[13px] font-semibold text-white shadow-[0_6px_16px_rgba(34,163,58,0.4)]">
                            {f.monthly} {t.fee.perMonth}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-5 pb-6">
                        <p
                          className={`${heading} text-[17px] leading-snug font-bold text-[#710B83]`}
                        >
                          {f.title}
                          {f.option && <span className="block">– {f.option}</span>}
                        </p>
                        <p className="mt-2 flex items-center gap-2 text-[13.5px] text-[#5F5866]">
                          {f.kind === 'universitaire' ? (
                            <GraduationCap className="size-4 text-[#710B83]" />
                          ) : (
                            <Stethoscope className="size-4 text-[#710B83]" />
                          )}
                          {f.level} · {f.years}
                        </p>
                        <span
                          className={`${heading} mt-auto inline-flex items-center gap-2 pt-5 text-[14px] font-semibold text-[#278500]`}
                        >
                          {t.home.discoverOne}
                          <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                        </span>
                      </div>
                      <span
                        className="absolute right-0 bottom-0 size-12 rounded-br-2xl bg-gradient-to-br from-[#8EE08A] to-[#36A900] [clip-path:polygon(100%_0,100%_100%,0_100%)]"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}
