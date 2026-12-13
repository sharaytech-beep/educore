'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, Clock, GraduationCap, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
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

/** Formations de l'accueil : onglets « universitaires » / « professionnelles » et cartes photo (maquette validée). */
export function HomeFormations({ items }: { items: HomeFormation[] }) {
  const { t } = useT();
  const [professional, setProfessional] = useState(false);
  const shown = items.filter((f) => f.professional === professional);
  const tabs = [
    { value: false, label: t.formations.university, icon: GraduationCap },
    { value: true, label: t.formations.professional, icon: Stethoscope },
  ];

  return (
    <div>
      <div
        role="tablist"
        aria-label={t.home.formationsTitle}
        className="mx-auto flex w-fit flex-wrap justify-center gap-2 rounded-2xl bg-white p-1.5 shadow-[0_8px_24px_rgba(35,1,78,0.08)] ring-1 ring-[#EEE6F8]"
      >
        {tabs.map(({ value, label, icon: Icon }) => {
          const active = professional === value;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setProfessional(value)}
              className={`inline-flex items-center gap-2.5 rounded-xl px-6 py-3 font-[family-name:var(--font-poppins)] text-[14.5px] font-semibold transition ${
                active
                  ? 'bg-gradient-to-r from-[#561C96] to-[#7A22C9] text-white shadow-[0_10px_24px_rgba(86,28,150,0.35)]'
                  : 'text-[#2A0B52] hover:bg-[#F4EEFD]'
              }`}
            >
              <Icon className="size-5" />
              {label}
            </button>
          );
        })}
      </div>

      <ul
        key={String(professional)}
        role="tabpanel"
        className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
      >
        {shown.map((f, i) => (
          <li
            key={f.slug}
            className="site-rise"
            style={{ '--rise-delay': `${i * 80}ms` } as React.CSSProperties}
          >
            <Link
              href={`/${f.slug}`}
              className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_12px_32px_rgba(35,1,78,0.09)] ring-1 ring-[#EEE6F8] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_48px_rgba(35,1,78,0.16)]"
            >
              <div className="relative overflow-hidden">
                <span className="absolute top-3 left-3 z-10 rounded-full bg-white/95 px-3 py-1 text-[12px] font-bold tracking-wide text-[#561C96] shadow">
                  {f.code.replace(/\s+/g, '')}
                </span>
                <img
                  src={f.image}
                  alt=""
                  loading="lazy"
                  className="aspect-[16/9] w-full object-cover transition duration-700 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 items-center gap-4 px-6 py-5">
                <div className="min-w-0 flex-1">
                  <p className="font-[family-name:var(--font-poppins)] text-[17px] leading-snug font-bold text-[#561C96]">
                    {f.name}
                  </p>
                  {f.option && <p className="mt-1 text-[14px] text-[#54595F]">{f.option}</p>}
                  {f.duration && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#18862F]">
                      <Clock className="size-3.5" /> {f.duration}
                    </p>
                  )}
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-[#22A33A] text-[#18862F] transition duration-300 group-hover:bg-[#22A33A] group-hover:text-white">
                  <ArrowRight className="size-5 transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
