/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, House, Phone, UserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { getMe } from '@/lib/session';
import { FORMATIONS } from '../content/formations';
import { FOOTER_HOME, FOOTER_LINKS, SITE } from '../content/site';
import { LangProvider, LangSwitch } from '../i18n/client';
import { getLang, getT } from '../i18n/server';
import { DICTS, translateFee } from '../i18n/dict';
import { AnnouncementTicker } from './announcements';
import { ContactDock, type BotData } from './contact-dock';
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
      className={`font-[family-name:var(--font-roboto)] text-[32px] leading-[1.25] font-bold text-[#670CD7] ${className}`}
    >
      {children}
    </h2>
  );
}

/** Pastille tournante « Venez vite travailler pour la santé » avec la flèche verte.
 *  `className` fixe la place (par défaut dans le flux) ; l'identifiant du cercle est unique par pastille
 *  pour que plusieurs pastilles sur une même page ne se gênent pas. */
let badgeSeq = 0;
export async function RotatingBadge({
  light,
  className = 'relative',
}: {
  light?: boolean;
  className?: string;
}) {
  const T = await getT();
  const id = `badge-circle-${++badgeSeq}`;
  return (
    <div
      className={`z-10 ${/\bsize-/.test(className) ? '' : 'size-[110px]'} ${className}`}
      aria-hidden
    >
      <div className="relative size-full">
        <svg viewBox="0 0 100 100" className="size-full animate-[spin_14s_linear_infinite]">
          <defs>
            <path id={id} d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
          </defs>
          <text
            textLength="232"
            lengthAdjust="spacingAndGlyphs"
            className={`text-[10.5px] tracking-[1.5px] uppercase ${light ? 'fill-white' : 'fill-[#670CD7]'}`}
          >
            <textPath href={`#${id}`}>{T('Venez vite travailler pour la santé •')}</textPath>
          </text>
        </svg>
        <ArrowRight className="absolute inset-0 m-auto size-9 stroke-[2.5] text-[#0ABA00]" />
      </div>
    </div>
  );
}

/**
 * Visiteur connecté à EDUCORE (session complète) : prénom et nom à afficher sur le site, sinon null.
 * Une API injoignable ne doit pas casser le site public : on affiche alors le lien de connexion.
 */
async function connectedVisitor(): Promise<string | null> {
  try {
    const me = await getMe();
    if (!me || me.state !== 'active') return null;
    return `${me.user.firstName} ${me.user.lastName}`.trim() || null;
  } catch {
    return null;
  }
}

