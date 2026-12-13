/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { House } from 'lucide-react';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { getDict } from '../i18n/server';

const rise = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * En-tête des pages intérieures, dans la langue visuelle de l'accueil : fond blanc, fil d'Ariane en pastille,
 * titre Manrope violet souligné d'un trait vert, photo à droite découpée en biais avec la bande verte inclinée.
 * `aside` (badge d'habilitation…) flotte dans une carte blanche sur la photo ; `children` chevauche le bas de l'en-tête.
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
  /** Sur la photo, dans une carte blanche (badge d'habilitation…). */
  aside?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = await getDict();
  const long = title.length > 40;
  return (
    <section className="relative">
      <div className="relative isolate flex flex-col overflow-hidden border-b border-[#EEE9F1] bg-white lg:grid lg:min-h-[440px] lg:grid-cols-[52%_48%]">
        {/* Texte */}
        <div
          className={`relative flex flex-col justify-center px-5 pt-10 sm:px-8 lg:py-14 lg:pr-12 lg:pl-[max(1.25rem,calc((100vw-1200px)/2+1.25rem))] ${children ? 'pb-20 lg:pb-24' : 'pb-10'}`}
        >
          <span
            className="absolute -top-28 -left-24 -z-10 size-[380px] rounded-full bg-[#F4EEFD]"
            aria-hidden
          />
          <span
            className="site-dots absolute right-8 bottom-8 -z-10 hidden h-24 w-36 opacity-60 lg:block"
            aria-hidden
          />
          <nav
            aria-label="Fil d'Ariane"
            className="site-rise inline-flex max-w-full min-w-0 items-center gap-2 self-start rounded-full border border-[#EEE9F1] bg-white px-4 py-1.5 text-[13.5px] font-semibold text-[#69636E] shadow-[0_4px_12px_rgba(44,22,48,0.04)]"
            style={rise(0)}
          >
            <Link
              href="/accueil"
              className="flex shrink-0 items-center gap-1.5 text-[#710B83] hover:text-[#36A900]"
            >
              <House className="size-4" /> {t.menu.home}
            </Link>
            {(crumbs ?? [{ label: crumb ?? title }]).map((c) => (
              <span key={c.label} className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="text-[#36A900]">
                  ›
                </span>
                {c.href ? (
                  <Link href={c.href} className="whitespace-nowrap hover:text-[#710B83]">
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
            className={`site-rise ${eyebrow ? 'mt-3' : 'mt-6'} max-w-[640px] font-[family-name:var(--font-poppins)] leading-[1.12] font-extrabold tracking-[-0.02em] text-balance text-[#4C075D] ${
              long
                ? 'text-[28px] md:text-[36px] xl:text-[40px]'
                : 'text-[36px] md:text-[48px] xl:text-[56px]'
            }`}
            style={rise(120)}
          >
            {title}
          </h1>
          <span
            className="site-draw mt-5 block h-[5px] w-28 rounded-full bg-gradient-to-r from-[#36A900] to-[#8BDB4C]"
            aria-hidden
          />
          {subtitle && (
            <div
              className="site-rise mt-6 max-w-[560px] text-[16.5px] leading-7 text-[#5F5866]"
              style={rise(240)}
            >
              {subtitle}
            </div>
          )}
        </div>

        {/* Photo découpée en biais, bande verte inclinée */}
        <div className="relative min-h-[240px] overflow-hidden sm:min-h-[320px] lg:min-h-full lg:[clip-path:polygon(12%_0,100%_0,100%_100%,0_100%)]">
          <img
            src={image}
            alt={alt}
            fetchPriority="high"
            className="site-kenburns absolute inset-0 size-full object-cover"
          />
          <span
            className="absolute inset-0 bg-gradient-to-t from-[#4C075D]/35 via-transparent to-transparent"
            aria-hidden
          />
          <span
            className="absolute -top-[5%] left-[3%] z-10 hidden h-[110%] w-[7%] -skew-x-[15deg] bg-[#36A900] lg:block"
            aria-hidden
          />
          {aside && (
            <div className="site-float absolute top-5 right-5 z-10 max-lg:[&_img]:h-[64px] lg:top-auto rounded-2xl bg-[#4C075D]/90 p-3 ring-1 ring-white/20 shadow-[0_18px_40px_rgba(37,19,45,0.18)] backdrop-blur lg:right-8 lg:bottom-8">
              {aside}
            </div>
          )}
        </div>
      </div>
      {children && (
        <div
          className="site-rise relative z-20 mx-auto -mt-12 max-w-[1200px] px-5"
          style={rise(380)}
        >
          {children}
        </div>
      )}
    </section>
  );
}
