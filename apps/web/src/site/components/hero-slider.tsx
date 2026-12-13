'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, CalendarDays, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';

export interface HeroSlide {
  title: string;
  subtitle: string;
  image: string;
  href: string;
}

const DELAY = 6500;
const rise = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * Hero de l'accueil (maquette validée) : panneau violet à gauche avec l'accroche de l'institut, vague verte, photos du
 * diaporama de iupsante.sn à droite en fondu (légende de la diapositive, puces). Défilement automatique, en pause au
 * survol et coupé si le visiteur demande moins d'animations.
 */
export function HeroSlider({ slides, videoHref }: { slides: HeroSlide[]; videoHref: string }) {
  const { t } = useT();
  const h = t.home;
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
      aria-label={h.carousel}
      className="relative isolate overflow-hidden bg-[#4A1386] lg:h-[540px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
    >
      {/* Photos du diaporama : à droite sur ordinateur, en haut sur mobile */}
      <div className="relative h-[280px] sm:h-[360px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-[60%]">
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
          className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent"
          aria-hidden
        />
        {/* Légende de la diapositive */}
        <Link
          key={index}
          href={slide.href}
          role="group"
          aria-roledescription="slide"
          aria-label={h.slide(index + 1)}
          className="site-rise absolute right-5 bottom-20 inline-flex max-w-[80%] items-center gap-3 rounded-2xl bg-white/90 px-4 py-2.5 text-[#2A0B52] shadow-[0_12px_30px_rgba(0,0,0,0.2)] backdrop-blur transition hover:bg-white lg:right-10 lg:bottom-24"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#22A33A] text-white">
            <CalendarDays className="size-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-[family-name:var(--font-poppins)] text-[14px] font-semibold">
              {slide.title}
            </span>
            <span className="block text-[12.5px] text-[#54595F]">{slide.subtitle}</span>
          </span>
        </Link>
        {/* Puces */}
        {count > 1 && (
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-2 lg:bottom-14">
            {slides.map((s, i) => (
              <button
                key={s.image}
                type="button"
                aria-label={h.slide(i + 1)}
                aria-current={i === index}
                onClick={() => go(i)}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  i === index ? 'w-8 bg-white' : 'w-2.5 bg-white/55 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Panneau violet et vague verte (ordinateur) */}
      <svg
        className="pointer-events-none absolute inset-0 hidden size-full lg:block"
        viewBox="0 0 1440 540"
        preserveAspectRatio="none"
        aria-hidden
      >
        <defs>
          <linearGradient id="hero-violet" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3B0F73" />
            <stop offset="0.55" stopColor="#5A14A8" />
            <stop offset="1" stopColor="#7A22C9" />
          </linearGradient>
          <linearGradient id="hero-green" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8BD43A" />
            <stop offset="1" stopColor="#22A33A" />
          </linearGradient>
        </defs>
        <path d="M0 0 H790 C730 170 690 380 590 540 H0 Z" fill="url(#hero-violet)" />
        <path
          d="M790 0 H850 C780 180 730 390 620 540 H590 C690 380 730 170 790 0 Z"
          fill="url(#hero-green)"
        />
        <path
          d="M868 0 C798 186 752 396 648 540"
          fill="none"
          stroke="#8BD43A"
          strokeOpacity="0.55"
          strokeWidth="3"
        />
      </svg>

      {/* Accroche : sur ordinateur, couche transparente au-dessus du panneau violet (les clics passent aux photos) */}
      <div className="relative lg:pointer-events-none lg:absolute lg:inset-0">
        <span
          className="absolute inset-0 bg-gradient-to-br from-[#3B0F73] via-[#5A14A8] to-[#7A22C9] lg:hidden"
          aria-hidden
        />
        <div className="relative mx-auto flex h-full max-w-[1200px] items-center px-5 py-12 lg:py-0">
          <div className="pointer-events-auto max-w-[480px] text-white">
            <p
              className="site-rise font-[family-name:var(--font-poppins)] text-[12.5px] font-medium tracking-[2.5px] text-white/85 uppercase"
              style={rise(0)}
            >
              {h.eyebrow}
            </p>
            <h1
              className="site-rise mt-4 font-[family-name:var(--font-poppins)] text-[34px] leading-[1.15] font-bold md:text-[42px] xl:text-[46px]"
              style={rise(100)}
            >
              {h.heroTitle1} <span className="text-[#8BD43A]">{h.heroTitle2}</span>
            </h1>
            <svg
              viewBox="0 0 240 16"
              className="site-rise mt-2 h-4 w-60"
              style={rise(200)}
              aria-hidden
            >
              <path
                d="M3 12 C70 2 160 2 237 8"
                fill="none"
                stroke="#8BD43A"
                strokeWidth="5"
                strokeLinecap="round"
                className="site-draw-path"
              />
            </svg>
            <p className="site-rise mt-4 text-[17px] leading-7 text-white/90" style={rise(280)}>
              {h.heroText}
            </p>
            <div className="site-rise mt-8 flex flex-wrap gap-4" style={rise(380)}>
              <Link
                href="/institut"
                className="site-sheen group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#22A33A] to-[#5DBE2F] px-7 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white shadow-[0_12px_28px_rgba(34,163,58,0.4)] transition hover:-translate-y-0.5"
              >
                {h.discoverInstitute}
                <ArrowRight className="size-4 transition group-hover:translate-x-1" />
              </Link>
              <a
                href={videoHref}
                target="_blank"
                rel="noreferrer"
                className="group inline-flex items-center gap-2.5 rounded-full border-2 border-white px-6 py-3 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white transition hover:-translate-y-0.5 hover:bg-white hover:text-[#4A1386]"
              >
                <span className="grid size-6 place-items-center rounded-full bg-white text-[#4A1386] transition group-hover:bg-[#4A1386] group-hover:text-white">
                  <Play className="size-3 fill-current" />
                </span>
                {h.watchVideo}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
