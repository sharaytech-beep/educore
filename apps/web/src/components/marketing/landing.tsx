import {
  ArrowRight,
  BarChart3,
  Award,
  Banknote,
  BookMarked,
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarClock,
  ClipboardCheck,
  FileBadge2,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Lock,
  Mail,
  MessageCircle,
  MessagesSquare,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { Logo, Showcase } from '@/components/auth/auth-card';

type Feature = { icon: LucideIcon; title: string; text: string; soon?: boolean };

/** Modules d'EDUCORE, par besoin. `soon` : module prévu, pas encore livré (PROJECT_STATUS.md). */
const FAMILIES: Array<{ id: string; title: string; lead: string; features: Feature[] }> = [
  {
    id: 'scolarite',
    title: 'Scolarité',
    lead: 'Du premier dossier de candidature à l’inscription, sans papier perdu.',
    features: [
      {
        icon: UserPlus,
        title: 'Admissions en ligne',
        text: 'Campagnes, dossier du candidat sur téléphone, pièces exigées, évaluation et décision, lettres PDF.',
      },
      {
        icon: Users,
        title: 'Étudiants et inscriptions',
        text: 'Matricules, inscriptions et réinscriptions, tuteurs, pièces, import Excel, historique des statuts.',
      },
      {
        icon: FileBadge2,
        title: 'Documents officiels',
        text: 'Attestations, certificats et cartes étudiantes avec QR code, vérifiables en ligne par tous.',
      },
    ],
  },
  {
    id: 'pedagogie',
    title: 'Pédagogie',
    lead: 'Vos règles de calcul, appliquées partout, avec chaque correction tracée.',
    features: [
      {
        icon: Layers,
        title: 'Structure académique',
        text: 'Diplômes, filières, niveaux, classes, UE et matières ; LMD ou système classique.',
      },
      {
        icon: GraduationCap,
        title: 'Enseignants',
        text: 'Dossiers, affectations par classe et matière, charge horaire.',
      },
      {
        icon: CalendarClock,
        title: 'Emplois du temps',
        text: 'Séances, salles et enseignants sans conflit, export PDF et agenda.',
      },
      {
        icon: ClipboardCheck,
        title: 'Présences',
        text: 'Appel en un clic ou par QR code, justificatifs, seuils d’absences et alertes.',
      },
      {
        icon: BookOpenCheck,
        title: 'Notes et évaluations',
        text: 'Saisie par l’enseignant, barèmes, validation, verrouillage, sessions d’examen.',
      },
      {
        icon: Landmark,
        title: 'Délibérations et bulletins',
        text: 'Moyennes, crédits, compensation, rattrapage, relevés et bulletins au modèle de l’école.',
      },
    ],
  },
  {
    id: 'finances',
    title: 'Finances',
    lead: 'Des montants en FCFA justes au franc près, et un reçu pour chaque paiement.',
    features: [
      {
        icon: Wallet,
        title: 'Frais et facturation',
        text: 'Grilles tarifaires, échéanciers, factures automatiques à l’inscription, remises et bourses.',
      },
      {
        icon: Banknote,
        title: 'Paiements et caisse',
        text: 'Guichet, virement, paiement mobile en ligne, reçus avec QR, caisse et clôture, relances des impayés.',
      },
    ],
  },
  {
    id: 'communication',
    title: 'Communication',
    lead: 'Chacun reçoit la bonne information, au bon moment, sur le bon canal.',
    features: [
      {
        icon: MessagesSquare,
        title: 'Notifications et messagerie',
        text: 'E-mail, SMS et WhatsApp, annonces ciblées, messagerie interne, alertes en temps réel.',
      },
      {
        icon: Smartphone,
        title: 'Portails étudiant, parent, enseignant',
        text: 'Notes, absences, emploi du temps, paiements et documents sur téléphone, installables comme une application.',
      },
    ],
  },
  {
    id: 'pilotage',
    title: 'Pilotage',
    lead: 'Des chiffres lus en base, jamais recopiés à la main.',
    features: [
      {
        icon: BarChart3,
        title: 'Tableau de bord et rapports',
        text: 'Effectifs, réussite, présence, recouvrement ; filtres, comparaisons d’une année à l’autre, exports.',
      },
      {
        icon: Building2,
        title: 'Établissement et campus',
        text: 'Plusieurs campus, années académiques, couleurs et documents à votre image.',
      },
      {
        icon: UserCog,
        title: 'Utilisateurs et droits',
        text: 'Rôles prêts à l’emploi, droits ajustables, journal de toutes les opérations sensibles.',
      },
    ],
  },
  {
    id: 'bientot',
    title: 'Bientôt disponible',
    lead: 'Les prochains modules, déjà prévus dans la feuille de route.',
    features: [
      {
        icon: HeartPulse,
        title: 'Stages hospitaliers',
        text: 'Terrains de stage, rotations par service, carnet de compétences validé par l’encadreur.',
        soon: true,
      },
      {
        icon: Briefcase,
        title: 'Stages et entreprises',
        text: 'Partenaires, conventions, suivi du stage, soutenances et note transmise automatiquement.',
        soon: true,
      },
      {
        icon: BookMarked,
        title: 'Bibliothèque',
        text: 'Catalogue, emprunts et retours, bibliothèque numérique par formation.',
        soon: true,
      },
      {
        icon: UserCog,
        title: 'Ressources humaines',
        text: 'Personnel, contrats, congés et absences, export vers la paie.',
        soon: true,
      },
      {
        icon: Wrench,
        title: 'Infrastructures',
        text: 'Bâtiments, équipements, maintenance et signalement d’incidents.',
        soon: true,
      },
      {
        icon: Award,
        title: 'Alumni et insertion',
        text: 'Espace des diplômés, annuaire volontaire, offres d’emploi, insertion professionnelle.',
        soon: true,
      },
    ],
  },
];

const AUDIENCES = [
  {
    title: 'Direction',
    text: 'Suit l’établissement en temps réel et décide sur des chiffres fiables.',
  },
  {
    title: 'Scolarité',
    text: 'Inscrit, édite les documents et répond aux familles sans ressaisie.',
  },
  {
    title: 'Comptabilité',
    text: 'Encaisse, relance et clôture la caisse avec un historique complet.',
  },
  { title: 'Enseignants', text: 'Font l’appel et saisissent les notes depuis leur téléphone.' },
  {
    title: 'Étudiants et parents',
    text: 'Consultent notes, absences et paiements, et paient en ligne.',
  },
];

const STRENGTHS = [
  {
    icon: Wallet,
    title: 'Pensé pour l’Afrique francophone',
    text: 'FCFA sans centimes, heure de Dakar, interface en français, paiement mobile.',
  },
  {
    icon: QrCode,
    title: 'Documents infalsifiables',
    text: 'Chaque document officiel porte un QR code vérifiable sur une page publique.',
  },
  {
    icon: Lock,
    title: 'Données protégées',
    text: 'Les données de chaque établissement sont isolées ; double authentification pour les profils sensibles.',
  },
  {
    icon: ShieldCheck,
    title: 'Rien ne se perd',
    text: 'Aucun paiement ni aucune note n’est effacé : toute correction est motivée et tracée.',
  },
];

function FeatureCard({ f }: { f: Feature }) {
  const Icon = f.icon;
  return (
    <div
      className={`group relative rounded-2xl border p-5 transition-all ${
        f.soon
          ? 'border-dashed border-line bg-white/60'
          : 'border-line bg-white shadow-sm hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/10'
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
          <span className="rounded-full bg-warning/15 px-2.5 py-1 text-[11px] font-semibold text-[#92400E]">
            Bientôt disponible
          </span>
        ) : (
          <span className="rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
            Disponible
          </span>
        )}
      </div>
      <h3 className={`mt-4 font-semibold ${f.soon ? 'text-navy/70' : 'text-navy'}`}>{f.title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
    </div>
  );
}

export type Contact = { email?: string; whatsapp?: string };

function DemoButtons({ contact, inverse = false }: { contact: Contact; inverse?: boolean }) {
  const subject = encodeURIComponent('Démonstration EDUCORE');
  return (
    <>
      {contact.whatsapp && (
        <a
          href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent('Bonjour, je souhaite une démonstration d’EDUCORE.')}`}
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#16A34A] px-5 font-semibold text-white shadow-lg shadow-black/10 hover:brightness-110"
        >
          <MessageCircle className="size-4" aria-hidden />
          Demander une démonstration
        </a>
      )}
      {contact.email && (
        <a
          href={`mailto:${contact.email}?subject=${subject}`}
          className={`inline-flex h-12 items-center gap-2 rounded-xl px-5 font-semibold ${
            inverse
              ? 'bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20'
              : 'bg-white text-navy ring-1 ring-line hover:bg-surface'
          }`}
        >
          <Mail className="size-4" aria-hidden />
          {contact.whatsapp ? 'Nous écrire' : 'Demander une démonstration'}
        </a>
      )}
    </>
  );
}

