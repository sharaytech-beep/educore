import {
  ArrowRight,
  Check,
  FileCheck2,
  Mail,
  MailCheck,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Sparkles,
  UserCog,
  ScrollText,
} from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/auth/auth-card';
import {
  ADVANTAGES,
  FAMILIES,
  INSTITUTIONS,
  NAV_AUDIENCES,
  NAV_FEATURES,
  PHOTOS,
  PILLARS,
  SECURITY,
  SHOTS,
  SPACES,
  type Feature,
} from './content';
import { BrowserFrame, PhoneFrame, Photo, SectionTitle } from './frames';
import { ProductTour } from './product-tour';
import { SiteHeader } from './site-header';

export type Contact = { email?: string; whatsapp?: string };

/** Le vrai moyen de demander une démonstration : WhatsApp, sinon e-mail ; rien si aucun contact n'est configuré. */
function demoLinks(contact: Contact) {
  const whatsapp = contact.whatsapp
    ? `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent('Bonjour, je souhaite une démonstration d’EDUCORE.')}`
    : undefined;
  const email = contact.email
    ? `mailto:${contact.email}?subject=${encodeURIComponent('Démonstration EDUCORE')}`
    : undefined;
  return { whatsapp, email, primary: whatsapp ?? email };
}

const CAPTION = 'Captures de l’application EDUCORE, avec des données de démonstration.';

