/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { House } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { getDict } from '../i18n/server';

const rise = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * En-tête des pages du site : photo plein cadre en zoom lent sous un voile violet, halos violet et vert qui dérivent,
 * motif de croix de santé, fil d'Ariane en verre dépoli, grand titre à empattements souligné d'un trait vert qui se
 * dessine, bord inférieur en vague. `children` (barre de recherche…) chevauche le bas de l'en-tête.
 */
export async function SiteHero({
  title,
  crumb,
  crumbs,
  subtitle,
  image,
  alt,
  eyebrow,
  aside,
  children,
}: {
  title: string;
  /** Fil d'Ariane : une étape (texte) ou plusieurs (liens possibles). */
  crumb?: string;
  crumbs?: Array<{ label: string; href?: string }>;
  subtitle?: ReactNode;
  image: string;
  alt: string;
  /** Au-dessus du titre (sigle d'une formation…). */
  eyebrow?: ReactNode;
  /** À droite du titre sur grand écran (badge d'habilitation…). */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = await getDict();
  return (
    <section className="relative">
      <div className="relative isolate overflow-hidden bg-[#1E0B3D] text-white">
        {/* Photo et voile */}
        <div className="absolute inset-0 -z-20 overflow-hidden">
          <img
            src={image}
            alt={alt}
            fetchPriority="high"
            className="site-kenburns size-full object-cover object-[70%_center]"
          />
        </div>
        <div
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(30,11,61,0.92)_0%,rgba(42,11,82,0.86)_60%,rgba(42,11,82,0.7)_100%)] lg:bg-[linear-gradient(90deg,#1E0B3D_0%,rgba(42,11,82,0.93)_30%,rgba(66,20,120,0.45)_56%,rgba(66,20,120,0)_85%)]"
          aria-hidden
        />
        <div className="site-crosses absolute inset-0 -z-10" aria-hidden />
        {/* Halos */}
        <span
          className="site-blob absolute -top-24 -left-20 -z-10 size-[420px] rounded-full bg-[#7B2FD0]/55"
          aria-hidden
        />
        <span
          className="site-blob site-blob-late absolute -bottom-32 left-[38%] -z-10 size-[340px] rounded-full bg-[#22A33A]/35"
          aria-hidden
        />
        {/* Anneau pointillé et croix flottante (décor) */}
        <svg
          viewBox="0 0 200 200"
          className="site-spin-slow absolute top-10 right-[6%] hidden size-[180px] text-white/25 lg:block"
          aria-hidden
        >
          <circle
            cx="100"
            cy="100"
            r="92"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="3 9"
            strokeLinecap="round"
          />
        </svg>
        <span
          className="site-float absolute right-[4%] bottom-24 hidden size-11 place-items-center rounded-xl bg-[#22A33A] shadow-[0_12px_30px_rgba(34,163,58,0.45)] lg:grid"
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="size-6 fill-white">
            <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
          </svg>
        </span>

        <div
          className={`relative mx-auto flex max-w-[1200px] flex-col justify-center px-5 pt-14 min-h-[460px] lg:min-h-[600px] lg:pt-20 ${children ? 'pb-32 lg:pb-36' : 'pb-28 lg:pb-32'}`}
        >
          <nav
            aria-label="Fil d'Ariane"
            className="site-rise inline-flex max-w-full min-w-0 items-center gap-2 self-start rounded-full bg-white/10 px-4 py-1.5 text-[13.5px] text-white/85 ring-1 ring-white/15 backdrop-blur-md"
            style={rise(0)}
          >
            <Link href="/accueil" className="flex items-center gap-1.5 hover:text-white">
              <House className="size-4" /> {t.menu.home}
            </Link>
            {(crumbs ?? [{ label: crumb ?? title }]).map((c) => (
              <span key={c.label} className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="text-[#7BEA72]">
                  ›
                </span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-white">
                    {c.label}
                  </Link>
                ) : (
                  <span className="truncate">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          {eyebrow && (
            <div className="site-rise mt-6" style={rise(60)}>
              {eyebrow}
            </div>
          )}
          <h1
            className={`site-rise ${eyebrow ? 'mt-3' : 'mt-6'} max-w-[680px] font-[family-name:var(--font-display)] leading-[1.08] drop-shadow-[0_4px_24px_rgba(20,4,45,0.45)] ${
              title.length > 40 ? 'text-[32px] md:text-[46px]' : 'text-[44px] md:text-[76px]'
            }`}
            style={rise(120)}
          >
            {title}
          </h1>
          <span
            className="site-draw mt-4 block h-[5px] w-44 rounded-full bg-gradient-to-r from-[#22A33A] via-[#7BEA72] to-transparent"
            aria-hidden
          />
          {subtitle && (
            <div
              className="site-rise mt-6 max-w-[580px] text-[17.5px] leading-8 text-white/90"
              style={rise(260)}
            >
              {subtitle}
            </div>
          )}
          {aside && (
            <div className="absolute top-1/2 right-5 hidden -translate-y-1/2 lg:block">
              <div className="site-float">{aside}</div>
            </div>
          )}
        </div>

        {/* Bord en vague, avec un liseré vert */}
        <svg
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-[-1px] h-[56px] w-full lg:h-[80px]"
          aria-hidden
        >
          <path
            d="M0 52 C 240 92, 480 18, 760 40 S 1240 84, 1440 30"
            fill="none"
            stroke="#22A33A"
            strokeWidth="3"
            className="site-draw-path"
            pathLength={320}
          />
          <path
            d="M0 62 C 240 100, 480 28, 760 50 S 1240 94, 1440 40 L1440 90 L0 90 Z"
            fill="#fff"
          />
        </svg>
      </div>
      {children && (
        <div
          className="site-rise relative z-20 mx-auto -mt-14 max-w-[1200px] px-5"
          style={rise(380)}
        >
          {children}
        </div>
      )}
    </section>
  );
}
