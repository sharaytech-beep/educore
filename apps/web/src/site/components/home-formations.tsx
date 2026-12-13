'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { Clock } from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';

export interface HomeFormation {
  slug: string;
  code: string;
  /** Durée publiée sur la fiche (« 3 ans »), si elle existe. */
  duration?: string;
  name: string;
  option?: string | null;
  image: string;
  professional: boolean;
}

/** Formations de l'accueil (prototype validé) : onglets en pilules et cartes photo bordées. */
export function HomeFormations({ items }: { items: HomeFormation[] }) {
  const { t } = useT();
  const [professional, setProfessional] = useState(false);
  const shown = items.filter((f) => f.professional === professional);
  const tabs = [
    { value: false, label: t.formations.university },
    { value: true, label: t.formations.professional },
  ];

  return (
    <div>
      <div
        role="tablist"
        aria-label={t.home.formationsTitle}
        className="mb-5 flex flex-col justify-center gap-3 sm:flex-row"
      >
        {tabs.map(({ value, label }) => {
          const active = professional === value;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setProfessional(value)}
              className={`rounded-full border px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold transition ${
                active
                  ? 'border-[#710B83] bg-[#710B83] text-white'
                  : 'border-[#ECE8EF] bg-white text-[#4C075D] hover:border-[#710B83]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <ul
        key={String(professional)}
        role="tabpanel"
        className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3"
      >
        {shown.map((f, i) => (
          <li
            key={f.slug}
            className="site-rise"
            style={{ '--rise-delay': `${i * 70}ms` } as CSSProperties}
          >
            <Link
              href={`/${f.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#ECE8EF] bg-white shadow-[0_5px_16px_rgba(40,19,46,0.05)] transition hover:-translate-y-1 hover:shadow-[0_14px_30px_rgba(40,19,46,0.12)]"
            >
              <img
                src={f.image}
                alt=""
                loading="lazy"
                className="h-[190px] w-full object-cover md:h-[170px]"
              />
              <div className="min-h-[92px] px-[17px] py-3.5">
                <h3 className="font-[family-name:var(--font-poppins)] text-[15px] leading-[1.3] font-extrabold text-[#4C075D] group-hover:text-[#710B83]">
                  {f.name}
                </h3>
                <p className="mt-1 text-[12.5px] text-[#69636E]">
                  {f.option ??
                    (f.professional ? t.formations.professionalLevel : f.code.replace(/\s+/g, ''))}
                </p>
                {f.duration && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-bold text-[#36A900]">
                    <Clock className="size-3.5" /> {f.duration}
                  </p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
