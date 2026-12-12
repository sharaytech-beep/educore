/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { House } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Bandeau des pages du site (maquettes validées) : panneau violet arrondi à gauche (fil d'Ariane, grand titre à
 * empattements souligné de vert, accroche), photo à droite ; `children` s'affiche sous le bandeau (barre de recherche).
 */
export function SiteHero({
  title,
  crumb,
  crumbs,
  subtitle,
  image,
  alt,
  children,
}: {
  title: string;
  /** Fil d'Ariane : une étape (texte) ou plusieurs (liens possibles). */
  crumb?: string;
  crumbs?: Array<{ label: string; href?: string }>;
  subtitle?: ReactNode;
  image: string;
  alt: string;
  children?: ReactNode;
}) {
  return (
    <section className="relative bg-[#F7F2FE]">
      <div className="relative grid overflow-hidden lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative z-10 bg-gradient-to-br from-[#561C96] to-[#3B0F73] px-5 py-12 text-white lg:py-16 lg:pr-24 lg:pl-[max(20px,calc((100vw-1200px)/2+20px))] lg:[clip-path:ellipse(100%_125%_at_0%_50%)]">
          <nav
            aria-label="Fil d'Ariane"
            className="flex min-w-0 items-center gap-2 text-[14px] text-white/85"
          >
            <Link href="/accueil" className="flex items-center gap-1.5 hover:text-white">
              <House className="size-4" /> Accueil
            </Link>
            {(crumbs ?? [{ label: crumb ?? title }]).map((c) => (
              <span key={c.label} className="flex min-w-0 items-center gap-2">
                <span aria-hidden>›</span>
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
          <h1
            className={`mt-4 font-[family-name:var(--font-display)] leading-[1.1] ${
              title.length > 40 ? 'text-[28px] md:text-[36px]' : 'text-[40px] md:text-[56px]'
            }`}
          >
            {title}
          </h1>
          <span className="mt-3 block h-[4px] w-40 rounded-full bg-[#22A33A]" aria-hidden />
          {subtitle && (
            <div className="mt-6 max-w-[470px] text-[16px] leading-7 text-white/90">{subtitle}</div>
          )}
        </div>
        <div className="relative min-h-[240px] lg:-ml-24">
          <img src={image} alt={alt} className="absolute inset-0 size-full object-cover" />
        </div>
      </div>
      {children && (
        <div className="relative z-20 mx-auto -mt-8 max-w-[1200px] px-5">{children}</div>
      )}
    </section>
  );
}
