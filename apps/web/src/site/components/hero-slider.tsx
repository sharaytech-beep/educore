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
 * Hero de l'accueil : textes du slider de iupsante.sn à gauche, photos en fondu et zoom lent à droite,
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
      className="relative isolate overflow-hidden bg-gradient-to-br from-[#F7F2FE] via-[#FBF9FF] to-[#EEF9EC]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
    >
      <span
        className="site-blob absolute -top-32 -left-24 -z-10 size-[440px] rounded-full bg-[#C9A8F5]/45"
        aria-hidden
      />
      <span
        className="site-blob site-blob-late absolute right-[10%] -bottom-32 -z-10 size-[380px] rounded-full bg-[#9BE596]/40"
        aria-hidden
      />
      <span
        className="site-dots absolute inset-y-0 left-0 -z-10 w-1/2 [mask-image:radial-gradient(ellipse_at_25%_40%,#000_15%,transparent_70%)]"
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-5 pt-10 pb-8 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-14">
        {/* Texte de la diapositive, à gauche */}
        <div aria-live={paused ? 'polite' : 'off'}>
          <p
            className="site-rise inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[11px] font-semibold tracking-[1.5px] text-[#2A0B52] uppercase shadow-[0_6px_20px_rgba(86,28,150,0.1)] ring-1 ring-[#E9DDFA] sm:text-[11.5px] sm:tracking-[3px]"
            style={rise(0)}
          >
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#22A33A] opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-[#22A33A]" />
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
              className="site-rise mt-6 inline-flex items-center gap-2 rounded-lg bg-[#22A33A] px-3.5 py-1.5 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(34,163,58,0.3)]"
              style={rise(80)}
            >
              <CalendarDays className="size-4" /> {slide.subtitle}
            </p>
            <h1
              className="site-rise mt-4 bg-gradient-to-r from-[#3B0F73] via-[#561C96] to-[#7B2FD0] bg-clip-text font-[family-name:var(--font-poppins)] text-[36px] leading-[1.08] font-extrabold text-transparent md:text-[48px] xl:text-[54px]"
              style={rise(160)}
            >
              {slide.title}
            </h1>
            <span
              className="site-draw mt-4 block h-[5px] w-40 rounded-full bg-gradient-to-r from-[#22A33A] via-[#7BEA72] to-transparent"
              aria-hidden
            />
          </div>
          <p
            className="site-rise mt-5 max-w-[500px] text-[16.5px] leading-7 text-[#3d3d4a]"
            style={rise(260)}
          >
            {labels.intro}
          </p>
          <div className="site-rise mt-7 flex flex-wrap gap-3" style={rise(360)}>
            <Link
              href={slide.href}
              className="site-sheen group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#561C96] to-[#3B0F73] px-6 py-3.5 font-[family-name:var(--font-poppins)] text-[14.5px] font-semibold text-white shadow-[0_12px_28px_rgba(86,28,150,0.35)] transition hover:-translate-y-0.5"
            >
              {labels.more}
              <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </Link>
            <Link
              href="/admission"
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#22A33A] bg-white px-6 py-3 font-[family-name:var(--font-poppins)] text-[14.5px] font-semibold text-[#18862F] transition hover:-translate-y-0.5 hover:bg-[#22A33A] hover:text-white"
            >
              <FileText className="size-4" /> {labels.apply}
            </Link>
          </div>

          {/* Commandes du diaporama */}
          {count > 1 && (
            <div className="mt-8 flex items-center gap-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => go(index - 1)}
                  aria-label={labels.previous}
                  className="grid size-10 place-items-center rounded-full bg-white text-[#561C96] shadow-[0_6px_16px_rgba(86,28,150,0.12)] ring-1 ring-[#E9DDFA] transition hover:bg-[#561C96] hover:text-white"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => go(index + 1)}
                  aria-label={labels.next}
                  className="grid size-10 place-items-center rounded-full bg-white text-[#561C96] shadow-[0_6px_16px_rgba(86,28,150,0.12)] ring-1 ring-[#E9DDFA] transition hover:bg-[#561C96] hover:text-white"
                >
                  <ChevronRight className="size-5" />
                </button>
              </div>
              <div className="flex gap-2">
                {slides.map((s, i) => (
                  <button
                    key={s.image}
                    type="button"
                    aria-label={labels.slide(i + 1)}
                    aria-current={i === index}
                    onClick={() => go(i)}
                    className="relative h-1.5 w-10 overflow-hidden rounded-full bg-[#561C96]/15"
                  >
                    <span
                      className={`absolute inset-y-0 left-0 rounded-full bg-[#22A33A] ${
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
              <span className="font-[family-name:var(--font-poppins)] text-[13px] font-semibold text-[#561C96] tabular-nums">
                {String(index + 1).padStart(2, '0')}
                <span className="text-[#561C96]/45"> / {String(count).padStart(2, '0')}</span>
              </span>
            </div>
          )}
        </div>

        {/* Photos du diaporama, à droite */}
        <div className="relative">
          <span
            className="absolute -top-4 -right-4 h-2/3 w-2/3 rounded-[36px] bg-gradient-to-br from-[#561C96] to-[#3B0F73]"
            aria-hidden
          />
          <span
            className="absolute -bottom-4 -left-4 h-1/2 w-1/2 rounded-[36px] bg-gradient-to-br from-[#22A33A] to-[#7BEA72]"
            aria-hidden
          />
          <div className="relative aspect-[4/3] overflow-hidden rounded-[32px] bg-[#2A0B52] shadow-[0_30px_60px_rgba(35,1,78,0.25)] lg:aspect-[5/4]">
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
              className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#1E0B3D]/70 to-transparent"
              aria-hidden
            />
            <p className="absolute right-5 bottom-5 left-5 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white drop-shadow">
              {slide.title}
            </p>
          </div>
        </div>
      </div>

      {/* Chiffres clés dans le hero */}
      {stats.length > 0 && (
        <div className="mx-auto max-w-[1200px] px-5 pb-10">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s, i) => (
              <div
                key={s.label}
                className="group flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-3.5 shadow-[0_10px_26px_rgba(35,1,78,0.08)] ring-1 ring-[#EFE6FB] backdrop-blur transition duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_rgba(35,1,78,0.14)]"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#F1E8FD] text-[#561C96] transition duration-300 group-hover:bg-[#561C96] group-hover:text-white">
                  {icons[i]}
                </span>
                <div className="min-w-0">
                  <dd className="font-[family-name:var(--font-poppins)] text-[22px] leading-none font-bold text-[#2A0B52]">
                    <CountUp value={s.value} />
                  </dd>
                  <dt className="mt-1 truncate text-[12.5px] text-[#54595F]">{s.label}</dt>
                </div>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
