/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, Clock, House, Mail, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FOOTER_HOME, SITE } from '../content/site';
import { AnnouncementTicker } from './announcements';
import { BackToTop } from './back-to-top';
import { SiteHeader } from './header';
import { Social } from './icons';

export const VIOLET = '#561C96';
export const GREEN = '#22A33A';

/** Texte déjà mis en forme (gras, retours à la ligne) issu du contenu du site : jamais de saisie d'utilisateur. */
export function Html({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={`font-[family-name:var(--font-poppins)] text-[15px] font-semibold tracking-[5px] uppercase ${
        light ? 'text-white' : 'text-[#2A0B52]'
      }`}
    >
      {children}
    </p>
  );
}

export function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`font-[Arial,Helvetica,sans-serif] text-[32px] leading-tight font-bold text-[#561C96] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Pastille tournante « Venez vite travailler pour la santé » avec la flèche verte. */
export function RotatingBadge({ light, className = '' }: { light?: boolean; className?: string }) {
  return (
    <div className={`relative size-[110px] ${className}`} aria-hidden>
      <svg viewBox="0 0 100 100" className="size-full animate-[spin_14s_linear_infinite]">
        <defs>
          <path id="badge-circle" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
        </defs>
        <text
          className={`text-[10.5px] tracking-[1.5px] uppercase ${light ? 'fill-white' : 'fill-[#561C96]'}`}
        >
          <textPath href="#badge-circle">Venez vite travailler pour la santé •</textPath>
        </text>
      </svg>
      <ArrowRight className="absolute inset-0 m-auto size-9 stroke-[2.5] text-[#22A33A]" />
    </div>
  );
}

function TopBar() {
  return (
    <div className="bg-[#2A0B52] text-white/90">
      <div className="mx-auto flex min-h-[36px] max-w-[1200px] items-center justify-between gap-6 px-4 py-1 font-[family-name:var(--font-poppins)] text-[13px]">
        <AnnouncementTicker />
        <div className="hidden shrink-0 items-center gap-4 md:flex">
          <Link href="/bibliotheque-numerique" className="hover:underline">
            Bibliothèque numérique
          </Link>
          <span className="text-[#22A33A]">|</span>
          {/* Entrée dans l'application EDUCORE (connexion du personnel, des étudiants, des enseignants et des parents). */}
          <Link href="/connexion" className="font-semibold hover:underline">
            EDUCORE
          </Link>
          <span className="text-[#22A33A]">|</span>
          <span className="hidden sm:inline">Suivez-nous:</span>
          <SocialLinks dark />
        </div>
      </div>
    </div>
  );
}

function SocialLinks({ dark }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {SITE.social.map((s) => (
        <a
          key={s.icon}
          href={s.href}
          target="_blank"
          rel="noreferrer"
          aria-label={s.label}
          className={`grid place-items-center rounded-full text-white transition hover:bg-[#22A33A] ${
            dark ? 'size-7 bg-white/10' : 'size-10 bg-white/10'
          }`}
        >
          <Social icon={s.icon} className="size-4" />
        </a>
      ))}
    </div>
  );
}

/** Bandeau d'une page intérieure : photo teintée de violet, titre, trait vert et fil d'Ariane. */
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
    <section className="relative overflow-hidden bg-[#561C96]">
      <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-[#561C96]/75" />
      <div className="relative mx-auto flex min-h-[300px] max-w-[1140px] items-center justify-between gap-6 px-4 py-14 text-white">
        <div className="max-w-3xl">
          <h1 className="font-[family-name:var(--font-poppins)] text-[32px] leading-tight font-semibold">
            {title}
          </h1>
          <div className="mt-4 flex items-center gap-1.5" aria-hidden>
            <span className="size-1 rounded-full bg-[#22A33A]" />
            <span className="size-1 rounded-full bg-[#22A33A]" />
            <span className="h-[3px] w-24 rounded bg-[#22A33A]" />
          </div>
          <nav
            aria-label="Fil d'Ariane"
            className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[17px]"
          >
            <Link href="/accueil" className="flex items-center gap-1.5 hover:underline">
              <House className="size-4 fill-white" /> IUP-Santé
            </Link>
            {crumbs.map((c) => (
              <span key={c.label} className="flex items-center gap-3">
                <span>/</span>
                {c.href ? (
                  <Link href={c.href} className="hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span>{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        </div>
        {children}
      </div>
    </section>
  );
}

/** Lettre d'information : l'inscription ouvre un e-mail prérempli vers l'institut. */
function Newsletter() {
  return (
    <section className="bg-white px-5 pb-12">
      <div className="relative mx-auto grid max-w-[1200px] items-center gap-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#EAF9E8] to-[#F3FCF1] px-6 py-6 md:grid-cols-[auto_1fr_1.1fr] md:px-10">
        <Mail className="size-12 text-[#22A33A]" strokeWidth={1.5} aria-hidden />
        <div>
          <p className="font-[family-name:var(--font-poppins)] text-[20px] font-bold text-[#561C96]">
            Restez informé de l’actualité de l’IUP-Santé
          </p>
          <p className="mt-1 text-[14px] text-[#333]">
            Recevez nos actualités, nos évènements et nos nouvelles formations.
          </p>
        </div>
        <form
          action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
          method="post"
          encType="text/plain"
          className="flex flex-wrap items-center gap-3"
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
            className="h-12 min-w-0 flex-1 rounded-lg border border-[#D9D9D9] bg-white px-4 text-[15px] outline-none focus:border-[#561C96]"
          />
          <button
            type="submit"
            className="flex h-12 items-center gap-2 rounded-lg bg-[#561C96] px-6 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-[#2A0B52]"
          >
            S’abonner <ArrowRight className="size-4" />
          </button>
        </form>
        <span
          className="absolute top-0 right-0 bottom-0 w-16 bg-[#22A33A] [clip-path:polygon(80%_0,100%_0,100%_100%,20%_100%)] max-md:hidden"
          aria-hidden
        />
        <span
          className="absolute right-0 bottom-0 h-1/2 w-12 bg-[#561C96] [clip-path:polygon(100%_0,100%_100%,0_100%)] max-md:hidden"
          aria-hidden
        />
      </div>
    </section>
  );
}

/** Liens de service vers des pages qui existent (aucun lien mort). */
const SERVICES = [
  { label: 'Espace EDUCORE (étudiants, enseignants)', href: '/connexion' },
  { label: 'Bibliothèque numérique', href: '/bibliotheque-numerique' },
  { label: 'Demande d’admission', href: '/admission' },
  { label: 'Formations continues', href: '/formations-continues' },
  { label: 'Publications', href: '/publication' },
];

function Footer() {
  return (
    <footer className="bg-gradient-to-br from-[#3B0F73] via-[#2A0B52] to-[#1E0640] text-[14px] text-white/80">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 pt-14 pb-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.2fr_1fr_1.1fr_1fr] lg:divide-x lg:divide-white/15 [&>*]:lg:px-6 [&>*:first-child]:lg:pl-0">
        <div>
          <span className="inline-block rounded-xl bg-white p-2.5">
            <img src={SITE.logo} alt="IUP-Santé" className="h-[48px] w-auto" />
          </span>
          <p className="mt-5 leading-6">
            Former, rechercher et innover pour une meilleure santé en Afrique.
          </p>
          <div className="mt-5">
            <SocialLinks />
          </div>
        </div>
        <div>
          <FooterTitle>Nos campus</FooterTitle>
          <ul className="space-y-5">
            {SITE.campuses.map((c) => (
              <li key={c.name} className="flex gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 fill-[#22A33A] text-[#2A0B52]" />
                <div className="leading-6">
                  <p className="font-semibold text-white">{c.name}</p>
                  <p>{c.address}</p>
                  {c.phones.map((p) => (
                    <a
                      key={p}
                      href={`tel:${p.replace(/\s/g, '')}`}
                      className="block hover:text-white"
                    >
                      {p}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <FooterColumn title="Liens rapides" links={FOOTER_HOME} />
        <FooterColumn title="Services" links={SERVICES} />
        <div>
          <FooterTitle>
            <Clock className="size-5 text-[#7BEA72]" /> Horaires d’accueil
          </FooterTitle>
          <ul className="space-y-1.5">
            <li>
              Lundi – Vendredi : <span className="text-white">08H - 18H</span>
            </li>
            <li>
              Samedi : <span className="text-white">08H - 13H</span>
            </li>
          </ul>
          <a
            href={`mailto:${SITE.email}`}
            className="mt-5 flex items-center gap-2 hover:text-white"
          >
            <Mail className="size-4 text-[#7BEA72]" /> {SITE.email}
          </a>
        </div>
      </div>
      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-5 text-[13px] text-white/60">
          <p>© {new Date().getFullYear()} IUP-Santé. Tous droits réservés.</p>
          <p>
            Développé par{' '}
            <a
              href="https://digitalidentitysn.com/"
              target="_blank"
              rel="noreferrer"
              className="text-white/85 hover:text-white"
            >
              Digital Identity
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterTitle({ children }: { children: ReactNode }) {
  return (
    <p className="mb-4 flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[16px] font-semibold text-white">
      {children}
    </p>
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
      <FooterTitle>{title}</FooterTitle>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="group flex items-start gap-2 hover:text-white">
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-[#7BEA72] transition group-hover:translate-x-0.5" />
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre de toutes les pages du site : barre de contact, en-tête, contenu, newsletter et pied de page. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-white font-[family-name:var(--font-roboto)] text-[#54595F]">
      <TopBar />
      <SiteHeader />
      <main>{children}</main>
      <Newsletter />
      <Footer />
      <BackToTop />
    </div>
  );
}