function FeatureCard({ f }: { f: Feature }) {
  const Icon = f.icon;
  return (
    <div
      className={`rounded-2xl border p-5 transition-all ${
        f.soon
          ? 'border-dashed border-line bg-white/60'
          : 'border-line bg-white hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lg hover:shadow-primary/10'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`flex size-10 items-center justify-center rounded-xl ${
            f.soon ? 'bg-surface text-muted' : 'bg-primary-light text-primary'
          }`}
        >
          <Icon className="size-5" aria-hidden />
        </span>
        {f.soon ? (
          <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-bold text-[#92400E]">
            Bientôt disponible
          </span>
        ) : (
          <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success">
            Disponible
          </span>
        )}
      </div>
      <h4 className={`mt-4 font-bold ${f.soon ? 'text-navy/70' : 'text-navy'}`}>{f.title}</h4>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{f.text}</p>
    </div>
  );
}

function Hero({ demo }: { demo?: string }) {
  return (
    <section id="accueil" className="relative -mt-[72px] overflow-hidden pt-[72px]">
      {/* Décor : grille de points et halos violets. */}
      <div className="lp-dots pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute -right-40 -top-40 size-[640px] rounded-full bg-[#C9A6FF]/35 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -left-40 top-1/3 size-[420px] rounded-full bg-primary/10 blur-3xl"
        aria-hidden
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1fr_1.15fr] lg:gap-10 lg:pb-28 lg:pt-16">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-primary shadow-sm ring-1 ring-primary/15">
            <Sparkles className="size-3.5" aria-hidden />
            ERP de l’enseignement supérieur · Afrique francophone
          </p>
          <h1 className="mt-6 text-[2.6rem] font-bold leading-[1.04] tracking-tight text-navy sm:text-[3.6rem] xl:text-[4rem]">
            De l’admission au diplôme,{' '}
            <span className="bg-gradient-to-r from-primary to-[#9F6BFF] bg-clip-text text-transparent">
              pilotez tout votre établissement.
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
            Unifiez la scolarité, la pédagogie, les finances et la communication dans une seule
            plateforme simple, sécurisée et performante.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            {demo ? (
              <a
                href={demo}
                className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-white shadow-xl shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-[#5A0BBE]"
              >
                Demander une démonstration
                <ArrowRight className="size-4" aria-hidden />
              </a>
            ) : (
              <Link
                href="/connexion"
                className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-white shadow-xl shadow-primary/30 transition hover:-translate-y-0.5 hover:bg-[#5A0BBE]"
              >
                Se connecter
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
            <a
              href="#plateforme"
              className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-white px-6 text-base font-bold text-navy shadow-sm ring-1 ring-line transition hover:ring-primary/30"
            >
              Découvrir les fonctionnalités
            </a>
          </div>

          <ul className="mt-12 grid max-w-xl grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {PILLARS.map(({ id, icon: Icon, title }) => (
              <li key={id}>
                <a href={`#${id}`} className="group flex flex-col items-center gap-2 text-center">
                  <span className="flex size-14 items-center justify-center rounded-full bg-white text-primary shadow-md shadow-primary/10 ring-1 ring-primary/15 transition group-hover:-translate-y-0.5 group-hover:bg-primary group-hover:text-white">
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span className="text-sm font-bold text-navy">{title}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Composition : capture réelle du tableau de bord, portail étudiant sur téléphone, deux encarts. */}
        <figure className="relative mx-auto w-full max-w-[720px] lg:max-w-none">
          <div className="lg:translate-x-6">
            <BrowserFrame
              src={SHOTS.dashboard}
              alt="Tableau de bord de la direction dans EDUCORE : effectifs, candidatures, réussite, recettes et impayés"
              priority
            />
          </div>
          <PhoneFrame
            src={SHOTS.studentPortal}
            alt="Espace étudiant EDUCORE sur téléphone : prochains cours"
            className="lp-float absolute -bottom-12 -left-2 w-[118px] sm:-left-6 sm:w-[160px]"
          />
          <div className="lp-float-slow absolute -top-6 right-2 hidden items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-navy/15 ring-1 ring-line sm:flex lg:-right-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-success/10 text-success">
              <FileCheck2 className="size-5" aria-hidden />
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-bold text-navy">Reçu généré</span>
              <span className="text-muted">avec QR code vérifiable</span>
            </span>
          </div>
          <div className="lp-float absolute right-2 top-[58%] hidden items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-navy/15 ring-1 ring-line sm:flex lg:-right-6">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary-light text-primary">
              <MailCheck className="size-5" aria-hidden />
            </span>
            <span className="text-sm leading-tight">
              <span className="block font-bold text-navy">Notes publiées</span>
              <span className="text-muted">étudiants et parents prévenus</span>
            </span>
          </div>
          <figcaption className="mt-16 text-right text-xs text-muted sm:mt-6 lg:pl-6">
            {CAPTION}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function Pillars() {
  return (
    <section id="plateforme" className="scroll-mt-20 bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionTitle
          center
          eyebrow="La plateforme"
          title="Une plateforme. Tous vos services."
          lead="Chaque service travaille dans son espace, sur les mêmes données : une inscription crée la facture, un paiement produit le reçu, une note validée nourrit le bulletin."
        />
        <div className="mt-14 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {PILLARS.map(({ id, icon: Icon, title, text, shot, shotAlt }) => (
            <article
              key={id}
              className="group flex flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-2xl hover:shadow-primary/10"
            >
              <div className="relative h-44 overflow-hidden bg-gradient-to-br from-primary-light to-[#EDE3FC] px-5 pt-5">
                {/* eslint-disable-next-line @next/next/no-img-element -- capture WebP optimisée */}
                <img
                  src={shot}
                  alt={shotAlt}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full rounded-t-xl object-cover object-left-top shadow-lg ring-1 ring-navy/10 transition-transform duration-500 group-hover:scale-[1.03]"
                  style={{ aspectRatio: id === 'communication' ? '560 / 1212' : '1600 / 1000' }}
                />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <span className="relative z-10 -mt-12 flex size-12 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30 ring-4 ring-white">
                  <Icon className="size-6" aria-hidden />
                </span>
                <h3 className="mt-4 text-xl font-bold uppercase tracking-wide text-navy">
                  {title}
                </h3>
                <p className="mt-2 flex-1 leading-relaxed text-muted">{text}</p>
                <a
                  href={`#${id}`}
                  className="mt-5 inline-flex items-center gap-1.5 font-bold text-primary"
                >
                  En savoir plus
                  <ArrowRight
                    className="size-4 transition-transform group-hover:translate-x-1"
                    aria-hidden
                  />
                  <span className="sr-only">sur {title}</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Why() {
  return (
    <section className="relative overflow-hidden bg-navy py-20 text-white sm:py-28">
      <div className="lp-dots-dark pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute -right-32 top-10 size-[520px] rounded-full bg-primary/40 blur-3xl"
        aria-hidden
      />
      <div className="relative mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
        <div>
          <SectionTitle
            inverse
            eyebrow="Pourquoi EDUCORE"
            title="Simplifiez votre gestion. Concentrez-vous sur l’essentiel."
            lead="Moins de papier, moins de ressaisie, moins d’erreurs : vos équipes passent leur temps sur les étudiants, pas sur les tableurs."
          />
          <div className="relative mt-10 aspect-[16/10] overflow-hidden rounded-3xl ring-1 ring-white/15">
            <Photo
              src={PHOTOS.office}
              alt="Une responsable administrative travaille sur ordinateur"
              position="60% 40%"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-navy/70 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex items-center gap-3 rounded-2xl bg-white/95 p-3 text-navy shadow-xl sm:right-auto">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary-light text-primary">
                <Check className="size-5" aria-hidden />
              </span>
              <span className="text-sm leading-tight">
                <span className="block font-bold">Facture créée à l’inscription</span>
                <span className="text-muted">sans ressaisie par la comptabilité</span>
              </span>
            </div>
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {ADVANTAGES.map(({ icon: Icon, title, text }, i) => (
            <li
              key={title}
              className={`rounded-2xl bg-white/[0.06] p-6 ring-1 ring-white/10 backdrop-blur-sm transition hover:bg-white/[0.1] ${
                i === ADVANTAGES.length - 1 ? 'sm:col-span-2' : ''
              }`}
            >
              <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B3DFF] to-primary text-white shadow-lg shadow-black/20">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1.5 leading-relaxed text-white/65">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Audiences() {
  return (
    <section id="pour-qui" className="scroll-mt-20 bg-surface py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-2 lg:items-center">
        {/* Mosaïque de photographies. */}
        <div className="grid h-[420px] grid-cols-2 grid-rows-2 gap-4 sm:h-[540px]">
          <div className="row-span-2 overflow-hidden rounded-3xl">
            <Photo
              src={PHOTOS.graduate}
              alt="Un jeune diplômé en toge, souriant"
              position="50% 30%"
            />
          </div>
          <div className="overflow-hidden rounded-3xl">
            <Photo
              src={PHOTOS.student}
              alt="Un étudiant travaille sur son ordinateur portable"
              position="40% 30%"
            />
          </div>
          <div className="relative overflow-hidden rounded-3xl">
            <Photo
              src={PHOTOS.ceremony}
              alt="Deux diplômées en toge lors d’une cérémonie de remise des diplômes"
              position="50% 25%"
            />
          </div>
        </div>

        <div>
          <SectionTitle
            eyebrow="Pour qui ?"
            title="Une solution pensée pour les établissements d’enseignement supérieur."
            lead="Publics ou privés, d’une seule filière ou de plusieurs campus : EDUCORE s’adapte à votre organisation, à vos règles de calcul et à vos documents."
          />
          <ul className="mt-10 space-y-3">
            {INSTITUTIONS.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="flex items-start gap-4 rounded-2xl border border-line bg-white p-4 transition hover:border-primary/25 hover:shadow-md hover:shadow-primary/5"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-navy">{title}</span>
                  <span className="block text-[15px] text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Interface() {
  return (
    <section id="apercu" className="relative scroll-mt-20 overflow-hidden bg-white py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionTitle
          eyebrow="Une interface simple et intuitive"
          title="Chaque profil retrouve ses outils, sans formation longue."
          lead="Voici les écrans réels de l’application. Choisissez un espace pour le découvrir."
        />
        <ProductTour spaces={SPACES} />
        <p className="mt-4 text-sm text-muted">{CAPTION}</p>

        {/* Portails mobiles. */}
        <div className="relative mt-24 overflow-hidden rounded-[2rem] bg-gradient-to-br from-primary-light via-white to-[#EDE3FC] px-6 py-12 ring-1 ring-primary/10 sm:px-12 lg:py-16">
          <div className="lp-dots pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="relative grid items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">
                Sur téléphone aussi
              </p>
              <h3 className="mt-3 text-3xl font-bold leading-tight text-navy">
                Un espace pour chaque étudiant, parent et enseignant.
              </h3>
              <ul className="mt-6 space-y-3 text-muted">
                {[
                  'Étudiants : emploi du temps, notes, absences, paiements et documents.',
                  'Parents : suivi des enfants, notes, absences et situation financière.',
                  'Enseignants : appel, saisie des notes, classes et supports de cours.',
                  'Installable comme une application, sans passer par un magasin d’applications.',
                ].map((t) => (
                  <li key={t} className="flex gap-3">
                    <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex items-end justify-center gap-3 sm:gap-6">
              <PhoneFrame
                src={SHOTS.parentPortal}
                alt="Espace parent EDUCORE sur téléphone"
                className="w-[30%] max-w-[190px] translate-y-6"
              />
              <PhoneFrame
                src={SHOTS.studentPortal}
                alt="Espace étudiant EDUCORE sur téléphone"
                className="w-[34%] max-w-[220px]"
              />
              <PhoneFrame
                src={SHOTS.teacherPortal}
                alt="Espace enseignant EDUCORE sur téléphone"
                className="w-[30%] max-w-[190px] translate-y-6"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function AllFeatures() {
  const all = FAMILIES.flatMap((f) => f.features);
  const available = all.filter((f) => !f.soon).length;
  const soon = all.length - available;
  return (
    <section id="fonctionnalites" className="scroll-mt-20 bg-surface py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionTitle
          eyebrow="Fonctionnalités"
          title="Tout ce que fait EDUCORE, module par module."
          lead={`${available} fonctionnalités disponibles aujourd’hui, ${soon} en préparation.`}
        />
        <div className="mt-14 space-y-14">
          {FAMILIES.map((fam) => (
            <div key={fam.id} id={fam.id} className="scroll-mt-24">
              <h3 className="flex items-center gap-3 border-b border-line pb-4 text-xl font-bold text-navy">
                <span className="h-6 w-1.5 rounded-full bg-primary" aria-hidden />
                {fam.title}
              </h3>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {fam.features.map((f) => (
                  <FeatureCard key={f.title} f={f} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Security() {
  return (
    <section id="securite" className="scroll-mt-20 bg-white py-20 sm:py-28">
      <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        <div>
          <SectionTitle
            eyebrow="Sécurité et fiabilité"
            title="Vos données académiques méritent une protection sérieuse."
          />
          <ul className="mt-10 grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {SECURITY.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-bold text-navy">{title}</span>
                  <span className="mt-1 block text-[15px] leading-relaxed text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Illustration : les protections réellement en place. */}
        <div className="relative mx-auto flex aspect-square w-full max-w-[460px] items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary-light to-[#EDE3FC]" />
          <div className="absolute inset-10 rounded-full border border-dashed border-primary/25" />
          <div className="absolute inset-24 rounded-full border border-primary/15 bg-white/60" />
          <span className="relative flex size-32 items-center justify-center rounded-[2rem] bg-gradient-to-br from-[#8B3DFF] to-primary text-white shadow-2xl shadow-primary/40">
            <ShieldCheck className="size-16" strokeWidth={1.5} aria-hidden />
          </span>
          {[
            { icon: UserCog, label: 'Rôles et droits', pos: 'left-0 top-14' },
            { icon: Mail, label: 'Code par e-mail', pos: 'right-0 top-24' },
            { icon: ScrollText, label: 'Journal d’audit', pos: 'bottom-16 left-4' },
            { icon: QrCode, label: 'QR vérifiable', pos: 'bottom-8 right-6' },
          ].map(({ icon: Icon, label, pos }) => (
            <span
              key={label}
              className={`absolute flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm font-bold text-navy shadow-lg shadow-navy/10 ring-1 ring-line ${pos}`}
            >
              <Icon className="size-4 text-primary" aria-hidden />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function CallToAction({ contact }: { contact: Contact }) {
  const links = demoLinks(contact);
  return (
    <section id="contact" className="scroll-mt-20 bg-white px-5 pb-20 sm:px-8 sm:pb-28">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-navy via-[#2E1460] to-primary text-white">
        <div className="lp-dots-dark pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-[#9F6BFF]/40 blur-3xl"
          aria-hidden
        />
        <div className="relative grid items-center gap-10 px-7 py-14 sm:px-14 lg:grid-cols-[1fr_1fr] lg:py-20">
          <div>
            <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]">
              Votre établissement mérite une gestion plus intelligente.
            </h2>
            <p className="mt-5 max-w-xl text-lg text-white/75">
              Découvrez comment EDUCORE peut transformer votre organisation administrative,
              académique et financière.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              {links.whatsapp && (
                <a
                  href={links.whatsapp}
                  className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-white px-6 font-bold text-navy shadow-xl shadow-black/20 transition hover:-translate-y-0.5"
                >
                  <MessageCircle className="size-5 text-success" aria-hidden />
                  Demander une démonstration
                </a>
              )}
              {links.email && (
                <a
                  href={links.email}
                  className={`inline-flex h-[52px] items-center gap-2 rounded-xl px-6 font-bold transition hover:-translate-y-0.5 ${
                    links.whatsapp
                      ? 'bg-white/10 text-white ring-1 ring-white/30 hover:bg-white/20'
                      : 'bg-white text-navy shadow-xl shadow-black/20'
                  }`}
                >
                  <Mail className="size-5" aria-hidden />
                  {links.whatsapp ? 'Nous écrire' : 'Demander une démonstration'}
                </a>
              )}
              <Link
                href="/connexion"
                className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-white/10 px-6 font-bold text-white ring-1 ring-white/30 transition hover:bg-white/20"
              >
                Se connecter
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
            {!links.primary && (
              <p className="mt-5 text-sm text-white/60">
                Votre établissement utilise déjà EDUCORE ? Connectez-vous avec le compte reçu par
                e-mail.
              </p>
            )}
          </div>
          <div className="relative hidden lg:block">
            <BrowserFrame
              src={SHOTS.reports}
              alt="Rapports financiers dans EDUCORE"
              className="translate-x-10 rotate-[-2deg]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer({ contact }: { contact: Contact }) {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-navy text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo inverse />
          <p className="mt-5 max-w-sm leading-relaxed">
            EDUCORE est l’ERP des universités, instituts et écoles professionnelles d’Afrique
            francophone : scolarité, pédagogie, finances et communication dans une seule plateforme.
          </p>
        </div>
        <div>
          <p className="font-bold text-white">Navigation</p>
          <ul className="mt-4 space-y-2.5">
            {[
              ['#accueil', 'Accueil'],
              ['#plateforme', 'La plateforme'],
              ['#pour-qui', 'Pour qui ?'],
              ['#apercu', 'Aperçu de l’interface'],
              ['#securite', 'Sécurité'],
            ].map(([href, label]) => (
              <li key={href}>
                <a href={href} className="hover:text-white">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-bold text-white">Fonctionnalités</p>
          <ul className="mt-4 space-y-2.5">
            {FAMILIES.map((f) => (
              <li key={f.id}>
                <a href={`#${f.id}`} className="hover:text-white">
                  {f.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="font-bold text-white">Accès et contact</p>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link href="/connexion" className="hover:text-white">
                Se connecter
              </Link>
            </li>
            <li>
              <Link href="/verifier" className="inline-flex items-center gap-1.5 hover:text-white">
                <QrCode className="size-4" aria-hidden />
                Vérifier un document
              </Link>
            </li>
            {contact.email && (
              <li>
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-1.5 hover:text-white"
                >
                  <Mail className="size-4" aria-hidden />
                  {contact.email}
                </a>
              </li>
            )}
            {contact.whatsapp && (
              <li>
                <a
                  href={`https://wa.me/${contact.whatsapp}`}
                  className="inline-flex items-center gap-1.5 hover:text-white"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  WhatsApp
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-white/50 sm:px-8">
          <span>© {year} EDUCORE. Tous droits réservés.</span>
          <span>Photographies : Unsplash. Captures : données de démonstration.</span>
        </div>
      </div>
    </footer>
  );
}

export function Landing({ contact }: { contact: Contact }) {
  const demo = demoLinks(contact).primary;
  return (
    <div className="lp-scroll min-h-screen overflow-x-clip bg-[#FBF9FF] text-navy">
      <a
        href="#plateforme"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Aller au contenu
      </a>
      <SiteHeader features={NAV_FEATURES} audiences={NAV_AUDIENCES} demoHref={demo} />
      <main>
        <Hero demo={demo} />
        <Pillars />
        <Why />
        <Audiences />
        <Interface />
        <AllFeatures />
        <Security />
        <CallToAction contact={contact} />
      </main>
      <Footer contact={contact} />
    </div>
  );
}
