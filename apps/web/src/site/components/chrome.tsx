/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public */
import { ArrowRight, House, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FOOTER_HOME, FOOTER_LINKS, SITE } from '../content/site';
import { BackToTop } from './back-to-top';
import { SiteHeader } from './header';
import { Social } from './icons';

export const VIOLET = '#670CD7';
export const GREEN = '#0ABA00';

/** Texte déjà mis en forme (gras, retours à la ligne) issu du contenu du site : jamais de saisie d'utilisateur. */
export function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={`flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[13px] font-semibold tracking-[2.5px] uppercase ${
        light ? 'text-[#7BEA72]' : 'text-[#0A9A00]'
      }`}
    >
      <span className="h-[2px] w-6 rounded bg-current" aria-hidden />
      {children}
    </p>
  );
}

export function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`font-[family-name:var(--font-poppins)] text-[28px] leading-tight font-semibold text-[#1E0B3D] md:text-[34px] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Pastille tournante « Venez vite travailler pour la santé » avec la flèche verte. */
export function RotatingBadge({ light, className = '' }: { light?: boolean; className?: string }) {
  return (
    <div className={`relative size-[110px] ${className}`} aria-hidden>
      <svg
        viewBox="0 0 100 100"
        className="size-full animate-[spin_18s_linear_infinite] motion-reduce:animate-none"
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
      <ArrowRight className="absolute inset-0 m-auto size-9 stroke-[2.5] text-[#0ABA00]" />
    </div>
  );
}

/** Barre fine au-dessus de l'en-tête : contact, bibliothèque, accès EDUCORE, réseaux. */
function TopBar() {
  return (
    <div className="bg-[#1E0B3D] text-white/85">
      <div className="mx-auto flex min-h-[40px] max-w-[1240px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-1.5 text-[13px]">
        <div className="flex items-center gap-5">
          <a
            href={`tel:${SITE.phones[0]!.replace(/\s/g, '')}`}
            className="flex items-center gap-1.5 hover:text-white"
          >
            <Phone className="size-3.5" /> {SITE.phones[0]}
          </a>
          <a
            href={`mailto:${SITE.email}`}
            className="hidden items-center gap-1.5 hover:text-white md:flex"
          >
            <Mail className="size-3.5" /> {SITE.email}
          </a>
        </div>
        <div className="flex items-center gap-5">
          <Link href="/bibliotheque-numerique" className="hidden hover:text-white sm:inline">
            Bibliothèque numérique
          </Link>
          {/* Entrée dans l'application EDUCORE (personnel, étudiants, enseignants, parents). */}
          <Link href="/connexion" className="font-semibold text-white hover:text-[#7BEA72]">
            Espace EDUCORE
          </Link>
          <SocialLinks small />
        </div>
      </div>
    </div>
  );
}

function SocialLinks({ small }: { small?: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      {SITE.social.map((s) => (
        <a
          key={s.icon}
          href={s.href}
          target="_blank"
          rel="noreferrer"
          aria-label={s.label}
          className={`grid place-items-center rounded-full transition ${
            small
              ? 'size-7 text-white/80 hover:bg-white/10 hover:text-white'
              : 'size-10 bg-white/10 text-white hover:bg-[#670CD7]'
          }`}
        >
          <Social icon={s.icon} className={small ? 'size-3.5' : 'size-4'} />
        </a>
      ))}
    </div>
  );
}

/** Bandeau d'une page intérieure : photo assombrie en violet nuit, titre et fil d'Ariane. */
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
    <section className="relative isolate overflow-hidden bg-[#1E0B3D]">
      <img src={image} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(30,11,61,0.95)_0%,rgba(30,11,61,0.8)_50%,rgba(103,12,215,0.55)_100%)]" />
      <div className="mx-auto flex min-h-[280px] max-w-[1240px] items-center justify-between gap-6 px-5 py-14 text-white md:min-h-[320px]">
        <div className="max-w-3xl">
          <nav
            aria-label="Fil d'Ariane"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-white/75"
          >
            <Link href="/accueil" className="flex items-center gap-1.5 hover:text-white">
              <House className="size-3.5" /> Accueil
            </Link>
            {crumbs.map((c) => (
              <span key={c.label} className="flex items-center gap-2">
                <span aria-hidden>/</span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-white">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-white">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
          <h1 className="mt-4 font-[family-name:var(--font-poppins)] text-[32px] leading-[1.15] font-semibold md:text-[44px]">
            {title}
          </h1>
          <span className="mt-5 block h-[3px] w-16 rounded bg-[#0ABA00]" aria-hidden />
        </div>
        {children}
      </div>
    </section>
  );
}

/** Lettre d'information : l'inscription ouvre un e-mail prérempli vers l'institut. */
function Newsletter() {
  return (
    <div className="grid items-center gap-6 rounded-3xl bg-white/5 p-6 ring-1 ring-white/10 md:grid-cols-[1fr_1.2fr] md:p-8">
      <div>
        <p className="font-[family-name:var(--font-poppins)] text-[20px] font-semibold text-white">
          Restez informé
        </p>
        <p className="mt-1 text-[15px] text-white/70">
          Recevez les nouvelles importantes et les évènements prévus par l’institut.
        </p>
      </div>
      <form
        action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
        method="post"
        encType="text/plain"
        className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-5"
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
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-[#1E0B3D] outline-none placeholder:text-[#8A84A0]"
        />
        <button
          type="submit"
          className="flex h-11 items-center gap-2 rounded-full bg-[#670CD7] px-5 text-[14px] font-semibold text-white hover:bg-[#5208B0]"
        >
          S’abonner <ArrowRight className="size-4" />
        </button>
      </form>
    </div>
  );
}

function Footer() {
  return (
    <footer className="bg-[#1E0B3D] text-white/75">
      <div className="mx-auto max-w-[1240px] px-5 pt-16 pb-8">
        <Newsletter />
        <div className="mt-14 grid gap-12 md:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_1.2fr_1.2fr]">
          <div>
            <span className="inline-block rounded-2xl bg-white p-3">
              <img src={SITE.logo} alt="IUP-Santé" className="h-[46px] w-auto" />
            </span>
            <p className="mt-5 max-w-[300px] text-[15px] leading-6">
              Institut Universitaire Professionnel en Santé : formation, recherche et innovation
              dans les domaines de la santé.
            </p>
            <div className="mt-6">
              <SocialLinks />
            </div>
          </div>
          <FooterColumn title="L’institut" links={FOOTER_HOME} />
          <FooterColumn title="Formations" links={FOOTER_LINKS} />
          <div>
            <p className="font-[family-name:var(--font-poppins)] text-[16px] font-semibold text-white">
              Nos campus
            </p>
            <ul className="mt-4 space-y-5 text-[14px]">
              {SITE.campuses.map((c) => (
                <li key={c.name}>
                  <p className="font-semibold text-white">{c.name}</p>
                  <p className="mt-1 flex items-start gap-2">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-[#7BEA72]" /> {c.address}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-3">
                    {c.phones.map((p) => (
                      <a key={p} href={`tel:${p.replace(/\s/g, '')}`} className="hover:text-white">
                        {p}
                      </a>
                    ))}
                  </p>
                </li>
              ))}
              <li>
                <a
                  href={`mailto:${SITE.email}`}
                  className="flex items-center gap-2 hover:text-white"
                >
                  <Mail className="size-4 text-[#7BEA72]" /> {SITE.email}
                </a>
              </li>
            </ul>
            <p className="mt-6 text-[13px] text-white/60">
              Lundi – vendredi : 08h – 18h · Samedi : 08h – 13h
            </p>
          </div>
        </div>
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-white/55">
          <p>© {new Date().getFullYear()} IUP-Santé. Tous droits réservés.</p>
          <p>
            Développé par{' '}
            <a
              href="https://digitalidentitysn.com/"
              target="_blank"
              rel="noreferrer"
              className="text-white/80 hover:text-white"
            >
              Digital Identity
            </a>
          </p>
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
      <p className="font-[family-name:var(--font-poppins)] text-[16px] font-semibold text-white">
        {title}
      </p>
      <ul className="mt-4 space-y-2.5 text-[14px]">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="transition hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre de toutes les pages du site : barre de contact, en-tête, contenu et pied de page. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-white font-[family-name:var(--font-roboto)] text-[#4B4563]">
      <TopBar />
      <SiteHeader />
      <main>{children}</main>
      <Footer />
      <BackToTop />
    </div>
  );
}
