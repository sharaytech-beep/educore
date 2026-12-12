'use client';
/* eslint-disable @next/next/no-img-element -- photos du site servies telles quelles depuis public */
import { ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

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
  { key: 'universitaire', label: 'Formations universitaires' },
  { key: 'professionnel', label: 'Formations professionnelles' },
  { key: 'continue', label: 'Formations continues' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** Formations de l'accueil, par catégorie (onglets accessibles au clavier). */
export function FormationsExplorer({
  universitaire,
  professionnel,
}: {
  universitaire: HomeFormation[];
  professionnel: HomeFormation[];
}) {
  const [tab, setTab] = useState<TabKey>('universitaire');
  const list =
    tab === 'universitaire' ? universitaire : tab === 'professionnel' ? professionnel : [];
  return (
    <div>
      <div
        role="tablist"
        aria-label="Catégories de formations"
        className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-full px-5 py-2.5 text-[14px] font-medium transition ${
              tab === t.key
                ? 'bg-[#1E0B3D] text-white'
                : 'bg-white text-[#3B3552] ring-1 ring-[#E2D6F7] hover:ring-[#670CD7]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'continue' ? (
        <div className="mt-8 grid overflow-hidden rounded-3xl bg-white ring-1 ring-[#EEE9F6] md:grid-cols-[1fr_1.1fr]">
          <img
            src="/images/iupsante/web/campus-tp-soins.webp"
            alt="Professionnels en formation pratique"
            loading="lazy"
            className="h-64 w-full object-cover md:h-full"
          />
          <div className="p-8 md:p-12">
            <p className="text-[13px] font-semibold tracking-[2px] text-[#0A9A00] uppercase">
              Professionnels de santé
            </p>
            <h3 className="mt-3 font-[family-name:var(--font-poppins)] text-[26px] leading-tight font-semibold text-[#1E0B3D]">
              Formations continues
            </h3>
            <p className="mt-4 text-[16px] leading-7 text-[#4B4563]">
              Des modules pour mettre à jour vos compétences et accompagner l’évolution de votre
              pratique professionnelle.
            </p>
            <Link
              href="/formations-continues"
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#670CD7] px-6 py-3 text-[14px] font-semibold text-white transition hover:bg-[#5208B0]"
            >
              Découvrir les formations continues <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((f) => (
            <li
              key={f.slug}
              className="group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-[#EEE9F6] transition hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(30,11,61,0.12)]"
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                <img
                  src={f.image}
                  alt={f.title}
                  loading="lazy"
                  className="size-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute top-4 left-4 rounded-full bg-white/95 px-3 py-1 text-[12px] font-semibold text-[#1E0B3D]">
                  {f.code}
                </span>
              </div>
              <div className="flex flex-1 flex-col p-6">
                <p className="text-[13px] font-medium text-[#0A9A00]">
                  {f.level} · {f.years}
                </p>
                <h3 className="mt-2 font-[family-name:var(--font-poppins)] text-[18px] leading-snug font-semibold text-[#1E0B3D]">
                  {f.title}
                </h3>
                <p className="mt-3 line-clamp-3 text-[15px] leading-6 text-[#5B5570]">
                  {f.summary}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-4 pt-6 text-[14px] font-semibold">
                  <Link
                    href={`/${f.slug}`}
                    className="inline-flex items-center gap-1.5 text-[#670CD7] hover:gap-2.5"
                  >
                    Découvrir la formation <ArrowRight className="size-4 transition-all" />
                  </Link>
                  <Link href="/admission" className="text-[#3B3552] hover:text-[#670CD7]">
                    Candidater
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Galerie de photos du campus : grille en mosaïque, agrandissement au clic (flèches, Échap). */
export function CampusGallery({ photos }: { photos: Array<{ src: string; alt: string }> }) {
  const [index, setIndex] = useState<number | null>(null);
  const move = (step: number) =>
    setIndex((i) => (i === null ? i : (i + step + photos.length) % photos.length));

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIndex(null);
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <ul className="grid auto-rows-[160px] grid-cols-2 gap-3 sm:auto-rows-[200px] md:grid-cols-4">
        {photos.map((p, i) => (
          <li
            key={p.src}
            className={i === 0 ? 'col-span-2 row-span-2' : i >= 5 ? 'col-span-2' : ''}
          >
            <button
              type="button"
              onClick={() => setIndex(i)}
              className="group relative block size-full overflow-hidden rounded-2xl"
              aria-label={`Agrandir : ${p.alt}`}
            >
              <img
                src={p.src}
                alt={p.alt}
                loading="lazy"
                className="size-full object-cover transition duration-500 group-hover:scale-105"
              />
              <span className="absolute inset-0 bg-[#1E0B3D]/0 transition group-hover:bg-[#1E0B3D]/15" />
            </button>
          </li>
        ))}
      </ul>

      {index !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={photos[index]!.alt}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#12062A]/95 p-4"
          onClick={() => setIndex(null)}
        >
          <img
            src={photos[index]!.src}
            alt={photos[index]!.alt}
            className="max-h-[86vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="absolute bottom-5 left-1/2 w-[90%] -translate-x-1/2 text-center text-[14px] text-white/80">
            {photos[index]!.alt}
          </p>
          {(
            [
              ['Photo précédente', -1, 'left-3', ChevronLeft],
              ['Photo suivante', 1, 'right-3', ChevronRight],
            ] as const
          ).map(([label, step, side, Icon]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              onClick={(e) => {
                e.stopPropagation();
                move(step);
              }}
              className={`absolute top-1/2 ${side} grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20`}
            >
              <Icon className="size-6" />
            </button>
          ))}
          <button
            type="button"
            aria-label="Fermer"
            onClick={() => setIndex(null)}
            className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="size-5" />
          </button>
        </div>
      )}
    </>
  );
}
