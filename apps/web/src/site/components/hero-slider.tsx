'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { Award, ArrowRight, BadgeCheck, CalendarDays, MapPin, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';
import { TypedWords } from './typed-words';

export interface HeroSlide {
  title: string;
  subtitle: string;
  image: string;
  href: string;
}

const DELAY = 6500;
const rise = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * Hero de l'accueil (prototype validé) : accroche sur fond blanc à gauche ; à droite, photos du diaporama de
 * iupsante.sn en fondu, découpées en biais avec une bande verte (légende de la diapositive, puces). Défilement automatique, en pause au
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
      className="flex flex-col bg-white lg:grid lg:min-h-[500px] lg:grid-cols-[46%_54%]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(index + 1);
        if (e.key === 'ArrowLeft') go(index - 1);
      }}
    >
      {/* Accroche, à gauche */}
      <div className="relative isolate flex flex-col justify-center overflow-hidden px-5 pt-10 pb-8 lg:py-12 lg:pr-10 lg:pl-[max(20px,calc((100vw-1200px)/2))]">
        <span
          className="absolute -top-24 -left-24 -z-10 size-[340px] rounded-full bg-[#F4EEFD]"
          aria-hidden
        />
        <span
          className="site-dots absolute right-6 bottom-6 -z-10 h-28 w-40 opacity-60"
          aria-hidden
        />
        <p
          className="site-rise inline-flex w-fit items-center gap-2 rounded-full bg-[#F4EEFD] px-3.5 py-1.5 font-[family-name:var(--font-poppins)] text-[11px] font-extrabold tracking-[1.5px] text-[#710B83] uppercase"
          style={rise(0)}
        >
          {h.eyebrow}
        </p>
        <h1
          className="site-rise mt-5 mb-2 max-w-[600px] font-[family-name:var(--font-poppins)] text-[36px] leading-[1.08] font-extrabold tracking-[-1.2px] text-balance text-[#4C075D] md:text-[44px] xl:text-[50px]"
          style={rise(100)}
        >
          {h.heroTitle1} <TypedWords words={h.heroWords} />
        </h1>
        <span
          className="site-draw my-3 block h-[5px] w-[110px] -rotate-2 rounded-full bg-[#36A900]"
          aria-hidden
        />
        <p
          className="site-rise max-w-[480px] text-[16px] leading-[1.6] text-[#514B56]"
          style={rise(250)}
        >
          {h.heroText}
        </p>
        <div className="site-rise mt-6 flex flex-wrap gap-3" style={rise(350)}>
          <Link
            href="/institut"
            className="group inline-flex items-center gap-3 rounded-full bg-[#710B83] px-6 py-3.5 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-[#4C075D]"
          >
            {h.discoverInstitute}
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
          <a
            href={videoHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-3 rounded-full border border-[#36A900] px-6 py-3.5 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-[#4C075D] transition hover:-translate-y-0.5 hover:bg-[#36A900] hover:text-white"
          >
            <Play className="size-3.5 fill-current" />
            {h.watchVideo}
          </a>
        </div>
        {/* Atouts vérifiables de l'institut */}
        <ul
          className="site-rise mt-8 flex flex-wrap gap-x-6 gap-y-3 border-t border-[#ECE8EF] pt-5"
          style={rise(450)}
        >
          {[BadgeCheck, Award, MapPin].map((Icon, i) => (
            <li
              key={i}
              className="flex items-center gap-2 text-[13px] font-semibold text-[#4C075D]"
            >
              <span className="grid size-8 place-items-center rounded-full bg-[#EEF8E8] text-[#36A900]">
                <Icon className="size-4" />
              </span>
              {h.aboutPoints[i]}
            </li>
          ))}
        </ul>
      </div>

      {/* Photos du diaporama, à droite : découpe en biais et bande verte */}
      <div className="relative min-h-[280px] overflow-hidden sm:min-h-[360px] lg:min-h-[480px] lg:[clip-path:polygon(12%_0,100%_0,100%_100%,0_100%)]">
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
              className={`size-full object-cover object-[center_35%] ${i === index ? 'site-kenburns' : ''}`}
            />
          </div>
        ))}
        <span
          className="absolute -top-[5%] left-[3%] z-10 hidden h-[110%] w-[7%] -skew-x-[15deg] bg-[#36A900] lg:block"
          aria-hidden
        />
        <span
          className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/40 to-transparent"
          aria-hidden
        />
        {/* Légende de la diapositive */}
        <Link
          key={index}
          href={slide.href}
          role="group"
          aria-roledescription="slide"
          aria-label={h.slide(index + 1)}
          className="site-rise absolute right-5 bottom-12 z-10 inline-flex max-w-[80%] items-center gap-3 rounded-2xl bg-white/95 px-4 py-2.5 text-[#4C075D] shadow-[0_12px_30px_rgba(0,0,0,0.18)] transition hover:bg-white lg:right-8"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#36A900] text-white">
            <CalendarDays className="size-[18px]" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-[family-name:var(--font-poppins)] text-[14px] font-extrabold">
              {slide.title}
            </span>
            <span className="block text-[12.5px] text-[#69636E]">{slide.subtitle}</span>
          </span>
        </Link>
        {count > 1 && (
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
            {slides.map((s, i) => (
              <button
                key={s.image}
                type="button"
                aria-label={h.slide(i + 1)}
                aria-current={i === index}
                onClick={() => go(i)}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  i === index ? 'w-8 bg-white' : 'w-2.5 bg-white/60 hover:bg-white/85'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