export function Landing({ contact }: { contact: Contact }) {
  const all = FAMILIES.flatMap((f) => f.features);
  const available = all.filter((f) => !f.soon).length;
  const soon = all.length - available;
  return (
    <div className="min-h-screen bg-white">
      {/* En-tête */}
      <header className="auth-aurora relative overflow-hidden text-white">
        <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />
        <nav className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Logo inverse />
          <div className="flex items-center gap-6">
            <div className="hidden items-center gap-6 text-sm font-medium text-white/75 md:flex">
              <a href="#modules" className="hover:text-white">
                Fonctionnalités
              </a>
              <a href="#pour-qui" className="hover:text-white">
                Pour qui
              </a>
              <a href="#confiance" className="hover:text-white">
                Sécurité
              </a>
            </div>
            <Link
              href="/connexion"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-navy shadow-lg shadow-black/20 hover:bg-white/90"
            >
              Se connecter
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </nav>

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-16">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/85 ring-1 ring-white/15">
              <Sparkles className="size-3.5 text-[#C9A6FF]" aria-hidden />
              ERP de l’enseignement supérieur · Afrique francophone
            </p>
            <h1 className="mt-5 text-[2.5rem] font-bold leading-[1.05] tracking-tight sm:text-[3.4rem]">
              De l’admission au diplôme,{' '}
              <span className="bg-gradient-to-r from-[#D4B8FF] to-[#9F6BFF] bg-clip-text text-transparent">
                tout votre établissement
              </span>{' '}
              au même endroit.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/70">
              EDUCORE réunit la scolarité, la pédagogie, les finances et la communication des
              universités, instituts et écoles professionnelles, avec un espace pour chaque
              étudiant, parent et enseignant.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <DemoButtons contact={contact} inverse />
              <a
                href="#modules"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-white/10 px-5 font-semibold text-white ring-1 ring-white/25 hover:bg-white/20"
              >
                Voir les fonctionnalités
              </a>
            </div>
            <p className="mt-6 text-sm text-white/55">
              {available} fonctionnalités disponibles aujourd’hui, {soon} en préparation.
            </p>
          </div>
          <div className="hidden lg:block">
            <Showcase />
          </div>
        </div>
      </header>

      {/* Modules */}
      <section id="modules" className="scroll-mt-6 bg-surface py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
              Fonctionnalités
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-navy sm:text-4xl">
              Un module pour chaque service, qui travaillent ensemble.
            </h2>
            <p className="mt-4 text-lg text-muted">
              Une inscription crée la facture, un paiement produit le reçu, une note validée nourrit
              le bulletin : rien n’est ressaisi.
            </p>
          </div>
          <div className="mt-14 space-y-16">
            {FAMILIES.map((fam) => (
              <div key={fam.id} id={fam.id} className="scroll-mt-6">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <h3 className="text-xl font-bold text-navy">{fam.title}</h3>
                    <p className="mt-1 text-muted">{fam.lead}</p>
                  </div>
                </div>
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

      {/* Pour qui */}
      <section id="pour-qui" className="scroll-mt-6 py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Pour qui</p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            Chacun son espace, avec seulement ce qui le concerne.
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {AUDIENCES.map((a, i) => (
              <div key={a.title} className="rounded-2xl border border-line p-5">
                <span className="text-sm font-bold text-primary">0{i + 1}</span>
                <h3 className="mt-3 font-semibold text-navy">{a.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{a.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Confiance */}
      <section id="confiance" className="scroll-mt-6 bg-surface py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
            Sécurité et fiabilité
          </p>
          <h2 className="mt-3 max-w-2xl text-3xl font-bold tracking-tight text-navy sm:text-4xl">
            Des données exactes, protégées et traçables.
          </h2>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STRENGTHS.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <span className="flex size-11 items-center justify-center rounded-xl bg-navy text-white">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold text-navy">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Appel final */}
      <section className="px-5 py-20 sm:px-8">
        <div className="auth-aurora relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] px-8 py-14 text-center text-white sm:px-14">
          <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Prêt à simplifier la gestion de votre établissement ?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-white/70">
              Votre établissement utilise déjà EDUCORE ? Connectez-vous avec le compte reçu par
              e-mail.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <DemoButtons contact={contact} inverse />
              <Link
                href="/connexion"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-5 font-semibold text-navy hover:bg-white/90"
              >
                Se connecter
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-muted sm:px-8">
          <Logo />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/verifier" className="inline-flex items-center gap-1.5 hover:text-primary">
              <QrCode className="size-4" aria-hidden />
              Vérifier un document
            </Link>
            <Link href="/connexion" className="hover:text-primary">
              Se connecter
            </Link>
            <span>© {new Date().getFullYear()} EDUCORE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
