'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SLIDES } from '../content/site';
import { useTr } from '../i18n/client';

/** Diaporama de l'accueil : défilement automatique (6 s), pastilles de navigation. */
export function HomeSlider() {
  const [index, setIndex] = useState(0);
  const T = useTr();
  useEffect(() => {
    const t = window.setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <section
      className="relative h-[420px] overflow-hidden bg-[#23014E] md:h-[600px]"
      aria-roledescription="carrousel"
    >
      {SLIDES.map((s, i) => (
        <div
          key={s.title}
          className={`absolute inset-0 transition-opacity duration-1000 ${i === index ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          aria-hidden={i !== index}
        >
          <img src={s.image} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-black/15" />
          <div className="absolute inset-x-0 bottom-[70px] flex flex-col items-center px-4 text-center text-white">
            <h2 className="font-[family-name:var(--font-roboto)] text-[30px] font-black tracking-wide [text-shadow:0_2px_8px_rgba(0,0,0,0.45)] md:text-[44px]">
              {T(s.title)}
            </h2>
            <p className="mt-3 font-[family-name:var(--font-roboto)] text-[20px] font-black [text-shadow:0_2px_8px_rgba(0,0,0,0.45)] md:text-[26px]">
              {T(s.subtitle)}
            </p>
            <Link
              href={s.href}
              tabIndex={i === index ? 0 : -1}
              className="mt-6 bg-[#0ABA00] px-[15px] py-[11px] font-[family-name:var(--font-poppins)] text-[14px] font-semibold transition hover:bg-[#670CD7]"
            >
              {T('En savoir plus')}
            </Link>
          </div>
        </div>
      ))}
      <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`${T('Diapositive')} ${i + 1} : ${T(s.title)}`}
            onClick={() => setIndex(i)}
            className={`size-3 rounded-full transition ${i === index ? 'bg-[#0ABA00]' : 'bg-white/70'}`}
          />
        ))}
      </div>
    </section>
  );
}
