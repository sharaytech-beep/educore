/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, Clock, LogIn, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FORMATIONS } from '../content/formations';
import { FOOTER_HOME, SITE } from '../content/site';
import { translateFee, type Dict } from '../i18n/dict';
import { LangProvider, LangSwitch } from '../i18n/client';
import { getDict } from '../i18n/server';
import { ContactDock, type BotData } from './contact-dock';
import { AnnouncementTicker } from './announcements';
import { BackToTop } from './back-to-top';
import { RevealObserver } from './effects';
import { SiteHeader } from './header';
import { SiteHero } from './site-hero';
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
      className={`font-[family-name:var(--font-poppins)] text-[28px] leading-tight font-extrabold tracking-[-0.01em] text-[#4C075D] md:text-[32px] ${className}`}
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

function TopBar({ t }: { t: Dict }) {
  const phone = SITE.phones[1] ?? SITE.phones[0] ?? '';
  return (
    <div className="relative bg-[#1E0B3D] text-white/85">
      <div className="mx-auto flex min-h-[42px] max-w-[1200px] items-center justify-between gap-6 px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[13px]">
        <div className="flex min-w-0 flex-1 items-center gap-5">
          <div className="flex shrink-0 items-center gap-5">
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-2 transition hover:text-white"
            >
              <Phone className="size-3.5 text-[#7BEA72]" aria-hidden />
              {phone}
            </a>
            <a
              href={`mailto:${SITE.email}`}
              className="hidden items-center gap-2 transition hover:text-white xl:inline-flex"
            >
              <Mail className="size-3.5 text-[#7BEA72]" aria-hidden />
              {SITE.email}
            </a>
            <span className="hidden h-4 w-px bg-white/15 sm:block" aria-hidden />
          </div>
          <AnnouncementTicker />
        </div>
        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <LangSwitch dark />
          <Link
            href="/bibliotheque-numerique"
            className="rounded-full px-3 py-1 transition hover:bg-white/10 hover:text-white"
          >
            {t.top.library}
          </Link>
          <SocialLinks dark />
          {/* Entrée dans l'application EDUCORE (connexion du personnel, des étudiants, des enseignants et des parents). */}
          <Link
            href="/connexion"
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#22A33A] to-[#670CD7] px-4 py-1 font-semibold text-white shadow-[0_6px_16px_rgba(103,12,215,0.35)] transition hover:brightness-110"
          >
            <LogIn className="size-3.5" aria-hidden />
            EDUCORE
          </Link>
        </div>
      </div>
      <span
        className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#22A33A] via-[#670CD7] to-[#22A33A]"
        aria-hidden
      />
    </div>
  );
}

function SocialLinks({ dark, light }: { dark?: boolean; light?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {SITE.social.map((s) => (
        <a
          key={s.icon}
          href={s.href}
          target="_blank"
          rel="noreferrer"
          aria-label={s.label}
          className={`grid place-items-center rounded-full transition hover:bg-[#36A900] hover:text-white ${
            dark
              ? 'size-7 bg-white/10 text-white'
              : light
                ? 'size-10 bg-[#F4EEFD] text-[#710B83]'
                : 'size-10 bg-white/10 text-white'
          }`}
        >
          <Social icon={s.icon} className="size-4" />
        </a>
      ))}
    </div>
  );
}

/** Bandeau d'une page intérieure : celui des maquettes (panneau violet arrondi, titre, photo). */
export function PageBanner({
  title,
  crumbs,
  image,
}: {
  title: string;
  crumbs: Array<{ label: string; href?: string }>;
  image: string;
}) {
  return <SiteHero title={title} crumbs={crumbs} image={image} alt="" />;
}

