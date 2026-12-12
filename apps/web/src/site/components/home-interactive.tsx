'use client';
/* eslint-disable @next/next/no-img-element -- photos du site servies telles quelles depuis public */
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type MouseEvent } from 'react';

export interface HomeFormation {
  slug: string;
  code: string;
  title: string;
  level: string;
  years: string;
  summary: string;
  image: string;
}

const TABS = [
  { key: 'universitaire', label: 'Universitaires' },
  { key: 'professionnel', label: 'Professionnelles' },
  { key: 'continue', label: 'Continues' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/**
 * Index des formations, présenté comme un sommaire : une ligne par programme ; au survol (souris), la photo de la
 * formation suit le pointeur. Sur écran tactile, vignette à gauche.
 */
export function FormationsIndex({
  universitaire,
  professionnel,
}: {
  universitaire: HomeFormation[];
  professionnel: HomeFormation[];
}) {
  const [tab, setTab] = useState<TabKey>('universitaire');
  const [hover, setHover] = useState<HomeFormation | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const list =
    tab === 'universitaire' ? universitaire : tab === 'professionnel' ? professionnel : [];
  const counts = { universitaire: universitaire.length, professionnel: professionnel.length };

  const follow = (e: MouseEvent) => {
    const el = preview.current;
    if (el) el.style.transform = `translate(${e.clientX + 28}px, ${e.clientY - 120}px)`;
  };

  return (
    <div onMouseMove={follow}>
      <div
        role="tablist"
        aria-label="Catégories de formations"
        className="flex flex-wrap gap-x-8 gap-y-2"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`border-b-2 pb-2 text-[15px] transition ${
              tab === t.key
                ? 'border-[#670CD7] font-medium text-[#16112B]'
                : 'border-transparent text-[#6B6780] hover:text-[#16112B]'
            }`}
          >
            {t.label}
            {t.key !== 'continue' && (
              <sup className="ml-1 text-[11px] text-[#8A8698]">
                {String(counts[t.key]).padStart(2, '0')}
              </sup>
            )}
          </button>
        ))}
      </div>

      {tab === 'continue' ? (
        <div className="mt-10 grid gap-8 border-t border-[#16112B] pt-10 md:grid-cols-[1fr_1fr]">
          <p className="font-[family-name:var(--font-serif)] text-[28px] leading-snug font-light text-[#16112B] md:text-[34px]">
            Des modules pour les professionnels de santé qui veulent mettre à jour leurs
            compétences.
          </p>
          <div className="md:justify-self-end md:self-end">
            <Link
              href="/formations-continues"
              className="inline-flex items-center gap-2 border-b border-[#16112B] pb-1 text-[15px] font-medium text-[#16112B] hover:border-[#670CD7] hover:text-[#670CD7]"
            >
              Voir les formations continues <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-10 border-t border-[#16112B]">
          {list.map((f, i) => (
            <li key={f.slug} className="border-b border-[#E6E2DA]">
              <Link
                href={`/${f.slug}`}
                onMouseEnter={() => setHover(f)}
                onMouseLeave={() => setHover(null)}
                className="group grid grid-cols-[72px_1fr_auto] items-center gap-5 py-6 md:grid-cols-[60px_110px_1fr_220px_40px] md:gap-8 md:py-8"
              >
                <span className="hidden text-[13px] text-[#8A8698] md:block">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <img
                  src={f.image}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full object-cover md:hidden"
                />
                <span className="hidden text-[13px] font-semibold tracking-[0.12em] text-[#670CD7] md:block">
                  {f.code}
                </span>
                <span>
                  <span className="block font-[family-name:var(--font-serif)] text-[21px] leading-snug font-light text-[#16112B] transition group-hover:text-[#670CD7] md:text-[28px]">
                    {f.title}
                  </span>
                  <span className="mt-1 block text-[13px] text-[#6B6780] md:hidden">
                    {f.level} · {f.years}
                  </span>
                </span>
                <span className="hidden text-[14px] text-[#6B6780] md:block">
                  {f.level}
                  <br />
                  {f.years}
                </span>
                <ArrowUpRight className="size-5 text-[#16112B] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#670CD7]" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div
        ref={preview}
        aria-hidden
        className={`pointer-events-none fixed top-0 left-0 z-30 hidden w-[300px] transition-opacity duration-200 [@media(hover:hover)]:block ${
          hover ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {hover && (
          <div className="bg-white p-2 shadow-[0_30px_60px_rgba(22,17,43,0.25)]">
            <img src={hover.image} alt="" className="aspect-[4/5] w-full object-cover" />
            <p className="mt-2 line-clamp-3 px-1 pb-1 text-[13px] leading-5 text-[#4A4660]">
              {hover.summary}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pellicule de photos du campus : défilement horizontal (glisser, molette, flèches), légendes numérotées. */
export function CampusStrip({ photos }: { photos: Array<{ src: string; alt: string }> }) {
  const track = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) =>
    track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div>
      <ul
        ref={track}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((p, i) => (
          <li
            key={p.src}
            className={`shrink-0 snap-start ${i % 3 === 0 ? 'w-[82vw] md:w-[620px]' : 'w-[64vw] md:w-[400px]'}`}
          >
            <img
              src={p.src}
              alt={p.alt}
              loading="lazy"
              className="h-[300px] w-full object-cover md:h-[440px]"
            />
            <p className="mt-3 flex gap-3 text-[13px] text-[#6B6780]">
              <span className="text-[#16112B]">{String(i + 1).padStart(2, '0')}</span>
              {p.alt}
            </p>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex gap-2">
        {(
          [
            [-1, 'Photos précédentes', ArrowLeft],
            [1, 'Photos suivantes', ArrowRight],
          ] as const
        ).map(([dir, label, Icon]) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            onClick={() => scroll(dir)}
            className="grid size-12 place-items-center rounded-full border border-[#16112B] text-[#16112B] transition hover:bg-[#16112B] hover:text-white"
          >
            <Icon className="size-5" />
          </button>
        ))}
      </div>
    </div>
  );
}
