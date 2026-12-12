import {
  BookOpenCheck,
  CalendarCheck2,
  GraduationCap,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

const MODULES = [
  { icon: Users, label: 'Admissions et inscriptions' },
  { icon: BookOpenCheck, label: 'Notes et bulletins' },
  { icon: Wallet, label: 'Frais en FCFA' },
  { icon: CalendarCheck2, label: 'Emplois du temps et présences' },
];

function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={
          inverse
            ? 'flex size-10 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-primary/40 ring-1 ring-white/20'
            : 'flex size-10 items-center justify-center rounded-xl bg-primary text-white shadow-md shadow-primary/30'
        }
      >
        <GraduationCap className="size-5" aria-hidden />
      </div>
      <span
        className={
          inverse
            ? 'text-lg font-bold tracking-[0.25em] text-white'
            : 'text-lg font-bold tracking-[0.25em] text-navy'
        }
      >
        EDUCORE
      </span>
    </div>
  );
}

/**
 * Aperçu décoratif du produit (formes abstraites, aucune donnée) : suggère le tableau de bord sans
 * afficher de chiffres inventés.
 */
function ProductGlimpse() {
  const bars = [38, 56, 44, 70, 62, 84, 76];
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <div className="absolute -inset-x-6 -bottom-6 top-10 rounded-3xl bg-white/5 ring-1 ring-white/10" />
      <div className="relative rounded-2xl bg-white/95 p-5 shadow-2xl shadow-black/30 ring-1 ring-white/40">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <div className="h-2 w-24 rounded-full bg-navy/80" />
            <div className="h-1.5 w-16 rounded-full bg-muted/40" />
          </div>
          <div className="flex gap-1.5">
            <span className="size-2 rounded-full bg-primary" />
            <span className="size-2 rounded-full bg-primary/40" />
            <span className="size-2 rounded-full bg-primary/20" />
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-lg bg-surface p-3">
              <div className="h-1.5 w-10 rounded-full bg-muted/40" />
              <div className="mt-2 h-3 w-14 rounded-full bg-navy/70" />
            </div>
          ))}
        </div>
        <div className="mt-5 flex h-24 items-end gap-2 border-b border-line pb-px">
          {bars.map((h, i) => (
            <div
              key={i}
              className={
                i === bars.length - 2
                  ? 'flex-1 rounded-t bg-primary'
                  : 'flex-1 rounded-t bg-primary/25'
              }
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
      <div className="absolute -right-4 -top-5 flex items-center gap-2 rounded-xl bg-navy-light/95 px-3 py-2 shadow-xl ring-1 ring-white/15">
        <ShieldCheck className="size-4 text-success" />
        <div className="space-y-1">
          <div className="h-1.5 w-16 rounded-full bg-white/70" />
          <div className="h-1.5 w-10 rounded-full bg-white/30" />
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
    <main className="min-h-screen bg-surface lg:grid lg:bg-white lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:p-3">
      <aside className="relative hidden overflow-hidden rounded-2xl bg-navy px-12 py-10 text-white lg:flex lg:flex-col">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.15] [background-image:radial-gradient(rgba(255,255,255,0.7)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -right-40 -top-40 size-[28rem] rounded-full bg-primary/35 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-48 -left-32 size-[26rem] rounded-full bg-primary/20 blur-3xl"
          aria-hidden
        />

        <div className="relative">
          <Logo inverse />
        </div>

        <div className="relative my-auto py-12">
          <ProductGlimpse />
        </div>

        <div className="relative max-w-lg">
          <h2 className="text-[2rem] font-semibold leading-tight tracking-tight">
            La gestion de votre établissement, de l’admission au diplôme.
          </h2>
          <p className="mt-3 text-[0.95rem] leading-relaxed text-white/65">
            Scolarité, pédagogie et finances réunies dans un seul espace, pour l’administration, les
            enseignants, les étudiants et leurs familles.
          </p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {MODULES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 ring-1 ring-white/10"
              >
                <Icon className="size-3.5" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-xs text-white/40">
            Universités, instituts et écoles professionnelles d’Afrique francophone · données de
            chaque établissement isolées.
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:min-h-0">
        <div className="bg-navy px-6 pb-16 pt-8 lg:hidden">
          <Logo inverse />
        </div>
        <div className="-mt-10 flex flex-1 items-start justify-center px-4 pb-8 sm:px-6 lg:mt-0 lg:items-center lg:p-12">
          <div className="w-full max-w-[26rem] rounded-2xl bg-white p-6 shadow-card ring-1 ring-line sm:p-8 lg:bg-transparent lg:p-0 lg:shadow-none lg:ring-0">
            <h1 className="text-[1.75rem] font-semibold tracking-tight text-navy">{title}</h1>
            {description && <div className="mt-1.5 text-[0.95rem] text-muted">{description}</div>}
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
