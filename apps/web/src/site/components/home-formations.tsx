'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  ArrowRight,
  Baby,
  BriefcaseMedical,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Layers,
  MapPin,
  Presentation,
  Star,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';

export interface HomeFormation {
  slug: string;
  name: string;
  option?: string | null;
  /** Option du diplôme, ou à défaut le niveau. */
  subtitle: string;
  image: string;
  /** Données publiées sur la fiche : durée, niveau, mode d'enseignement. */
  duration?: string;
  level: string;
  mode?: string;
  professional: boolean;
  /** Début de la présentation officielle (formation à la une). */
  summary?: string;
}

/** Icône du métier d'une formation (sigle lu dans l'adresse de la fiche). */
function iconOf(slug: string): LucideIcon {
  if (slug.endsWith('lsio-s')) return Baby;
  if (slug.endsWith('lsio-i') || slug.endsWith('-ai')) return Stethoscope;
  if (slug.includes('biologie')) return FlaskConical;
  if (slug.includes('master-en-sante-publique')) return Presentation;
  if (slug.includes('management')) return BriefcaseMedical;
  if (slug.endsWith('-as')) return HeartPulse;
  return BriefcaseMedical;
}

/** Durée · niveau · mode, séparés par de fins traits verticaux. */
function Meta({ f, light }: { f: HomeFormation; light?: boolean }) {
  const parts: Array<[LucideIcon, string | undefined]> = [
    [CalendarClock, f.duration],
    [Layers, f.level],
    [MapPin, f.mode],
  ];
  return (
    <div
      className={`flex shrink-0 flex-wrap items-center gap-y-2 sm:flex-nowrap ${light ? 'text-[13.5px] font-bold text-white' : 'text-[12px] font-semibold text-[#21172B]'}`}
    >
      {parts
        .filter(([, v]) => v)
        .map(([Icon, v], i) => (
          <span
            key={v}
            className={`flex items-center gap-1 whitespace-nowrap ${i > 0 ? `ml-2.5 border-l pl-2.5 ${light ? 'border-white/30' : 'border-[#E4DEE9]'}` : ''}`}
          >
            <Icon className={`size-3.5 shrink-0 ${light ? 'text-white' : 'text-[#710B83]'}`} /> {v}
          </span>
        ))}
    </div>
  );
}