/** Pastille « Bonjour Prénom Nom » d'un visiteur connecté ; elle mène à son espace (la connexion redirige). */
export function ConnectedBadge({
  name,
  hello,
  title,
  className = '',
}: {
  name: string;
  hello: string;
  title: string;
  className?: string;
}) {
  return (
    <Link
      href="/connexion"
      title={title}
      className={`flex items-center gap-1.5 font-semibold hover:underline ${className}`}
    >
      <span className="relative grid size-6 place-items-center rounded-full bg-white/15">
        <UserRound className="size-4" aria-hidden />
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[#670CD7] bg-[#0ABA00]" />
      </span>
      <span className="max-w-[220px] truncate">
        {hello} {name}
      </span>
    </Link>
  );
}

/** Barre du haut comme sur iupsante.sn : téléphones à gauche, bibliothèque, EDUCORE et réseaux à droite. */
async function TopBar({ visitor }: { visitor: string | null }) {
  const T = await getT();
  const [phone, whatsapp] = SITE.phones;
  return (
    <div className="border-t-2 border-[#0ABA00] bg-[#670CD7] text-white">
      <div className="mx-auto flex min-h-[48px] max-w-[1140px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-1.5 font-[family-name:var(--font-poppins)] text-[14px]">
        <div className="flex items-center gap-5 font-semibold">
          {phone && (
            <a
              href={`tel:${phone.replace(/\s/g, '')}`}
              className="flex items-center gap-1.5 hover:underline"
            >
              <Phone className="size-4" aria-hidden /> {phone}
            </a>
          )}
          <span className="text-[#0ABA00]">|</span>
          {whatsapp && (
            <a
              href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 hover:underline"
            >
              <Social icon="whatsapp" className="size-4" /> {whatsapp}
            </a>
          )}
          <span className="hidden text-[#0ABA00] sm:inline">|</span>
        </div>
        <div className="hidden shrink-0 items-center gap-3 md:flex">
          <Link href="/bibliotheque-numerique" className="hover:underline">
            {T('Bibliothèque numérique')}
          </Link>
          <span className="text-[#0ABA00]">|</span>
          <Link href="/application" className="hover:underline">
            {T('App Mobile')}
          </Link>
          <span className="text-[#0ABA00]">|</span>
          {/* Entrée dans l'application EDUCORE (connexion du personnel, des étudiants, des enseignants et des parents). */}
          {visitor ? (
            <ConnectedBadge
              name={visitor}
              hello={T('Bonjour')}
              title={T('Connecté : ouvrir mon espace EDUCORE')}
            />
          ) : (
            <Link href="/connexion" className="font-semibold hover:underline">
              EDUCORE
            </Link>
          )}
          <span className="text-[#0ABA00]">|</span>
          <span>{T('Suivez-nous:')}</span>
          <SocialLinks dark />
          <span className="text-[#0ABA00]">|</span>
          <LangSwitch dark />
        </div>
        <div className="flex items-center gap-3 md:hidden">
          {visitor && (
            <ConnectedBadge
              name={visitor}
              hello={T('Bonjour')}
              title={T('Connecté : ouvrir mon espace EDUCORE')}
              className="text-[13px]"
            />
          )}
          <LangSwitch dark />
        </div>
      </div>
      {/* Annonces gérées dans EDUCORE (D-92) : bande affichée seulement s'il y en a. */}
      <AnnouncementTicker />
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
export async function PageBanner({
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
  const T = await getT();
  return (
    <section className="relative overflow-hidden bg-[#670CD7]">
      <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-[#670CD7]/75" />
      <div className="relative mx-auto flex min-h-[300px] max-w-[1140px] items-center justify-between gap-6 px-4 py-14 text-white">
        <div className="max-w-3xl">
          <h1 className="font-[family-name:var(--font-poppins)] text-[32px] leading-[1.25] font-semibold">
            {typeof title === 'string' ? T(title) : title}
          </h1>
          <div className="mt-4 flex items-center gap-1.5" aria-hidden>
            <span className="size-1 rounded-full bg-[#0ABA00]" />
            <span className="size-1 rounded-full bg-[#0ABA00]" />
            <span className="h-[3px] w-24 rounded bg-[#0ABA00]" />
          </div>
          <nav
            aria-label={T("Fil d'Ariane")}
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
                    {T(c.label)}
                  </Link>
                ) : (
                  <span>{T(c.label)}</span>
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
async function Newsletter() {
  const T = await getT();
  return (
    <section className="bg-[#E3E3E3]">
      <div className="mx-auto grid max-w-[1140px] items-center gap-6 px-4 py-10 md:grid-cols-[270px_265px_1fr]">
        <div>
          <Eyebrow>{T('Contactez - nous')}</Eyebrow>
          <p className="mt-3 font-[family-name:var(--font-roboto)] text-[30px] leading-[1.15] font-bold text-[#670CD7]">
            {T('Abonnez-vous à')}
            <br />
            {T('notre Newsletter')}
          </p>
        </div>
        <p className="text-justify text-[16px] leading-[1.6] text-[#7a7a7a]">
          {T(
            'Abonnez-vous à notre newsletter pour recevoir des nouvelles importantes et les évènements prévus par l’institut.',
          )}
        </p>
        <form
          action={`mailto:${SITE.email}?subject=${encodeURIComponent('Inscription à la newsletter')}`}
          method="post"
          encType="text/plain"
          className="flex items-center rounded-full border border-[#670CD7] bg-[#EEEEEE] py-2 pr-6 pl-6"
        >
          <label className="sr-only" htmlFor="newsletter-email">
            {T('Votre adresse e-mail')}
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
            {T('Envoyer')} <ArrowRight className="size-4 text-[#0ABA00]" />
          </button>
        </form>
      </div>
    </section>
  );
}

async function Footer() {
  const T = await getT();
  return (
    <footer className="bg-[#EEEEEE] text-[16px]">
      <div className="mx-auto grid max-w-[1140px] gap-10 px-4 pt-16 pb-10 md:grid-cols-[1.2fr_0.8fr_1.2fr_1fr]">
        <div>
          <p className="font-bold text-[#0ABA00]">IUP Santé</p>
          <p className="leading-[1.25] text-black">
            {T('Institut Universitaire')}
            <br />
            {T('Professionnel en Santé')}
          </p>
          {SITE.campuses.map((c) => (
            <div key={c.name} className="mt-7 max-w-[226px] border-t border-[#670CD7] pt-4">
              <p className="font-bold text-[#670CD7]">{c.name}</p>
              <ul className="leading-[1.6] text-[#54595F]">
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
        <FooterColumn
          title={T('Accueil')}
          links={FOOTER_HOME.map((l) => ({ ...l, label: T(l.label) }))}
        />
        <FooterColumn
          title={T('Liens utiles')}
          links={FOOTER_LINKS.map((l) => ({ ...l, label: T(l.label) }))}
        />
        <div className="md:pt-[60px]">
          <p className="font-[family-name:var(--font-roboto)] text-[26px] font-bold text-[#670CD7]">
            {T('Horaires')}
          </p>
          <ul className="mt-3">
            {SITE.hours.map(([day, time]) => (
              <li
                key={day}
                className="flex justify-between border-b border-[#ddd] py-1.5 text-[#54595F] last:border-0"
              >
                <span>{T(day)}</span>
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
            <span className="text-[#333]">{T('Suivez-nous:')}</span>
            <SocialLinks />
          </div>
          <div className="text-right text-[12px] leading-[1.6] text-[#7a7a7a]">
            <p>{T('Copyrights © 2025 IUP Santé. Tous droits réservés.')}</p>
            <p>
              {T('Développé par:')}{' '}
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
      <p className="font-[family-name:var(--font-roboto)] text-[26px] font-bold text-[#670CD7]">
        {title}
      </p>
      <ul className="mt-3 space-y-2.5">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="leading-[1.6] text-[#54595F] hover:text-[#670CD7]">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cadre de toutes les pages du site, avec l'assistant guidé et les boutons WhatsApp par campus (langue choisie : français ou anglais). */
export async function SiteShell({ children }: { children: ReactNode }) {
  const lang = await getLang();
  const t = DICTS[lang];
  const T = await getT();
  const visitor = await connectedVisitor();
  const bot: BotData = {
    formations: FORMATIONS.map((f) => ({
      slug: f.slug,
      code: f.code.replace(/\s+/g, ''),
      name: `${T(f.name)}${f.option ? ` – ${T(f.option)}` : ''}`,
      kind: f.kind,
      years: f.years,
      required: (() => {
        const v = f.info.find((i) => /diplôme requis/i.test(i.label))?.value;
        return v ? T(v) : null;
      })(),
      fees: f.fees.map((fee) => translateFee(t, fee)),
    })),
    campuses: SITE.campuses.map((c) => ({
      name: T(c.name),
      address: c.address,
      phones: [...c.phones],
      whatsapp: c.whatsapp,
    })),
    hours: SITE.hours.map(([d, h]) => [T(d), h] as const),
    email: SITE.email,
  };
  return (
    <LangProvider lang={lang}>
      <div className="iup-site bg-white font-[family-name:var(--font-roboto)] leading-[1.6] text-[#54595F]">
        <TopBar visitor={visitor} />
        <SiteHeader connected={visitor !== null} />
        <main>{children}</main>
        <Newsletter />
        <Footer />
        <ContactDock data={bot} />
      </div>
    </LangProvider>
  );
}
