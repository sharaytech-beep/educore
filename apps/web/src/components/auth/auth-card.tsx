import {
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarCheck2,
  ClipboardCheck,
  FileCheck2,
  Library,
  LockKeyhole,
  Megaphone,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EducoreMark } from '@/components/ui/educore-mark';

const MODULES = [
  { icon: Users, label: 'Admissions et inscriptions' },
  { icon: BookOpenCheck, label: 'Notes et bulletins' },
  { icon: Wallet, label: 'Frais en FCFA' },
  { icon: CalendarCheck2, label: 'Emplois du temps et présences' },
];

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <EducoreMark />
      <span
        className={`text-lg font-bold tracking-[0.22em] ${inverse ? 'text-white' : 'text-navy'}`}
      >
        EDUCORE
      </span>
    </div>
  );
}

type Chip = { icon: LucideIcon; label: string };

/** Modules d'EDUCORE placés sur les deux anneaux (icônes seules, libellés pour les lecteurs d'écran). */
const INNER: Chip[] = [
  { icon: Users, label: 'Admissions' },
  { icon: BookOpenCheck, label: 'Notes' },
  { icon: Wallet, label: 'Finances' },
  { icon: CalendarCheck2, label: 'Emplois du temps' },
];
const OUTER: Chip[] = [
  { icon: ClipboardCheck, label: 'Présences' },
  { icon: Library, label: 'Bibliothèque' },
  { icon: Stethoscope, label: 'Stages' },
  { icon: BriefcaseBusiness, label: 'Ressources humaines' },
  { icon: FileCheck2, label: 'Documents officiels' },
  { icon: Megaphone, label: 'Communication' },
];

