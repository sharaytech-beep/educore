'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useT } from '../i18n/client';

export interface AccordionFormation {
  slug: string;
  code: string;
  name: string;
  option?: string | null;
  image: string;
  fee?: string;
  professional: boolean;
}

/**
 * Formations de l'accueil en galerie accordéon : chaque panneau est une photo étroite portant le sigle à la verticale ;
 * le panneau survolé, focalisé ou touché s'ouvre et présente la formation. Sur mobile, les panneaux s'empilent.
 */
export function FormationAccordion({ items }: { items: AccordionFormation[] }) {
  const { t } = useT();
  const [active, setActive] = useState(0);

  return (
    <ul className="flex flex-col gap-3 lg:h-[540px] lg:flex-row">
      {items.map((f, i) => {
        const open = i === active;
        return (
          <li
            key={f.slug}
            onMouseEnter={() => setActive(i)}
            onFocusCapture={() => setActive(i)}
            className={`group relative overflow-hidden rounded-[28px] bg-[#2A0B52] transition-[flex,height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              open ? 'h-[420px] lg:h-auto lg:flex-[6]' : 'h-[88px] lg:h-auto lg:flex-1'
            }`}
          >
            <img
              src={f.image}
              alt=""
              loading="lazy"
              className={`absolute inset-0 size-full object-cover transition duration-700 ${
                open ? 'scale-100' : 'scale-110 grayscale-[60%]'
              }`}
            />
            <span
              className={`absolute inset-0 transition duration-700 ${
                open
                  ? 'bg-gradient-to-t from-[#1E0B3D] via-[#1E0B3D]/40 to-transparent'
                  : 'bg-[#1E0B3D]/70 group-hover:bg-[#1E0B3D]/55'
              }`}
              aria-hidden
            />

            {/* Panneau fermé : numéro et sigle à la verticale (à l'horizontale sur mobile) */}
            <button
              type="button"
              onClick={() => setActive(i)}
              aria-expanded={open}
              aria-label={`${f.name}${f.option ? ` – ${f.option}` : ''}`}
              className={`absolute inset-0 flex items-center gap-4 px-6 text-left text-white transition duration-500 lg:flex-col lg:justify-between lg:px-0 lg:py-7 ${
                open ? 'pointer-events-none opacity-0' : 'opacity-100'
              }`}
            >
              <span className="font-[family-name:var(--font-poppins)] text-[13px] font-semibold text-[#7BEA72]">
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="font-[family-name:var(--font-poppins)] text-[17px] font-bold tracking-[2px] whitespace-nowrap lg:rotate-180 lg:[writing-mode:vertical-rl]">
                {f.code.replace(/\s+/g, '')}
              </span>
            </button>

            {/* Panneau ouvert : la formation */}
            <div
              className={`absolute inset-x-0 bottom-0 p-7 text-white transition duration-500 md:p-9 ${
                open
                  ? 'translate-y-0 opacity-100 delay-200'
                  : 'pointer-events-none translate-y-6 opacity-0'
              }`}
              aria-hidden={!open}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#22A33A] px-3 py-1 text-[11.5px] font-bold tracking-wide">
                  {f.code.replace(/\s+/g, '')}
                </span>
                {f.professional && (
                  <span className="rounded-full bg-white/15 px-3 py-1 text-[11.5px] font-semibold tracking-wide backdrop-blur">
                    {t.formations.professionalLevel}
                  </span>
                )}
              </div>
              <p className="mt-4 max-w-[460px] font-[family-name:var(--font-poppins)] text-[24px] leading-tight font-bold md:text-[28px]">
                {f.name}
              </p>
              {f.option && (
                <p className="mt-1 text-[16px] font-medium text-[#7BEA72]">{f.option}</p>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-5">
                <Link
                  href={`/${f.slug}`}
                  tabIndex={open ? 0 : -1}
                  className="group/cta inline-flex items-center gap-2 rounded-full bg-white py-2 pr-2 pl-5 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-[#2A0B52] transition hover:bg-[#7BEA72]"
                >
                  {t.home.discoverOne}
                  <span className="grid size-8 place-items-center rounded-full bg-[#561C96] text-white transition group-hover/cta:rotate-45">
                    <ArrowUpRight className="size-4" />
                  </span>
                </Link>
                {f.fee && (
                  <span className="text-[14px] text-white/75">
                    <b className="text-[18px] font-semibold text-white">{f.fee}</b> {t.fee.perMonth}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
