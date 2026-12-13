'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, FileText } from 'lucide-react';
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
 * Hero de l'accueil : diaporama plein écran (textes du slider de iupsante.sn à gauche, photo en fondu et zoom lent),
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
      {/* Photos en fondu */}
      {slides.map((s, i) => (
        <div
          key={s.image}
          className={`absolute inset-0 -z-20 overflow-hidden transition-opacity duration-[1400ms] ease-out ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden={i !== index}
        >
          <img
            src={s.image}
            alt=""
            fetchPriority={i === 0 ? 'high' : 'low'}
            loading={i === 0 ? 'eager' : 'lazy'}
            className={`size-full object-cover object-[65%_center] ${i === index ? 'site-kenburns' : ''}`}
          />
        </div>
      ))}
      {/* Voiles : violet à gauche pour le texte, sombre en bas pour les chiffres */}
      <div
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(30,11,61,0.78)_0%,rgba(42,11,82,0.82)_100%)] lg:bg-[linear-gradient(90deg,#1E0B3D_0%,rgba(42,11,82,0.92)_30%,rgba(66,20,120,0.45)_58%,rgba(66,20,120,0)_82%)]"
        aria-hidden
      />
      <div
        className="absolute inset-x-0 bottom-0 -z-10 h-64 bg-gradient-to-t from-[#1E0B3D] via-[#1E0B3D]/70 to-transparent"
        aria-hidden
      />
      <div className="site-crosses absolute inset-0 -z-10" aria-hidden />
      <span
        className="site-blob absolute -top-32 -left-24 -z-10 size-[520px] rounded-full bg-[#7B2FD0]/45"
        aria-hidden
      />
      <span
        className="site-blob site-blob-late absolute bottom-24 left-[30%] -z-10 size-[380px] rounded-full bg-[#22A33A]/30"
        aria-hidden
      />

      <div className="relative mx-auto flex min-h-[640px] max-w-[1200px] flex-col px-5 pt-14 pb-8 lg:min-h-[min(92vh,860px)] lg:pt-24">
        {/* Texte de la diapositive, à gauche */}
        <div className="max-w-[780px]" aria-live={paused ? 'polite' : 'off'}>
          <p
            className="site-rise inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[11px] font-semibold tracking-[1.5px] uppercase sm:text-[11.5px] sm:tracking-[3px] ring-1 ring-white/20 backdrop-blur-md"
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
              className="site-rise mt-7 inline-flex items-center gap-2 rounded-lg bg-[#22A33A] px-3.5 py-1.5 font-[family-name:var(--font-poppins)] text-[14px] font-semibold shadow-[0_10px_24px_rgba(34,163,58,0.4)]"
              style={rise(80)}
            >
              <CalendarDays className="size-4" /> {slide.subtitle}
            </p>
            <h1
              className="site-rise mt-5 font-[family-name:var(--font-poppins)] text-[40px] leading-[1.05] font-extrabold drop-shadow-[0_6px_30px_rgba(20,4,45,0.5)] md:text-[60px] xl:text-[68px]"
              style={rise(160)}
            >
              {slide.title}
            </h1>
            <span
              className="site-draw mt-5 block h-[5px] w-48 rounded-full bg-gradient-to-r from-[#22A33A] via-[#7BEA72] to-transparent"
              aria-hidden
            />
          </div>
          <p
            className="site-rise mt-6 max-w-[560px] text-[17px] leading-7 text-white/90"
            style={rise(260)}
          >
            {labels.intro}
          </p>
          <div className="site-rise mt-8 flex flex-wrap gap-3" style={rise(360)}>
            <Link
              href={slide.href}
              className="site-sheen group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#18862F] px-7 py-3.5 font-[family-name:var(--font-poppins)] text-[14.5px] font-semibold shadow-[0_14px_30px_rgba(34,163,58,0.4)] transition hover:-translate-y-0.5"
            >
              {labels.more}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
            <Link
              href="/admission"
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-7 py-3.5 font-[family-name:var(--font-poppins)] text-[14.5px] font-semibold ring-1 ring-white/35 backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white hover:text-[#561C96]"
            >
              <FileText className="size-4" /> {labels.apply}
            </Link>
          </div>
        </div>

        {/* Commandes du diaporama */}
        {count > 1 && (
          <div className="mt-10 flex items-center gap-4 lg:mt-auto lg:self-end">
            <span className="font-[family-name:var(--font-poppins)] text-[14px] font-semibold tabular-nums">
              {String(index + 1).padStart(2, '0')}
              <span className="text-white/50"> / {String(count).padStart(2, '0')}</span>
            </span>
            <div className="flex gap-2">
              {slides.map((s, i) => (
                <button
                  key={s.image}
                  type="button"
                  aria-label={labels.slide(i + 1)}
                  aria-current={i === index}
                  onClick={() => go(i)}
                  className="relative h-1.5 w-12 overflow-hidden rounded-full bg-white/25"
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
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => go(index - 1)}
                aria-label={labels.previous}
                className="grid size-11 place-items-center rounded-full bg-white/10 ring-1 ring-white/25 backdrop-blur transition hover:bg-white hover:text-[#561C96]"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => go(index + 1)}
                aria-label={labels.next}
                className="grid size-11 place-items-center rounded-full bg-white/10 ring-1 ring-white/25 backdrop-blur transition hover:bg-white hover:text-[#561C96]"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          </div>
        )}

        {/* Chiffres clés dans le hero */}
        {stats.length > 0 && (
          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-white/15 ring-1 ring-white/20 backdrop-blur-xl sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className="group flex items-center gap-3 bg-[#2A0B52]/45 px-5 py-5 transition hover:bg-[#561C96]/60"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 text-[#7BEA72] ring-1 ring-white/15 transition duration-300 group-hover:scale-110 group-hover:bg-[#22A33A] group-hover:text-white">
                  {icons[i]}
                </span>
                <div className="min-w-0">
                  <dd className="font-[family-name:var(--font-poppins)] text-[26px] leading-none font-bold">
                    <CountUp value={s.value} />
                  </dd>
                  <dt className="mt-1 truncate text-[13px] text-white/75">{s.label}</dt>
                </div>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
