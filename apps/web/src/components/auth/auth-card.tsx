import { CalendarCheck2, GraduationCap, ShieldCheck, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';

const POINTS = [
  { icon: GraduationCap, text: 'Admissions, inscriptions, notes et bulletins au même endroit.' },
  { icon: Wallet, text: 'Frais de scolarité en FCFA, paiements et reçus suivis au franc près.' },
  { icon: CalendarCheck2, text: 'Emplois du temps, présences et calendrier académique partagés.' },
  { icon: ShieldCheck, text: 'Données de chaque établissement isolées et accès contrôlés.' },
];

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
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <div
          className="pointer-events-none absolute -right-32 -top-32 size-96 rounded-full bg-primary/30 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 size-96 rounded-full bg-primary/20 blur-3xl"
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/40">
            <GraduationCap className="size-5" aria-hidden />
          </div>
          <span className="text-lg font-bold tracking-[0.25em]">EDUCORE</span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">
            La gestion de votre établissement, de l’admission au diplôme.
          </h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-white/75">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-4 text-white" aria-hidden />
                </span>
                <span className="pt-1.5">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-white/40">
          Universités, instituts et écoles professionnelles d’Afrique francophone.
        </p>
      </aside>

      <div className="flex items-center justify-center bg-white p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-white">
              <GraduationCap className="size-5" aria-hidden />
            </div>
            <span className="font-bold tracking-[0.25em] text-navy">EDUCORE</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-navy">{title}</h1>
          {description && <div className="mt-2 text-sm text-muted">{description}</div>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </main>
  );
}
