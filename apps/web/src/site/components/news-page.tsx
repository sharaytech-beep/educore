'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ARTICLES } from '../content/articles';
import { img } from '../content/site';
import { articleDate } from './format';

const heading = 'font-[family-name:var(--font-poppins)]';
const PAGE = 8;
const normalize = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function Meta({ date }: { date: string }) {
  return (
    <p className="flex flex-wrap items-center gap-3 text-[13.5px] text-[#54595F]">
      <span className="flex items-center gap-1.5">
        <CalendarDays className="size-4 text-[#561C96]" /> {articleDate(date)}
      </span>
      <span className="h-4 w-px bg-[#DCCBF7]" aria-hidden />
      <span className="rounded-full bg-[#E9F8E7] px-2.5 py-0.5 text-[12.5px] font-semibold text-[#18862F]">
        Actu santé
      </span>
    </p>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <h2 className={`${heading} flex items-center gap-4 text-[28px] font-bold text-[#561C96]`}>
      <span className="h-[4px] w-10 rounded-full bg-[#22A33A]" aria-hidden />
      {children}
    </h2>
  );
}

/** Actualités (maquette validée) : article principal, « À la une », puis la liste complète avec recherche. */
export function NewsPage() {
  const [lead, ...rest] = ARTICLES;
  const featured = rest.slice(0, 3);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const filtered = useMemo(
    () =>
      ARTICLES.filter(
        (a) => !q || normalize(`${a.title} ${plain(a.excerpt)}`).includes(normalize(q)),
      ),
    [q],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = filtered.slice((page - 1) * PAGE, page * PAGE);

  return (
    <div className="mx-auto max-w-[1200px] px-5 py-10">
      {lead && (
        <Link
          href={`/actualites/${lead.slug}`}
          className="group grid overflow-hidden rounded-2xl bg-gradient-to-r from-white to-[#F1E8FD] shadow-[0_14px_34px_rgba(42,11,82,0.1)] ring-1 ring-[#F1EAFB] md:grid-cols-[1fr_1.1fr]"
        >
          <div className="overflow-hidden p-3 md:p-4">
            <img
              src={img(lead.cover)}
              alt=""
              className="aspect-[16/10] w-full rounded-xl object-cover transition duration-500 group-hover:scale-[1.02]"
            />
          </div>
          <div className="flex flex-col justify-center p-6 md:p-10">
            <Meta date={lead.date} />
            <h2
              className={`${heading} mt-4 text-[26px] leading-tight font-bold text-[#561C96] md:text-[32px]`}
            >
              {lead.title}
            </h2>
            <span className="mt-4 block h-[3px] w-20 rounded-full bg-[#22A33A]" aria-hidden />
            <span
              className={`${heading} mt-6 inline-flex w-fit items-center gap-2 rounded-lg bg-[#22A33A] px-6 py-3 text-[15px] font-semibold text-white transition group-hover:bg-[#18862F]`}
            >
              Lire l’article <ArrowRight className="size-4" />
            </span>
          </div>
        </Link>
      )}

      {featured.length > 0 && (
        <section className="pt-12">
          <SectionTitle>À la une</SectionTitle>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {featured.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className="group relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_12px_30px_rgba(42,11,82,0.1)] ring-1 ring-[#F1EAFB] transition hover:-translate-y-1"
                >
                  <img
                    src={img(a.cover)}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="flex flex-1 flex-col p-5 pb-6">
                    <h3 className={`${heading} text-[17px] leading-snug font-bold text-[#561C96]`}>
                      {a.title}
                    </h3>
                    <div className="mt-4">
                      <Meta date={a.date} />
                    </div>
                    <span
                      className={`${heading} mt-auto inline-flex items-center gap-2 pt-5 text-[15px] font-semibold text-[#18862F]`}
                    >
                      Lire l’article{' '}
                      <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                    </span>
                  </div>
                  <span
                    className="absolute right-0 bottom-0 size-12 bg-gradient-to-br from-[#8EE08A] to-[#22A33A] [clip-path:polygon(100%_0,100%_100%,0_100%)]"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pt-12">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F1E8FD] p-4">
          <SectionTitle>Toutes les actualités</SectionTitle>
          <label className="relative w-full sm:w-[340px]">
            <span className="sr-only">Rechercher une actualité</span>
            <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-[#18862F]" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher une actualité…"
              className="h-11 w-full rounded-xl border border-[#DCCBF7] bg-white pr-4 pl-12 text-[15px] outline-none focus:border-[#561C96]"
            />
          </label>
        </div>
        {current.length === 0 ? (
          <p className="mt-8 text-center text-[16px] text-[#54595F]">
            Aucune actualité ne correspond à votre recherche.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {current.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className="group grid items-center gap-4 rounded-2xl bg-white p-3 shadow-[0_8px_22px_rgba(42,11,82,0.08)] ring-1 ring-[#F1EAFB] sm:grid-cols-[150px_1fr_auto_auto]"
                >
                  <img
                    src={img(a.cover)}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/9] w-full rounded-xl object-cover"
                  />
                  <p
                    className={`${heading} text-[16px] leading-snug font-semibold text-[#561C96] group-hover:text-[#18862F]`}
                  >
                    {a.title}
                  </p>
                  <Meta date={a.date} />
                  <span className="grid size-10 place-items-center rounded-full border border-[#22A33A] text-[#18862F] transition group-hover:bg-[#22A33A] group-hover:text-white max-sm:hidden">
                    <ArrowRight className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-6 flex justify-center gap-2">
            <button
              type="button"
              aria-label="Page précédente"
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
              className="grid size-10 place-items-center rounded-lg bg-white ring-1 ring-[#DCCBF7] disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-current={n === page ? 'page' : undefined}
                onClick={() => setPage(n)}
                className={`grid size-10 place-items-center rounded-lg text-[15px] ${n === page ? 'bg-[#561C96] text-white' : 'bg-white ring-1 ring-[#DCCBF7]'}`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              aria-label="Page suivante"
              disabled={page === pages}
              onClick={() => setPage((p) => p + 1)}
              className="grid size-10 place-items-center rounded-lg bg-white ring-1 ring-[#DCCBF7] disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