/** Un anneau qui tourne lentement ; chaque icône tourne en sens inverse pour rester droite. */
function Ring({
  chips,
  radius,
  spin,
  offset = 0,
  tone,
  size,
}: {
  chips: Chip[];
  radius: number;
  spin: string;
  offset?: number;
  tone: 'light' | 'glass';
  /** Taille d'une icône en % du décor : elle suit la taille des anneaux. */
  size: number;
}) {
  return (
    <div className={`absolute inset-0 ${spin}`}>
      {chips.map(({ icon: Icon, label }, i) => {
        const green = i % 2 === 1;
        const angle = ((360 / chips.length) * i + offset) * (Math.PI / 180);
        return (
          <div
            key={label}
            className="absolute aspect-square -translate-x-1/2 -translate-y-1/2"
            style={{
              width: `${size}%`,
              left: `calc(50% + ${Math.cos(angle) * radius}%)`,
              top: `calc(50% + ${Math.sin(angle) * radius}%)`,
            }}
          >
            <span
              className={`${spin}-counter grid size-full place-items-center rounded-[28%] shadow-xl shadow-black/25 ${
                tone === 'light'
                  ? `bg-white ${green ? 'text-success' : 'text-primary'}`
                  : `bg-white/10 ring-1 ring-white/20 backdrop-blur-md ${green ? 'text-[#86EFAC]' : 'text-[#D4B8FF]'}`
              }`}
              title={label}
            >
              <Icon className="size-[44%]" />
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Décor du panneau de marque : la marque EDUCORE au centre, ses modules en orbite sur deux anneaux. Aucune donnée,
 * aucun chiffre : l'image dit « tout l'établissement au même endroit ».
 */
export function Showcase({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`relative mx-auto aspect-square ${compact ? 'w-full' : ''} ${compact ? 'max-w-[15rem]' : 'h-full max-h-[26rem] max-w-full'}`}
      aria-hidden
    >
      {/* Anneaux */}
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="rgba(255,255,255,.14)"
          strokeWidth=".3"
          strokeDasharray="1 1.6"
        />
        <circle cx="50" cy="50" r="29" fill="none" stroke="rgba(74,222,128,.35)" strokeWidth=".3" />
        <circle cx="50" cy="50" r="15" fill="rgba(139,61,255,.18)" />
      </svg>
      {!compact && (
        <Ring
          chips={OUTER}
          radius={46}
          spin="auth-orbit-slow"
          offset={-90}
          tone="glass"
          size={11.5}
        />
      )}
      <Ring
        chips={INNER}
        radius={compact ? 40 : 29}
        spin="auth-orbit"
        offset={-45}
        tone="light"
        size={compact ? 20 : 13.5}
      />
      {/* Marque au centre */}
      <div
        className={`absolute top-1/2 left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 ${compact ? 'w-[34%]' : 'w-[20%]'}`}
      >
        <span className="auth-halo absolute inset-0 rounded-[28%] bg-gradient-to-br from-[#8B3DFF] to-[#16A34A]" />
        <EducoreMark className="relative size-full drop-shadow-2xl" />
      </div>
    </div>
  );
}

/** Cadre des pages d'authentification : panneau de marque à gauche (grand écran), formulaire à droite. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-white lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:overflow-hidden lg:p-3">
      <aside className="auth-aurora relative hidden overflow-hidden rounded-[1.75rem] px-12 py-8 text-white lg:flex lg:min-h-0 lg:flex-col">
        <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />

        <div className="relative">
          <Logo inverse />
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center py-5">
          <Showcase />
        </div>

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80 ring-1 ring-white/15">
            <span className="size-1.5 rounded-full bg-[#4ADE80]" />
            ERP de l’enseignement supérieur
          </p>
          <h2 className="mt-4 text-[2.25rem] font-bold leading-[1.1] tracking-tight">
            De l’admission au diplôme,{' '}
            <span className="bg-gradient-to-r from-[#D4B8FF] via-[#A97BFF] to-[#4ADE80] bg-clip-text text-transparent">
              tout votre établissement
            </span>{' '}
            au même endroit.
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {MODULES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/10"
              >
                <Icon className="size-3.5 text-[#86EFAC]" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-white/45">
            Universités, instituts et écoles professionnelles d’Afrique francophone.
          </p>
        </div>
      </aside>

      <div className="auth-dots relative flex min-h-dvh flex-col lg:min-h-0">
        <div className="auth-aurora relative overflow-hidden px-6 pt-6 pb-16 lg:hidden [@media(max-height:720px)]:pt-4 [@media(max-height:720px)]:pb-14">
          <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative flex items-center justify-between gap-4">
            <div>
              <Logo inverse />
              <p className="mt-5 max-w-[14rem] text-[1.3rem] leading-snug font-bold text-white [@media(max-height:720px)]:hidden">
                De l’admission au diplôme, tout votre établissement au même endroit.
              </p>
            </div>
            <div className="w-28 shrink-0 sm:w-36 [@media(max-height:720px)]:hidden">
              <Showcase compact />
            </div>
          </div>
        </div>
        <div className="-mt-10 flex flex-1 items-start justify-center px-4 pb-4 sm:px-6 lg:mt-0 lg:items-center lg:px-12 lg:py-6">
          <div className="relative w-full max-w-[27rem] rounded-[1.75rem] bg-white p-6 shadow-[0_24px_60px_rgba(30,11,61,0.12)] ring-1 ring-line sm:p-8 [@media(max-height:720px)]:p-5">
            <span
              className="absolute inset-x-9 -top-px h-[3px] rounded-full bg-gradient-to-r from-primary via-[#8B3DFF] to-success"
              aria-hidden
            />
            <div className="mb-5 hidden lg:block">
              <EducoreMark className="size-11" />
            </div>
            <h1 className="text-[2rem] leading-tight font-bold tracking-tight text-navy">
              {title}
            </h1>
            {description && <div className="mt-2 text-[0.95rem] text-muted">{description}</div>}
            <div className="mt-6 [@media(max-height:720px)]:mt-4">{children}</div>
            <p className="mt-6 flex items-center justify-center gap-2 border-t border-line pt-4 text-xs text-muted">
              <LockKeyhole className="size-3.5 text-success" aria-hidden />
              Connexion chiffrée · données de chaque établissement isolées
            </p>
          </div>
        </div>
        <footer className="relative flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 pb-4 text-xs text-muted [@media(max-height:720px)]:pb-1">
          <Link href="/verifier" className="inline-flex items-center gap-1.5 hover:text-primary">
            <ShieldCheck className="size-3.5" aria-hidden />
            Vérifier l’authenticité d’un document
          </Link>
          <span>© {new Date().getFullYear()} EDUCORE</span>
        </footer>
      </div>
    </main>
  );
}