/** Formations à la une (prototype validé) : carrousel photo / panneau violet séparés par une vague verte. */
export function FeaturedFormations({ items }: { items: HomeFormation[] }) {
  const { t } = useT();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;
  const go = (i: number) => setIndex(((i % count) + count) % count);
  useEffect(() => {
    if (paused || count < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;
    const id = setTimeout(() => setIndex((i) => (i + 1) % count), 7000);
    return () => clearTimeout(id);
  }, [index, paused, count]);
  const f = items[index];
  if (!f) return null;

  return (
    <div
      className="relative"
      aria-roledescription="carousel"
      aria-label={t.home.featured}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <article className="relative isolate grid overflow-hidden rounded-[28px] bg-[#5E0A72] shadow-[0_20px_45px_rgba(81,6,93,0.2)] sm:min-h-[380px] sm:grid-cols-[44%_56%]">
        {/* Photos (fondu) */}
        <div className="relative h-[230px] sm:h-auto">
          {items.map((it, i) => (
            <img
              key={it.slug}
              src={it.image}
              alt=""
              loading={i === 0 ? 'eager' : 'lazy'}
              className={`absolute inset-0 size-full object-cover transition-opacity duration-700 ${i === index ? 'opacity-100' : 'opacity-0'}`}
            />
          ))}
        </div>
        {/* Vague verte et violet qui recouvrent le bord de la photo */}
        <svg
          className="absolute inset-y-0 left-[30%] hidden h-full w-[18%] sm:block"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="feat-green" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8BE01E" />
              <stop offset="1" stopColor="#36A900" />
            </linearGradient>
          </defs>
          <path d="M62 0 C30 30 22 70 0 100 L22 100 C40 70 48 32 84 0 Z" fill="url(#feat-green)" />
          <path d="M84 0 C48 32 40 70 22 100 L100 100 L100 0 Z" fill="#5E0A72" />
        </svg>
        {/* Contenu */}
        <div
          key={f.slug}
          className="relative flex flex-col justify-center bg-gradient-to-r from-[#5E0A72] to-[#9A1FB0] px-6 py-8 text-white sm:py-9 sm:pr-14 sm:pl-8"
        >
          <span className="site-rise mb-4 inline-flex w-fit items-center gap-1.5 rounded-full border border-white/50 px-4 py-1.5 text-[12.5px] font-bold">
            <Star className="size-4 fill-[#FACC15] text-[#FACC15]" /> {t.home.featured}
          </span>
          <h3
            className="site-rise font-[family-name:var(--font-poppins)] text-[24px] leading-[1.15] font-extrabold lg:text-[28px]"
            style={{ '--rise-delay': '80ms' } as CSSProperties}
          >
            {f.name}
          </h3>
          {f.option && <p className="mt-1 text-[16px] font-bold text-[#C8F5AE]">{f.option}</p>}
          {f.summary && (
            <p
              className="site-rise mt-3 line-clamp-2 shrink-0 text-[15px] leading-[1.55] text-white/90"
              style={{ '--rise-delay': '160ms' } as CSSProperties}
            >
              {f.summary}
            </p>
          )}
          <div className="mt-5">
            <Meta f={f} light />
          </div>
          <Link
            href={`/${f.slug}`}
            className="mt-6 inline-flex w-fit items-center gap-3 rounded-full bg-white px-7 py-3 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#4C075D] shadow-[0_10px_24px_rgba(0,0,0,0.15)] transition hover:-translate-y-0.5 hover:bg-[#36A900] hover:text-white"
          >
            {t.formations.more} <ArrowRight className="size-4" />
          </Link>
        </div>
      </article>

      {count > 1 && (
        <>
          {[
            [t.home.previous, -1, ChevronLeft, '-left-3 sm:-left-5'],
            [t.home.next, 1, ChevronRight, '-right-3 sm:-right-5'],
          ].map(([label, step, Icon, pos]) => {
            const I = Icon as LucideIcon;
            return (
              <button
                key={label as string}
                type="button"
                aria-label={label as string}
                onClick={() => go(index + (step as number))}
                className={`absolute top-[115px] z-10 grid size-11 place-items-center rounded-full bg-white text-[#4C075D] shadow-[0_8px_20px_rgba(35,1,78,0.18)] transition hover:bg-[#710B83] hover:text-white sm:top-1/2 sm:-translate-y-1/2 ${pos as string}`}
              >
                <I className="size-5" />
              </button>
            );
          })}
          <div className="absolute -bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2 rounded-full bg-white px-3 py-2 shadow-[0_6px_16px_rgba(35,1,78,0.12)] sm:left-[25%]">
            {items.map((it, i) => (
              <button
                key={it.slug}
                type="button"
                aria-label={t.home.slide(i + 1)}
                aria-current={i === index}
                onClick={() => go(i)}
                className={`h-2.5 rounded-full transition-all duration-300 ${i === index ? 'w-6 bg-[#36A900]' : 'w-2.5 bg-[#D8D1DD] hover:bg-[#B9AEC2]'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const PER_PAGE = 4;

/**
 * Cartes des formations de l'accueil (prototype validé) : onglets universitaires / professionnelles, lien vers le
 * catalogue, quatre cartes par page avec puces de pagination.
 */
export function HomeFormations({ items }: { items: HomeFormation[] }) {
  const { t } = useT();
  const [professional, setProfessional] = useState(false);
  const [page, setPage] = useState(0);
  const list = items.filter((f) => f.professional === professional);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const shown = list.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const tabs: Array<{ value: boolean; label: string; icon: LucideIcon }> = [
    { value: false, label: t.formations.university, icon: GraduationCap },
    { value: true, label: t.formations.professional, icon: CalendarDays },
  ];

  return (
    <div>
      <div className="mt-12 mb-7 grid items-center gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <span className="hidden lg:block" aria-hidden />
        <div
          role="tablist"
          aria-label={t.home.formationsTitle}
          className="flex w-full flex-col justify-center gap-3 sm:flex-row"
        >
          {tabs.map(({ value, label, icon: Icon }) => {
            const active = professional === value;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setProfessional(value);
                  setPage(0);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-full border px-7 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold transition ${
                  active
                    ? 'border-[#710B83] bg-[#710B83] text-white shadow-[0_7px_18px_rgba(113,11,131,0.2)]'
                    : 'border-[#EEE9F1] bg-white text-[#4C075D] shadow-[0_4px_12px_rgba(44,22,48,0.03)] hover:border-[#710B83]'
                }`}
              >
                <Icon className="size-5" />
                {label}
              </button>
            );
          })}
        </div>
        <Link
          href="/formations"
          className="group inline-flex items-center gap-1.5 justify-self-center font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#278500] hover:text-[#710B83] lg:justify-self-end"
        >
          {t.home.formationsAll}
          <ArrowRight className="size-4 transition group-hover:translate-x-1" />
        </Link>
      </div>

      <ul
        key={`${String(professional)}-${page}`}
        role="tabpanel"
        className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-4"
      >
        {shown.map((f, i) => (
          <li
            key={f.slug}
            className="site-rise"
            style={{ '--rise-delay': `${i * 70}ms` } as CSSProperties}
          >
            <article className="group relative flex h-full flex-col overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_10px_28px_rgba(37,19,45,0.07)] transition duration-300 hover:-translate-y-2 hover:shadow-[0_20px_40px_rgba(37,19,45,0.13)]">
              <div className="relative h-[210px] sm:h-[190px]">
                <div className="size-full overflow-hidden">
                  <img
                    src={f.image}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition duration-500 group-hover:scale-[1.06]"
                  />
                </div>
                {/* Bord inférieur courbe de la photo */}
                <svg
                  className="absolute inset-x-0 -bottom-px h-9 w-full"
                  viewBox="0 0 400 40"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path d="M0 40 L0 22 C120 44 270 2 400 14 L400 40 Z" fill="#fff" />
                </svg>
                {(() => {
                  const Icon = iconOf(f.slug);
                  return (
                    <span
                      className={`absolute -bottom-4 left-6 z-10 grid size-[58px] place-items-center rounded-2xl border-4 border-white text-white shadow-[0_8px_18px_rgba(35,1,78,0.18)] ${
                        i % 2
                          ? 'bg-gradient-to-br from-[#5CCB1A] to-[#36A900]'
                          : 'bg-gradient-to-br from-[#8E16A0] to-[#710B83]'
                      }`}
                      aria-hidden
                    >
                      <Icon className="size-7" />
                    </span>
                  );
                })()}
              </div>
              <div className="relative flex flex-1 flex-col px-5 pt-7 pb-6">
                <h3 className="font-[family-name:var(--font-poppins)] text-[19px] leading-[1.25] font-extrabold text-[#710B83]">
                  {f.name}
                </h3>
                <p className="mt-1.5 mb-4 text-[14.5px] text-[#4C4356]">{f.option ?? ''}</p>
                <div className="mt-auto border-t border-[#EEE9F1] pt-4">
                  <Meta f={f} />
                </div>
                <Link
                  href={`/${f.slug}`}
                  className="relative z-10 mt-5 inline-flex w-fit items-center gap-3 rounded-full bg-gradient-to-r from-[#36A900] to-[#278500] px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-white shadow-[0_8px_18px_rgba(54,169,0,0.3)] transition hover:-translate-y-0.5 hover:from-[#710B83] hover:to-[#4C075D]"
                >
                  {t.formations.more} <ArrowRight className="size-4" />
                </Link>
                {/* Virgule décorative dans le coin */}
                <svg
                  className="pointer-events-none absolute right-0 bottom-0 h-12 w-44"
                  viewBox="0 0 176 48"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <defs>
                    <linearGradient id={`corner-${i}`} x1="0" y1="0" x2="1" y2="0">
                      <stop
                        offset="0"
                        stopColor={i % 2 ? '#C9F28F' : '#E9C7F0'}
                        stopOpacity="0.2"
                      />
                      <stop offset="1" stopColor={i % 2 ? '#36A900' : '#710B83'} />
                    </linearGradient>
                  </defs>
                  <path d="M176 0 C130 30 70 44 0 48 L176 48 Z" fill={`url(#corner-${i})`} />
                </svg>
              </div>
            </article>
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-2.5">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t.home.page(i + 1)}
              aria-current={i === page}
              onClick={() => setPage(i)}
              className={`h-[11px] rounded-full transition-all duration-300 ${
                i === page ? 'w-7 bg-[#710B83]' : 'w-[11px] bg-[#D8D1DD] hover:bg-[#B9AEC2]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
