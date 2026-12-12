import { BookOpenCheck, CalendarCheck2, ShieldCheck, Users, Wallet } from 'lucide-react';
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

/** Carte translucide du décor. */
function Glass({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div
      className={`absolute rounded-2xl bg-white/10 shadow-2xl shadow-black/20 ring-1 ring-white/20 backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Décor du panneau de marque : cartes flottantes abstraites (aucune donnée, aucun chiffre) qui évoquent
 * le tableau de bord, l'emploi du temps et les résultats.
 */
export function Showcase() {
  const bars = [42, 64, 50, 78, 70, 92, 84];
  return (
    <div className="relative mx-auto h-[23rem] w-full max-w-[30rem]" aria-hidden>
      {/* Tableau de bord */}
      <Glass className="auth-float left-0 top-0 w-[68%] p-5">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-[#C9A6FF]" />
          <div className="h-2 w-24 rounded-full bg-white/70" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-xl bg-white/10 p-2.5">
              <div className="h-1.5 w-8 rounded-full bg-white/40" />
              <div className="mt-2 h-2.5 w-12 rounded-full bg-white/80" />
            </div>
          ))}
        </div>
        <div className="mt-4 flex h-24 items-end gap-1.5">
          {bars.map((h, i) => (
            <div
              key={i}
              className={`flex-1 rounded-t-md ${i === 5 ? 'bg-gradient-to-t from-[#8B3DFF] to-[#D4B8FF]' : 'bg-white/25'}`}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </Glass>

      {/* Résultats */}
      <Glass className="auth-float-slow right-0 top-12 w-[36%] p-4">
        <svg viewBox="0 0 64 64" className="mx-auto size-20">
          <circle
            cx="32"
            cy="32"
            r="24"
            fill="none"
            stroke="rgba(255,255,255,.18)"
            strokeWidth="8"
          />
          <circle
            cx="32"
            cy="32"
            r="24"
            fill="none"
            stroke="#C9A6FF"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray="110 151"
            transform="rotate(-90 32 32)"
          />
        </svg>
        <div className="mx-auto mt-3 h-1.5 w-14 rounded-full bg-white/60" />
        <div className="mx-auto mt-1.5 h-1.5 w-9 rounded-full bg-white/30" />
      </Glass>

      {/* Emploi du temps */}
      <Glass className="auth-float-late bottom-0 right-4 w-[48%] p-4">
        <div className="flex items-center justify-between">
          <div className="h-2 w-16 rounded-full bg-white/70" />
          <CalendarCheck2 className="size-4 text-white/70" />
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 21 }, (_, i) => (
            <span
              key={i}
              className={`aspect-square rounded-md ${
                [3, 9, 10, 16].includes(i) ? 'bg-[#C9A6FF]' : i === 12 ? 'bg-white' : 'bg-white/15'
              }`}
            />
          ))}
        </div>
      </Glass>

      {/* Sécurité */}
      <div className="auth-float-slow absolute bottom-6 left-6 flex items-center gap-2.5 rounded-full bg-white px-3.5 py-2 shadow-xl shadow-black/25">
        <span className="flex size-6 items-center justify-center rounded-full bg-success/15">
          <ShieldCheck className="size-3.5 text-success" />
        </span>
        <div className="space-y-1">
          <div className="h-1.5 w-16 rounded-full bg-navy/70" />
          <div className="h-1.5 w-10 rounded-full bg-navy/25" />
        </div>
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
    <main className="min-h-screen bg-surface lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:bg-white lg:p-3">
      <aside className="auth-aurora relative hidden overflow-hidden rounded-[1.75rem] px-12 py-10 text-white lg:flex lg:flex-col">
        <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />

        <div className="relative">
          <Logo inverse />
        </div>

        <div className="relative my-auto py-10">
          <Showcase />
        </div>

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80 ring-1 ring-white/15">
            <span className="size-1.5 rounded-full bg-[#C9A6FF]" />
            ERP de l’enseignement supérieur
          </p>
          <h2 className="mt-4 text-[2.4rem] font-bold leading-[1.1] tracking-tight">
            De l’admission au diplôme,{' '}
            <span className="bg-gradient-to-r from-[#D4B8FF] to-[#9F6BFF] bg-clip-text text-transparent">
              tout votre établissement
            </span>{' '}
            au même endroit.
          </h2>
          <ul className="mt-6 flex flex-wrap gap-2">
            {MODULES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/10"
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-white/45">
            Universités, instituts et écoles professionnelles d’Afrique francophone · données de
            chaque établissement isolées.
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:min-h-0">
        <div className="auth-aurora relative overflow-hidden px-6 pb-20 pt-8 lg:hidden">
          <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative">
            <Logo inverse />
            <p className="mt-5 max-w-xs text-[1.35rem] font-bold leading-snug text-white">
              De l’admission au diplôme, tout votre établissement au même endroit.
            </p>
          </div>
        </div>
        <div className="-mt-12 flex flex-1 items-start justify-center px-4 pb-8 sm:px-6 lg:mt-0 lg:items-center lg:p-12">
          <div className="relative w-full max-w-[26rem] rounded-3xl bg-white p-6 shadow-xl shadow-navy/10 ring-1 ring-line sm:p-8 lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0">
            <div className="mb-8 hidden lg:block">
              <EducoreMark className="size-11" />
            </div>
            <h1 className="text-[2rem] font-bold leading-tight tracking-tight text-navy">
              {title}
            </h1>
            {description && <div className="mt-2 text-[0.95rem] text-muted">{description}</div>}
            <div className="mt-8">{children}</div>
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-6 pb-6 text-xs text-muted">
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
