'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Search, Star } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ARTICLES } from '../content/articles';
import { img } from '../content/site';
import { articleDate } from './format';
import { SectionTitle } from './section-title';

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
    <p className="flex flex-wrap items-center gap-2.5 text-[12px] font-extrabold tracking-wide uppercase">
      <span className="flex items-center gap-1.5 text-[#36A900]">
        <CalendarDays className="size-3.5" /> {articleDate(date)}
      </span>
      <span className="rounded-full bg-[#F4EEFD] px-2.5 py-0.5 text-[11px] text-[#710B83]">
        Actu santé
      </span>
    </p>
  );
}

const card =
  'rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)]';
const greenButton = `${heading} inline-flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3 text-[14px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition group-hover:-translate-y-0.5 group-hover:from-[#710B83] group-hover:to-[#4C075D]`;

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
    <div className="mx-auto max-w-[1200px] px-5 pt-12 pb-16">
      {lead && (
        <Link
          href={`/actualites/${lead.slug}`}
          className={`${card} group relative grid overflow-hidden transition hover:shadow-[0_20px_40px_rgba(37,19,45,0.13)] md:grid-cols-[1.1fr_1fr]`}
        >
          <div className="relative min-h-[240px] overflow-hidden md:[clip-path:polygon(0_0,100%_0,88%_100%,0_100%)]">
            <img
              src={img(lead.cover)}
              alt=""
              className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.04]"
            />
            <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-[#36A900] px-3.5 py-1.5 font-[family-name:var(--font-poppins)] text-[12.5px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)]">
              <Star className="size-3.5 fill-white" /> Dernière actualité
            </span>
          </div>
          <div className="flex flex-col justify-center p-6 md:p-10">
            <Meta date={lead.date} />
            <h2
              className={`${heading} mt-4 text-[24px] leading-tight font-extrabold tracking-[-0.01em] text-[#4C075D] md:text-[30px]`}
            >
              {lead.title}
            </h2>
            <span
              className="mt-4 block h-[5px] w-24 rounded-full bg-gradient-to-r from-[#36A900] to-[#8BDB4C]"
              aria-hidden
            />
            <span className={`${greenButton} mt-6`}>
              Lire l’article <ArrowRight className="size-4" />
            </span>
          </div>
        </Link>
      )}

      {featured.length > 0 && (
        <section className="pt-14">
          <SectionTitle eyebrow="Actu santé">À la une</SectionTitle>
          <ul className="mt-6 grid gap-6 md:grid-cols-3">
            {featured.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className={`${card} group relative flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_20px_40px_rgba(37,19,45,0.13)]`}
                >
                  <div className="relative overflow-hidden">
                    <img
                      src={img(a.cover)}
                      alt=""
                      loading="lazy"
                      className="aspect-[16/10] w-full object-cover transition duration-500 group-hover:scale-[1.06]"
                    />
                    <svg
                      className="absolute inset-x-0 -bottom-px h-8 w-full"
                      viewBox="0 0 400 40"
                      preserveAspectRatio="none"
                      aria-hidden
                    >
                      <path d="M0 40 L0 22 C120 44 270 2 400 14 L400 40 Z" fill="#fff" />
                    </svg>
                  </div>
                  <div className="flex flex-1 flex-col p-5 pb-6">
                    <Meta date={a.date} />
                    <h3
                      className={`${heading} mt-3 text-[17px] leading-snug font-extrabold text-[#4C075D] group-hover:text-[#710B83]`}
                    >
                      {a.title}
                    </h3>
                    <span
                      className={`${heading} mt-auto inline-flex items-center gap-2 pt-5 text-[14.5px] font-extrabold text-[#278500]`}
                    >
                      Lire l’article{' '}
                      <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                    </span>
                  </div>
                  <span
                    className="absolute right-0 bottom-0 h-10 w-32 bg-gradient-to-r from-[#C9F28F]/20 to-[#36A900] [clip-path:polygon(100%_0,100%_100%,0_100%)]"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pt-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionTitle eyebrow="Archives">Toutes les actualités</SectionTitle>
          <label className="relative w-full sm:w-[340px]">
            <span className="sr-only">Rechercher une actualité</span>
            <Search className="absolute top-1/2 left-5 size-5 -translate-y-1/2 text-[#710B83]" />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher une actualité…"
              className="h-12 w-full rounded-full border border-[#EEE9F1] bg-white pr-5 pl-13 text-[15px] shadow-[0_4px_12px_rgba(44,22,48,0.04)] outline-none focus:border-[#710B83] focus:ring-4 focus:ring-[#F4EEFD]"
            />
          </label>
        </div>
        {current.length === 0 ? (
          <p className="mt-8 rounded-[22px] border border-dashed border-[#E4D5F5] bg-[#FBF8FE] p-8 text-center text-[16px] text-[#5F5866]">
            Aucune actualité ne correspond à votre recherche.
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {current.map((a) => (
              <li key={a.slug}>
                <Link
                  href={`/actualites/${a.slug}`}
                  className={`${card} group grid items-center gap-4 p-3 transition hover:border-[#E4D5F5] hover:shadow-[0_14px_30px_rgba(37,19,45,0.11)] sm:grid-cols-[150px_1fr_auto_auto]`}
                >
                  <img
                    src={img(a.cover)}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/9] w-full rounded-[14px] object-cover"
                  />
                  <p
                    className={`${heading} text-[16px] leading-snug font-extrabold text-[#4C075D] group-hover:text-[#710B83]`}
                  >
                    {a.title}
                  </p>
                  <Meta date={a.date} />
                  <span className="mr-2 grid size-10 place-items-center rounded-full bg-[#EEF9E6] text-[#278500] transition group-hover:bg-[#36A900] group-hover:text-white max-sm:hidden">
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
              className="grid size-10 place-items-center rounded-full border border-[#EEE9F1] bg-white text-[#4C075D] hover:border-[#710B83] disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                aria-current={n === page ? 'page' : undefined}
                onClick={() => setPage(n)}
                className={`grid size-10 place-items-center rounded-full font-[family-name:var(--font-poppins)] text-[15px] font-extrabold ${n === page ? 'bg-[#710B83] text-white shadow-[0_7px_18px_rgba(113,11,131,0.25)]' : 'border border-[#EEE9F1] bg-white text-[#4C075D] hover:border-[#710B83]'}`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              aria-label="Page suivante"
              disabled={page === pages}
              onClick={() => setPage((p) => p + 1)}
              className="grid size-10 place-items-center rounded-full border border-[#EEE9F1] bg-white text-[#4C075D] hover:border-[#710B83] disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
