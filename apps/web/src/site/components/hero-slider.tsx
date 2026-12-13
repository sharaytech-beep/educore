'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useT } from '../i18n/client';
import { CountUp } from './effects';

export interface HeroSlide {
  title: string;
  subtitle: string;
  image: string;
  href: string;
}

const DELAY = 6500;
const rise = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * Hero de l'accueil, sur fond « aurore » violet nuit : textes du slider de iupsante.sn à gauche, photos dans une
 * arche à droite (fondu et zoom lent, vignettes, badge tournant vers l'admission),
 * défilement automatique (en pause au survol, coupé si le visiteur demande moins d'animations), flèches, puces avec
 * barre de progression, et chiffres clés de l'institut dans le bas du hero.
 */
export function HeroSlider({
  slides,
  stats,
  icons,
}: {
  slides: HeroSlide[];
  stats: Array<{ value: string; label: string }>;
  icons: ReactNode[];
}) {
  const { t } = useT();
  const h = t.home;
  const labels = {
    eyebrow: h.eyebrow,
    intro: h.intro,
    more: h.slideMore,
    apply: h.apply,
    previous: h.previous,
    next: h.next,
    slide: h.slide,
    carousel: h.carousel,
  };
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const count = slides.length;
  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);

  useEffect(() => {
    setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);
  useEffect(() => {
    if (paused || reduced || count < 2) return;
    const id = setTimeout(() => go(index + 1), DELAY);
    return () => clearTimeout(id);
  }, [index, paused, reduced, count, go]);

  const slide = slides[index]!;
  const [firstWord, ...restWords] = slide.title.split(' ');
  const ring = `${labels.eyebrow} • `.toUpperCase();

  return (
    <section
      aria-roledescription="carousel"
      aria-label={labels.carousel}
      className="relative isolate overflow-hidden bg-[#1E0B3D] text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
    >
      {/* Aurore : lueurs violette et verte, quadrillage fin estompé */}
      <span
        className="site-aurora absolute -top-40 -left-40 -z-10 size-[620px] rounded-full bg-[#670CD7]/55 blur-[120px]"
        aria-hidden
      />
      <span
        className="site-aurora absolute -right-32 bottom-0 -z-10 size-[520px] rounded-full bg-[#22A33A]/35 blur-[120px] [animation-delay:-9s]"
        aria-hidden
      />
      <span
        className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,#000_20%,transparent_75%)]"
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pt-12 pb-10 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
        {/* Texte de la diapositive, à gauche */}
        <div aria-live={paused ? 'polite' : 'off'}>
          <p
            className="site-rise inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[11px] font-semibold tracking-[1.5px] text-white/85 uppercase ring-1 ring-white/15 backdrop-blur sm:text-[11.5px] sm:tracking-[3px]"
            style={rise(0)}
          >
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#7BEA72] opacity-70 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-[#7BEA72]" />
            </span>
            {labels.eyebrow}
          </p>
          <div
            key={index}
            role="group"
            aria-roledescription="slide"
            aria-label={labels.slide(index + 1)}
          >
            <p
              className="site-rise mt-7 inline-flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[15px] font-medium text-[#7BEA72]"
              style={rise(80)}
            >
              <CalendarDays className="size-4" /> {slide.subtitle}
            </p>
            <h1
              className="site-rise mt-3 font-[family-name:var(--font-poppins)] text-[40px] leading-[1.02] font-extrabold tracking-tight md:text-[58px] xl:text-[66px]"
              style={rise(160)}
            >
              {firstWord}{' '}
              <span className="bg-gradient-to-r from-[#7BEA72] via-[#B6F0A9] to-[#C9A8F5] bg-clip-text text-transparent">
                {restWords.join(' ')}
              </span>
            </h1>
          </div>
          <p
            className="site-rise mt-6 max-w-[520px] text-[17px] leading-8 text-white/70"
            style={rise(260)}
          >
            {labels.intro}
          </p>
          <div className="site-rise mt-9 flex flex-wrap gap-3" style={rise(360)}>
            <Link
              href="/admission"
              className="site-sheen group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#18862F] px-7 py-4 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white shadow-[0_16px_40px_rgba(34,163,58,0.4)] transition hover:-translate-y-0.5"
            >
              <FileText className="size-4" /> {labels.apply}
            </Link>
            <Link
              href={slide.href}
              className="group inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-7 py-4 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:-translate-y-0.5 hover:bg-white hover:text-[#2A0B52]"
            >
              {labels.more}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Commandes du diaporama */}
          {count > 1 && (
            <div className="mt-12 flex items-center gap-5">
              <span className="font-[family-name:var(--font-poppins)] text-[34px] leading-none font-bold whitespace-nowrap tabular-nums">
                {String(index + 1).padStart(2, '0')}
                <span className="text-[15px] font-medium text-white/40">
                  {' '}
                  / {String(count).padStart(2, '0')}
                </span>
              </span>
              <div className="flex gap-2">
                {slides.map((s, i) => (
                  <button
                    key={s.image}
                    type="button"
                    aria-label={labels.slide(i + 1)}
                    aria-current={i === index}
                    onClick={() => go(i)}
                    className="relative h-1 w-12 overflow-hidden rounded-full bg-white/15"
                  >
                    <span
                      className={`absolute inset-y-0 left-0 rounded-full bg-[#7BEA72] ${
                        i < index ? 'w-full' : i === index ? '' : 'w-0'
                      }`}
                      style={
                        i === index
                          ? paused || reduced
                            ? { width: '100%' }
                            : { animation: `site-progress ${DELAY}ms linear forwards` }
                          : undefined
                      }
                    />
                  </button>
                ))}
              </div>
              <div className="ml-auto flex gap-2 lg:ml-0">
                {[
                  [labels.previous, -1, ChevronLeft],
                  [labels.next, 1, ChevronRight],
                ].map(([label, step, Icon]) => {
                  const I = Icon as typeof ChevronLeft;
                  return (
                    <button
                      key={label as string}
                      type="button"
                      onClick={() => go(index + (step as number))}
                      aria-label={label as string}
                      className="grid size-11 place-items-center rounded-full text-white ring-1 ring-white/20 transition hover:bg-white hover:text-[#2A0B52]"
                    >
                      <I className="size-5" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Photos dans une arche, à droite */}
        <div className="relative mx-auto w-full max-w-[460px]">
          <span
            className="absolute -inset-5 rounded-t-[999px] rounded-b-[48px] border border-white/15"
            aria-hidden
          />
          <span
            className="absolute -inset-10 rounded-t-[999px] rounded-b-[60px] border border-dashed border-white/10 max-sm:hidden"
            aria-hidden
          />
          <div className="relative aspect-[4/5] overflow-hidden rounded-t-[999px] rounded-b-[36px] bg-[#2A0B52] shadow-[0_40px_80px_rgba(0,0,0,0.45)]">
            {slides.map((s, i) => (
              <div
                key={s.image}
                className={`absolute inset-0 overflow-hidden transition-opacity duration-[1200ms] ease-out ${
                  i === index ? 'opacity-100' : 'opacity-0'
                }`}
                aria-hidden={i !== index}
              >
                <img
                  src={s.image}
                  alt=""
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className={`size-full object-cover ${i === index ? 'site-kenburns' : ''}`}
                />
              </div>
            ))}
            <span
              className="absolute inset-0 bg-gradient-to-t from-[#1E0B3D]/60 via-transparent to-[#670CD7]/20"
              aria-hidden
            />
          </div>

          {/* Badge tournant : mène à la demande d'admission */}
          <Link
            href="/admission"
            aria-label={labels.apply}
            className="group absolute -bottom-6 -left-6 grid size-32 place-items-center rounded-full bg-[#22A33A] shadow-[0_20px_40px_rgba(34,163,58,0.45)] sm:-left-12 sm:size-36"
          >
            <svg
              viewBox="0 0 100 100"
              className="site-spin-slow absolute inset-0 size-full"
              aria-hidden
            >
              <defs>
                <path id="hero-ring" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
              </defs>
              <text className="fill-white font-[family-name:var(--font-poppins)] text-[7.4px] font-semibold tracking-[1.6px]">
                <textPath href="#hero-ring">{ring}</textPath>
              </text>
            </svg>
            <span className="grid size-14 place-items-center rounded-full bg-white text-[#18862F] transition duration-300 group-hover:rotate-[-45deg] group-hover:bg-[#1E0B3D] group-hover:text-white">
              <ArrowUpRight className="size-6" />
            </span>
          </Link>

          {/* Vignettes des autres diapositives */}
          {count > 1 && (
            <div className="absolute top-1/2 -right-4 flex -translate-y-1/2 flex-col gap-3 max-sm:hidden lg:-right-10">
              {slides.map((s, i) => (
                <button
                  key={s.image}
                  type="button"
                  tabIndex={-1}
                  aria-hidden
                  onClick={() => go(i)}
                  className={`size-16 overflow-hidden rounded-2xl ring-2 transition duration-300 ${
                    i === index
                      ? 'scale-110 ring-[#7BEA72]'
                      : 'opacity-60 ring-white/20 hover:opacity-100'
                  }`}
                >
                  <img src={s.image} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chiffres clés : bande de verre en bas du hero */}
      {stats.length > 0 && (
        <div className="mx-auto max-w-[1200px] px-5 pt-6 pb-14">
          <dl className="grid grid-cols-2 overflow-hidden rounded-3xl bg-white/[0.05] ring-1 ring-white/10 backdrop-blur sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className="group relative px-6 py-6 transition duration-300 hover:bg-white/[0.06] [&:not(:first-child)]:border-white/10 lg:[&:not(:first-child)]:border-l"
              >
                <span className="text-[#7BEA72] transition group-hover:scale-110">{icons[i]}</span>
                <dd className="mt-3 font-[family-name:var(--font-poppins)] text-[32px] leading-none font-bold">
                  <CountUp value={s.value} />
                </dd>
                <dt className="mt-1.5 text-[13px] text-white/60">{s.label}</dt>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
