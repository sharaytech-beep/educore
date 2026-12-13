'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import type { PublicAdmissionsDto } from '@educore/validation';
import { ArrowRight, GraduationCap } from 'lucide-react';
import Link from 'next/link';
import { useApi } from '@/lib/use-api';
import { SITE } from '../content/site';
import { useT } from '../i18n/client';

/**
 * Bandeau d'admission de l'accueil. « Admissions ouvertes » ne s'affiche que si une campagne publiée est ouverte
 * aujourd'hui dans EDUCORE ; sinon le bandeau reste une invitation neutre à candidater.
 */
export function AdmissionsBanner({ image }: { image: string }) {
  const { t } = useT();
  const h = t.home;
  const { data } = useApi<PublicAdmissionsDto>(`/public/admissions/${SITE.institutionSlug}`);
  const open = (data?.campaigns.length ?? 0) > 0;

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-r from-[#3B0F73] via-[#561C96] to-[#6A1BB8] text-white">
      <div className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[36%]">
        <img src={image} alt="" loading="lazy" className="h-56 w-full object-cover lg:h-full" />
      </div>
      <svg
        className="pointer-events-none absolute inset-y-0 right-[36%] hidden h-full w-[160px] translate-x-[120px] lg:block"
        viewBox="0 0 160 300"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d="M0 0 H120 C90 110 70 210 30 300 H0 Z" fill="#6A1BB8" />
        <path d="M120 0 H160 C130 110 108 210 64 300 H30 C70 210 90 110 120 0 Z" fill="#36A900" />
      </svg>
      <div className="relative mx-auto max-w-[1200px] px-5 py-12 lg:py-16">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center lg:max-w-[64%]">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-[#561C96] shadow-lg">
            <GraduationCap className="size-8" />
          </span>
          <div className="flex-1">
            <h2 className="font-[family-name:var(--font-poppins)] text-[30px] leading-tight font-bold md:text-[36px] lg:whitespace-nowrap">
              {open ? h.admissionsTitle : t.formations.applyTitle}
            </h2>
            <p className="mt-2 max-w-md text-[16px] leading-7 text-white/90">{h.admissionsText}</p>
          </div>
          <Link
            href="/admission"
            className="group inline-flex shrink-0 items-center gap-2 self-start rounded-full bg-white px-6 py-3.5 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-[#561C96] shadow-[0_12px_28px_rgba(0,0,0,0.2)] transition hover:-translate-y-0.5 hover:bg-[#F4EEFD] sm:self-center"
          >
            {h.admissionsButton}
            <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
}
