'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import {
  ArrowRight,
  CalendarClock,
  GraduationCap,
  MapPin,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import { useT } from '../i18n/client';

export interface HomeFormation {
  slug: string;
  name: string;
  /** Option du diplôme, ou à défaut le niveau. */
  subtitle: string;
  image: string;
  /** Données publiées sur la fiche : durée, niveau, mode d'enseignement. */
  duration?: string;
  level: string;
  mode?: string;
  professional: boolean;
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
    { value: true, label: t.formations.professional, icon: Stethoscope },
  ];

  return (
    <div>
      <div className="my-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label={t.home.formationsTitle}
          className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row"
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
                className={`inline-flex items-center justify-center gap-2 rounded-full border px-6 py-3 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold transition ${
                  active
                    ? 'border-[#710B83] bg-[#710B83] text-white shadow-[0_7px_18px_rgba(113,11,131,0.2)]'
                    : 'border-[#EEE9F1] bg-white text-[#4C075D] shadow-[0_4px_12px_rgba(44,22,48,0.03)] hover:border-[#710B83]'
                }`}
              >
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
        <Link
          href="/formations"
          className="group inline-flex items-center gap-1.5 font-[family-name:var(--font-poppins)] text-[14px] font-extrabold text-[#278500] hover:text-[#710B83]"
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
            <article className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-[#EEE9F1] bg-white shadow-[0_8px_25px_rgba(37,19,45,0.05)] transition duration-300 hover:-translate-y-2 hover:shadow-[0_18px_35px_rgba(37,19,45,0.1)]">
              <div className="relative h-[210px] sm:h-[175px]">
                <div className="size-full overflow-hidden">
                  <img
                    src={f.image}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition duration-500 group-hover:scale-[1.06]"
                  />
                </div>
                <span
                  className={`absolute -bottom-5 left-[22px] z-10 grid size-[55px] place-items-center rounded-2xl border-4 border-white text-white ${
                    i % 2 ? 'bg-[#36A900]' : 'bg-[#710B83]'
                  }`}
                  aria-hidden
                >
                  {f.professional ? (
                    <Stethoscope className="size-6" />
                  ) : (
                    <GraduationCap className="size-6" />
                  )}
                </span>
              </div>
              <div className="flex flex-1 flex-col px-5 pt-[29px] pb-5">
                <h3 className="font-[family-name:var(--font-poppins)] text-[18px] leading-[1.3] font-extrabold text-[#710B83]">
                  {f.name}
                </h3>
                <p className="mt-1.5 mb-4 text-[14px] text-[#706979]">{f.subtitle}</p>
                <div className="mt-auto flex flex-wrap justify-between gap-2 border-y border-[#EEE9F1] py-3 text-[11.5px] font-bold text-[#4C075D]">
                  {f.duration && (
                    <span className="flex items-center gap-1.5">
                      <CalendarClock className="size-3.5 text-[#36A900]" /> {f.duration}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5">
                    <GraduationCap className="size-3.5 text-[#36A900]" /> {f.level}
                  </span>
                  {f.mode && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="size-3.5 text-[#36A900]" /> {f.mode}
                    </span>
                  )}
                </div>
                <Link
                  href={`/${f.slug}`}
                  className="mt-4 inline-flex w-fit items-center gap-3 rounded-full bg-[#36A900] px-[22px] py-3 font-[family-name:var(--font-poppins)] text-[13px] font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-[#710B83]"
                >
                  {t.formations.more} <ArrowRight className="size-4" />
                </Link>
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