/** Lettre d'information : l'inscription ouvre un e-mail prérempli vers l'institut. */
function Newsletter({ t }: { t: Dict }) {
  return (
    <section className="bg-white px-5 pb-12">
      <div className="relative mx-auto grid max-w-[1200px] items-center gap-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#EAF9E8] to-[#F3FCF1] px-6 py-6 md:grid-cols-[auto_1fr_1.1fr] md:px-10">
        <Mail className="size-12 text-[#22A33A]" strokeWidth={1.5} aria-hidden />
        <div>
          <p className="font-[family-name:var(--font-poppins)] text-[20px] font-bold text-[#561C96]">
            {t.footer.newsTitle}
          </p>
          <p className="mt-1 text-[14px] text-[#333]">{t.footer.newsText}</p>
        </div>
        <form
          action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
          method="post"
          encType="text/plain"
          className="flex flex-wrap items-center gap-3"
        >
          <label className="sr-only" htmlFor="newsletter-email">
            {t.footer.newsEmail}
          </label>
          <input
            id="newsletter-email"
            name="email"
            type="email"
            required
            placeholder={t.footer.newsEmail}
            className="h-12 min-w-0 flex-1 rounded-lg border border-[#D9D9D9] bg-white px-4 text-[15px] outline-none focus:border-[#561C96]"
          />
          <button
            type="submit"
            className="flex h-12 items-center gap-2 rounded-lg bg-[#561C96] px-6 font-[family-name:var(--font-poppins)] text-[14px] font-semibold text-white hover:bg-[#2A0B52]"
          >
            {t.footer.subscribe} <ArrowRight className="size-4" />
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
const services = (t: Dict) => [
  { label: t.footer.educore, href: '/connexion' },
  { label: t.top.library, href: '/bibliotheque-numerique' },
  { label: t.menu.admissionRequest, href: '/admission' },
  { label: t.footer.continuing, href: '/formations-continues' },
  { label: t.footer.publications, href: '/publication' },
];

function Footer({ t }: { t: Dict }) {
  return (
    <footer className="border-t border-[#ECE8EF] bg-white text-[14px] text-[#69636E]">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 pt-14 pb-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1.2fr_1fr_1.1fr_1fr] lg:divide-x lg:divide-[#ECE8EF] [&>*]:lg:px-6 [&>*:first-child]:lg:pl-0">
        <div>
          <img src={SITE.logo} alt="IUP-Santé" className="h-[58px] w-auto" />
          <p className="mt-5 leading-6">{t.footer.tagline}</p>
          <div className="mt-5">
            <SocialLinks light />
          </div>
        </div>
        <div>
          <FooterTitle>{t.footer.campuses}</FooterTitle>
          <ul className="space-y-5">
            {SITE.campuses.map((c) => (
              <li key={c.name} className="flex gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 text-[#36A900]" />
                <div className="leading-6">
                  <p className="font-semibold text-[#4C075D]">{c.name}</p>
                  <p>{c.address}</p>
                  {c.phones.map((p) => (
                    <a
                      key={p}
                      href={`tel:${p.replace(/\s/g, '')}`}
                      className="block hover:text-[#36A900]"
                    >
                      {p}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <FooterColumn
          title={t.footer.quick}
          links={FOOTER_HOME.map((l) => ({
            href: l.href,
            label:
              l.href === '/admission'
                ? t.menu.admission
                : (((t.menu as Record<string, unknown>)[l.href] as string | undefined) ?? l.label),
          }))}
        />
        <FooterColumn title={t.footer.services} links={services(t)} />
        <div>
          <FooterTitle>
            <Clock className="size-5 text-[#36A900]" /> {t.footer.hours}
          </FooterTitle>
          <ul className="space-y-1.5">
            <li>
              {t.footer.weekdays} : <span className="font-semibold text-[#4C075D]">08H - 18H</span>
            </li>
            <li>
              {t.footer.saturday} : <span className="font-semibold text-[#4C075D]">08H - 13H</span>
            </li>
          </ul>
          <a
            href={`mailto:${SITE.email}`}
            className="mt-5 flex items-center gap-2 hover:text-[#36A900]"
          >
            <Mail className="size-4 text-[#36A900]" /> {SITE.email}
          </a>
        </div>
      </div>
      <div className="bg-[#4C075D]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-4 text-[12.5px] text-white/85">
          <p>
            © {new Date().getFullYear()} IUP-Santé. {t.footer.rights}
          </p>
          <p>
            {t.footer.madeBy}{' '}
            <a
              href="https://digitalidentitysn.com/"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-white hover:text-[#8BD43A]"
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
    <p className="mb-4 flex items-center gap-2 font-[family-name:var(--font-poppins)] text-[15px] font-extrabold text-[#4C075D]">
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
            <Link href={l.href} className="group flex items-start gap-2 hover:text-[#36A900]">
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-[#36A900] transition group-hover:translate-x-0.5" />
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre de toutes les pages du site : barre de contact, en-tête, contenu, newsletter et pied de page. */
export async function SiteShell({ children }: { children: ReactNode }) {
  const { lang, t } = await getDict();
  const bot: BotData = {
    formations: FORMATIONS.map((f) => ({
      slug: f.slug,
      code: f.code.replace(/\s+/g, ''),
      name: `${f.name}${f.option ? ` – ${f.option}` : ''}`,
      kind: f.kind,
      years: f.years,
      required: f.info.find((i) => /diplôme requis/i.test(i.label))?.value ?? null,
      fees: f.fees.map((fee) => translateFee(t, fee)),
    })),
    campuses: SITE.campuses.map((c) => ({
      name: c.name,
      address: c.address,
      phones: [...c.phones],
      whatsapp: c.whatsapp,
    })),
    hours: SITE.hours,
    email: SITE.email,
  };
  return (
    <LangProvider lang={lang}>
      <div lang={lang} className="bg-white font-[family-name:var(--font-roboto)] text-[#54595F]">
        <TopBar t={t} />
        <SiteHeader />
        <main>{children}</main>
        <Newsletter t={t} />
        <Footer t={t} />
        <BackToTop />
        <ContactDock data={bot} />
        <RevealObserver />
      </div>
    </LangProvider>
  );
}
