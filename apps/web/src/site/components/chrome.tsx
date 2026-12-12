/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, House, Phone } from 'lucide-react';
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
      className={`font-[family-name:var(--font-poppins)] text-[15px] font-semibold tracking-[5px] uppercase ${
        light ? 'text-white' : 'text-[#23014E]'
      }`}
    >
      {children}
    </p>
  );
}

export function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2
      className={`font-[Arial,Helvetica,sans-serif] text-[32px] leading-tight font-bold text-[#670CD7] ${className}`}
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
          className={`text-[10.5px] tracking-[1.5px] uppercase ${light ? 'fill-white' : 'fill-[#670CD7]'}`}
        >
          <textPath href="#badge-circle">Venez vite travailler pour la santé •</textPath>
        </text>
      </svg>
      <ArrowRight className="absolute inset-0 m-auto size-9 stroke-[2.5] text-[#0ABA00]" />
    </div>
  );
}

function TopBar() {
  return (
    <div className="border-t-2 border-[#0ABA00] bg-[#670CD7] text-white">
      <div className="mx-auto flex min-h-[48px] max-w-[1140px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[14px]">
        <div className="flex items-center gap-5 font-semibold">
          <a
            href={`tel:${SITE.phones[0]!.replace(/\s/g, '')}`}
            className="flex items-center gap-1.5"
          >
            <Phone className="size-4" /> {SITE.phones[0]}
          </a>
          <span className="text-[#0ABA00]">|</span>
          <a
            href={`https://wa.me/${SITE.phones[1]!.replace(/\D/g, '')}`}
            className="flex items-center gap-1.5"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3Z" />
            </svg>
            {SITE.phones[1]}
          </a>
          <span className="hidden text-[#0ABA00] sm:inline">|</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/bibliotheque-numerique" className="hover:underline">
            Bibliothèque numérique
          </Link>
          <span className="text-[#0ABA00]">|</span>
          {/* Entrée dans l'application EDUCORE (connexion du personnel, des étudiants, des enseignants et des parents). */}
          <Link href="/connexion" className="font-semibold hover:underline">
            EDUCORE
          </Link>
          <span className="text-[#0ABA00]">|</span>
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
          className={`grid place-items-center rounded-full text-white transition hover:bg-[#0ABA00] ${
            dark ? 'size-8 bg-[#23014E]' : 'size-9 bg-[#670CD7]'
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
    <section className="relative overflow-hidden bg-[#670CD7]">
      <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-[#670CD7]/75" />
      <div className="relative mx-auto flex min-h-[300px] max-w-[1140px] items-center justify-between gap-6 px-4 py-14 text-white">
        <div className="max-w-3xl">
          <h1 className="font-[family-name:var(--font-poppins)] text-[32px] leading-tight font-semibold">
            {title}
          </h1>
          <div className="mt-4 flex items-center gap-1.5" aria-hidden>
            <span className="size-1 rounded-full bg-[#0ABA00]" />
            <span className="size-1 rounded-full bg-[#0ABA00]" />
            <span className="h-[3px] w-24 rounded bg-[#0ABA00]" />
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

/** « Contactez-nous » : l'inscription à la newsletter ouvre un e-mail prérempli vers l'institut. */
function Newsletter() {
  return (
    <section className="bg-[#E3E3E3]">
      <div className="mx-auto grid max-w-[1140px] items-center gap-6 px-4 py-10 md:grid-cols-[270px_265px_1fr]">
        <div>
          <Eyebrow>Contactez - nous</Eyebrow>
          <p className="mt-3 font-[Arial,Helvetica,sans-serif] text-[30px] leading-[1] font-bold text-[#670CD7]">
            Abonnez-vous à<br />
            notre Newsletter
          </p>
        </div>
        <p className="text-justify text-[16px] leading-6 text-[#7a7a7a]">
          Abonnez-vous à notre newsletter pour recevoir des nouvelles importantes et les évènements
          prévus par l’institut.
        </p>
        <form
          action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
          method="post"
          encType="text/plain"
          className="flex items-center rounded-full border border-[#670CD7] bg-[#EEEEEE] py-2 pr-6 pl-6"
        >
          <label className="sr-only" htmlFor="newsletter-email">
            Votre adresse e-mail
          </label>
          <input
            id="newsletter-email"
            name="email"
            type="email"
            required
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none"
          />
          <button
            type="submit"
            className="flex items-center gap-2 border-l border-[#670CD7] pl-3 font-[family-name:var(--font-poppins)] text-[15px] text-[#670CD7]"
          >
            Envoyer <ArrowRight className="size-4 text-[#0ABA00]" />
          </button>
        </form>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-[#EEEEEE] text-[16px]">
      <div className="mx-auto grid max-w-[1140px] gap-10 px-4 pt-16 pb-10 md:grid-cols-[1.2fr_0.8fr_1.2fr_1fr]">
        <div>
          <p className="font-bold text-[#0ABA00]">IUP Santé</p>
          <p className="leading-tight text-black">
            Institut Universitaire
            <br />
            Professionnel en Santé
          </p>
          {SITE.campuses.map((c) => (
            <div key={c.name} className="mt-7 max-w-[226px] border-t border-[#670CD7] pt-4">
              <p className="font-bold text-[#670CD7]">{c.name}</p>
              <ul className="leading-6 text-[#54595F]">
                <li>{c.address}</li>
                {c.phones.map((p) => (
                  <li key={p}>
                    <a href={`tel:${p.replace(/\s/g, '')}`}>{p}</a>
                  </li>
                ))}
                <li>
                  <a href={`mailto:${SITE.email}`}>{SITE.email}</a>
                </li>
              </ul>
            </div>
          ))}
        </div>
        <FooterColumn title="Accueil" links={FOOTER_HOME} />
        <FooterColumn title="Liens utiles" links={FOOTER_LINKS} />
        <div className="md:pt-[60px]">
          <p className="font-[Arial,Helvetica,sans-serif] text-[26px] font-bold text-[#670CD7]">
            Horaires
          </p>
          <ul className="mt-3">
            {SITE.hours.map(([day, time]) => (
              <li
                key={day}
                className="flex justify-between border-b border-[#ddd] py-1.5 text-[#54595F] last:border-0"
              >
                <span>{day}</span>
                <span>{time}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-[1140px] px-4 pb-10">
        <div className="flex items-center gap-8">
          <span className="h-px flex-1 bg-[#670CD7]" />
          <span className="block h-[52px] w-[46px] overflow-hidden">
            <img src={SITE.logo} alt="" className="h-[52px] max-w-none" />
          </span>
          <span className="h-px flex-1 bg-[#670CD7]" />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-14">
            <span className="text-[#333]">Suivez-nous:</span>
            <SocialLinks />
          </div>
          <div className="text-right text-[12px] leading-5 text-[#7a7a7a]">
            <p>Copyrights © 2025 IUP Santé. Tous droits réservés.</p>
            <p>
              Développé par:{' '}
              <a
                href="https://digitalidentitysn.com/"
                target="_blank"
                rel="noreferrer"
                className="text-[#333]"
              >
                Digital Identity
              </a>
            </p>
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
    <div className="md:pt-[60px]">
      <p className="font-[Arial,Helvetica,sans-serif] text-[26px] font-bold text-[#670CD7]">
        {title}
      </p>
      <ul className="mt-3 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="leading-6 text-[#54595F] hover:text-[#670CD7]">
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
