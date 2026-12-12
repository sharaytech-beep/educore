/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FOOTER_HOME, FOOTER_LINKS, SITE } from '../content/site';
import { BackToTop } from './back-to-top';
import { SiteHeader } from './header';
import { Social } from './icons';

export const VIOLET = '#670CD7';
export const GREEN = '#0ABA00';
/** Encre, texte secondaire, papier et filets du site. */
export const INK = '#16112B';

/** Texte déjà mis en forme (gras, retours à la ligne) issu du contenu du site : jamais de saisie d'utilisateur. */
export function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Sur-titre de section : petites capitales, numéro facultatif (« 01 »). */
export function Eyebrow({
  children,
  light,
  index,
}: {
  children: ReactNode;
  light?: boolean;
  index?: string;
}) {
  return (
    <p
      className={`flex items-center gap-3 text-[12px] font-semibold tracking-[0.2em] uppercase ${
        light ? 'text-white/70' : 'text-[#6B6780]'
      }`}
    >
      {index && <span className={light ? 'text-white' : 'text-[#670CD7]'}>{index}</span>}
      {index && <span className={`h-px w-8 ${light ? 'bg-white/40' : 'bg-[#CFC9BF]'}`} />}
      {children}
    </p>
  );
}

export function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`font-[family-name:var(--font-serif)] text-[32px] leading-[1.1] font-light tracking-[-0.01em] text-[#16112B] md:text-[42px] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Pastille tournante « Venez vite travailler pour la santé » (pages de l'institut). */
export function RotatingBadge({ light, className = '' }: { light?: boolean; className?: string }) {
  return (
    <div className={`relative size-[110px] ${className}`} aria-hidden>
      <svg
        viewBox="0 0 100 100"
        className="size-full animate-[spin_22s_linear_infinite] motion-reduce:animate-none"
      >
        <defs>
          <path id="badge-circle" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
        </defs>
        <text
          className={`text-[10.5px] tracking-[1.5px] uppercase ${light ? 'fill-white' : 'fill-[#670CD7]'}`}
        >
          <textPath href="#badge-circle">Venez vite travailler pour la santé •</textPath>
        </text>
      </svg>
      <ArrowRight className="absolute inset-0 m-auto size-9 stroke-[2] text-[#0ABA00]" />
    </div>
  );
}

/** En-tête d'une page intérieure : fil d'Ariane, grand titre à empattements et photo en regard. */
export function PageBanner({
  title,
  crumbs,
  image,
  children,
}: {
  title: ReactNode;
  crumbs: Array<{ label: string; href?: string }>;
  image: string;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-[#E6E2DA] bg-[#F6F4EF]">
      <div className="mx-auto grid max-w-[1320px] items-stretch gap-0 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-between gap-10 px-6 py-14 md:py-20 lg:pr-16">
          <nav
            aria-label="Fil d'Ariane"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#6B6780]"
          >
            <Link href="/accueil" className="hover:text-[#670CD7]">
              Accueil
            </Link>
            {crumbs.map((c) => (
              <span key={c.label} className="flex items-center gap-2">
                <span aria-hidden className="text-[#B9B3A8]">
                  /
                </span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-[#670CD7]">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-[#16112B]">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          <div className="flex items-end justify-between gap-6">
            <h1 className="font-[family-name:var(--font-serif)] text-[40px] leading-[1.05] font-light tracking-[-0.02em] text-[#16112B] md:text-[60px]">
              {title}
            </h1>
            {children}
          </div>
        </div>
        <div className="relative min-h-[240px] lg:min-h-[380px]">
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-[#F6F4EF] text-[#4A4660]">
      <div className="mx-auto max-w-[1320px] px-6">
        <div className="grid gap-10 border-b border-[#E0DBD1] py-16 lg:grid-cols-[1.4fr_1fr]">
          <p className="font-[family-name:var(--font-serif)] text-[34px] leading-[1.1] font-light text-[#16112B] md:text-[48px]">
            Suivre la vie <em className="text-[#670CD7]">de l’institut.</em>
          </p>
          <div className="lg:justify-self-end">
            <p className="text-[15px]">Recevez les nouvelles et les évènements de l’institut.</p>
            <form
              action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
              method="post"
              encType="text/plain"
              className="mt-4 flex max-w-[440px] items-center border-b border-[#16112B]"
            >
              <label className="sr-only" htmlFor="newsletter-email">
                Votre adresse e-mail
              </label>
              <input
                id="newsletter-email"
                name="email"
                type="email"
                required
                placeholder="Votre adresse e-mail"
                className="h-12 min-w-0 flex-1 bg-transparent text-[16px] text-[#16112B] outline-none placeholder:text-[#8A8698]"
              />
              <button
                type="submit"
                className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.1em] text-[#16112B] uppercase hover:text-[#670CD7]"
              >
                S’abonner <ArrowRight className="size-4" />
              </button>
            </form>
          </div>
        </div>

        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_1.3fr_1.2fr]">
          <div>
            <img src={SITE.logo} alt="IUP-Santé" className="h-[50px] w-auto" />
            <p className="mt-5 max-w-[300px] text-[14px] leading-6">
              Institut Universitaire Professionnel en Santé. Formation, recherche et innovation dans
              les domaines de la santé.
            </p>
            <div className="mt-6 flex gap-2">
              {SITE.social.map((s) => (
                <a
                  key={s.icon}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  className="grid size-10 place-items-center rounded-full border border-[#D6D0C5] text-[#16112B] transition hover:border-[#670CD7] hover:text-[#670CD7]"
                >
                  <Social icon={s.icon} className="size-4" />
                </a>
              ))}
            </div>
          </div>
          <FooterColumn title="Institut" links={FOOTER_HOME} />
          <FooterColumn title="Formations" links={FOOTER_LINKS} />
          <div>
            <p className="text-[12px] font-semibold tracking-[0.2em] text-[#16112B] uppercase">
              Campus
            </p>
            <ul className="mt-5 space-y-5 text-[14px] leading-6">
              {SITE.campuses.map((c) => (
                <li key={c.name}>
                  <p className="font-medium text-[#16112B]">{c.name}</p>
                  <p>{c.address}</p>
                  {c.phones.map((p) => (
                    <a
                      key={p}
                      href={`tel:${p.replace(/\s/g, '')}`}
                      className="block hover:text-[#670CD7]"
                    >
                      {p}
                    </a>
                  ))}
                </li>
              ))}
              <li>
                <a href={`mailto:${SITE.email}`} className="hover:text-[#670CD7]">
                  {SITE.email}
                </a>
                <p className="text-[13px] text-[#8A8698]">Lun. – ven. 8h – 18h · sam. 8h – 13h</p>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E0DBD1] py-6 text-[13px] text-[#8A8698]">
          <p>© {new Date().getFullYear()} IUP-Santé. Tous droits réservés.</p>
          <div className="flex gap-6">
            <Link href="/bibliotheque-numerique" className="hover:text-[#16112B]">
              Bibliothèque numérique
            </Link>
            <Link href="/connexion" className="hover:text-[#16112B]">
              Espace EDUCORE
            </Link>
            <a
              href="https://digitalidentitysn.com/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#16112B]"
            >
              Digital Identity <ArrowUpRight className="size-3.5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: Array<{ label: string; href: string }>;
}) {
  return (
    <div>
      <p className="text-[12px] font-semibold tracking-[0.2em] text-[#16112B] uppercase">{title}</p>
      <ul className="mt-5 space-y-2.5 text-[14px]">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="transition hover:text-[#670CD7]">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre de toutes les pages du site : en-tête, contenu et pied de page. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-white font-[family-name:var(--font-sans)] text-[#4A4660] antialiased">
      <SiteHeader />
      <main>{children}</main>
      <Footer />
      <BackToTop />
    </div>
  );
}
