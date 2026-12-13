import {
  BookOpenCheck,
  CalendarCheck2,
  LockKeyhole,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EducoreMark } from '@/components/ui/educore-mark';

const MODULES = [
  { icon: Users, label: 'Admissions et inscriptions' },
  { icon: BookOpenCheck, label: 'Notes et bulletins' },
  { icon: Wallet, label: 'Frais en FCFA' },
  { icon: CalendarCheck2, label: 'Emplois du temps' },
];

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <EducoreMark
        className={inverse ? 'size-10 rounded-xl shadow-lg ring-2 ring-white/35' : undefined}
      />
      <span
        className={`text-lg font-bold tracking-[0.22em] ${inverse ? 'text-white' : 'text-navy'}`}
      >
        EDUCORE
      </span>
    </div>
  );
}

/** Ombre douce des cartes de la maquette. */
const SHADOW = 'url(#auth-shadow)';

/**
 * Maquette illustrative du tableau de bord EDUCORE (décor, sans données) : barre latérale, indicateurs, courbe,
 * liste, et deux notifications qui flottent. En SVG pour suivre exactement la hauteur disponible.
 */
export function Showcase() {
  return (
    <svg
      viewBox="0 0 580 450"
      className="size-full max-h-[30rem] overflow-visible"
      aria-hidden
      fontFamily="inherit"
    >
      <defs>
        <filter id="auth-shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#12062b" floodOpacity=".35" />
        </filter>
        <linearGradient id="auth-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#670CD7" stopOpacity=".28" />
          <stop offset="1" stopColor="#670CD7" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="auth-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22C55E" />
          <stop offset="1" stopColor="#16A34A" />
        </linearGradient>
      </defs>

      {/* Fenêtre de l'application */}
      <g filter={SHADOW}>
        <rect x="30" y="44" width="500" height="352" rx="20" fill="#fff" />
      </g>
      <path d="M30 64a20 20 0 0 1 20-20h460a20 20 0 0 1 20 20v18H30z" fill="#F7F5FC" />
      <circle cx="52" cy="63" r="4.5" fill="#F87171" />
      <circle cx="67" cy="63" r="4.5" fill="#FBBF24" />
      <circle cx="82" cy="63" r="4.5" fill="#4ADE80" />
      <rect x="200" y="55" width="180" height="16" rx="8" fill="#fff" stroke="#E9E4F5" />
      <rect x="212" y="61" width="70" height="4" rx="2" fill="#D9D2E8" />

      {/* Barre latérale */}
      <path d="M30 82h62v294a20 20 0 0 1-20 20H50a20 20 0 0 1-20-20z" fill="#F4EEFD" />
      <rect x="47" y="98" width="28" height="28" rx="9" fill="#670CD7" />
      <rect x="54" y="106" width="14" height="3" rx="1.5" fill="#fff" />
      <rect x="54" y="111" width="9" height="3" rx="1.5" fill="#fff" />
      <rect x="54" y="116" width="6" height="3" rx="1.5" fill="#fff" opacity=".7" />
      {[146, 176, 206, 236, 266].map((y, i) => (
        <rect
          key={y}
          x="51"
          y={y}
          width="20"
          height="20"
          rx="6"
          fill={i === 0 ? '#670CD7' : '#DCCDF7'}
          opacity={i === 0 ? 0.9 : 1}
        />
      ))}

      {/* En-tête du contenu */}
      <text x="110" y="112" fontSize="15" fontWeight="700" fill="#1E0B3D">
        Tableau de bord
      </text>
      <rect x="110" y="121" width="120" height="5" rx="2.5" fill="#E6E1F0" />
      <rect x="440" y="100" width="70" height="24" rx="12" fill="#16A34A" />
      <rect x="455" y="110" width="40" height="4" rx="2" fill="#fff" />

      {/* Indicateurs */}
      <g>
        <rect x="110" y="140" width="128" height="70" rx="14" fill="#fff" stroke="#EEEAF6" />
        <text x="124" y="160" fontSize="10.5" fontWeight="600" fill="#64748B">
          Inscriptions
        </text>
        {[18, 26, 22, 34, 30, 42].map((h, i) => (
          <rect
            key={i}
            x={124 + i * 17}
            y={198 - h}
            width="10"
            height={h}
            rx="3"
            fill={i === 5 ? '#670CD7' : '#D9C7F7'}
          />
        ))}
      </g>
      <g>
        <rect x="246" y="140" width="128" height="70" rx="14" fill="#fff" stroke="#EEEAF6" />
        <text x="260" y="160" fontSize="10.5" fontWeight="600" fill="#64748B">
          Présence
        </text>
        <circle cx="342" cy="182" r="17" fill="none" stroke="#DCFCE7" strokeWidth="6" />
        <circle
          cx="342"
          cy="182"
          r="17"
          fill="none"
          stroke="url(#auth-ring)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray="91 107"
          transform="rotate(-90 342 182)"
        />
        <rect x="260" y="176" width="44" height="6" rx="3" fill="#E6E1F0" />
        <rect x="260" y="188" width="30" height="5" rx="2.5" fill="#EFEBF6" />
      </g>
      <g>
        <rect x="382" y="140" width="128" height="70" rx="14" fill="#fff" stroke="#EEEAF6" />
        <text x="396" y="160" fontSize="10.5" fontWeight="600" fill="#64748B">
          Encaissements
        </text>
        <path
          d="M396 196l14-8 13 4 14-12 14 3 14-11 11-6"
          fill="none"
          stroke="#16A34A"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="490" cy="166" r="3.5" fill="#16A34A" />
      </g>

      {/* Courbe */}
      <rect x="110" y="222" width="400" height="92" rx="14" fill="#fff" stroke="#EEEAF6" />
      <text x="124" y="242" fontSize="10.5" fontWeight="600" fill="#64748B">
        Paiements de l’année
      </text>
      {[262, 282, 302].map((y) => (
        <line key={y} x1="124" x2="496" y1={y} y2={y} stroke="#F1EEF7" />
      ))}
      <path
        d="M124 296C160 290 176 270 212 274S262 292 296 278 346 250 380 256 440 238 496 246V306H124z"
        fill="url(#auth-area)"
      />
      <path
        d="M124 296C160 290 176 270 212 274S262 292 296 278 346 250 380 256 440 238 496 246"
        fill="none"
        stroke="#670CD7"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M124 302C170 298 200 292 240 294S320 284 360 284 440 270 496 272"
        fill="none"
        stroke="#16A34A"
        strokeWidth="2"
        strokeDasharray="4 5"
        strokeLinecap="round"
      />
      <circle cx="380" cy="256" r="5" fill="#fff" stroke="#670CD7" strokeWidth="2.5" />

      {/* Liste */}
      {[
        { y: 328, pill: '#DCFCE7', ink: '#15803D', label: 'Payé', w: 92 },
        { y: 352, pill: '#F4EEFD', ink: '#670CD7', label: 'Inscrit', w: 120 },
      ].map((r, i) => (
        <g key={r.y}>
          <circle cx="124" cy={r.y + 8} r="8" fill={i ? '#E9DDFB' : '#D1FAE5'} />
          <rect x="140" y={r.y + 3} width={r.w} height="6" rx="3" fill="#E6E1F0" />
          <rect x="140" y={r.y + 12} width={r.w * 0.55} height="4" rx="2" fill="#F1EEF7" />
          <rect x="300" y={r.y + 5} width="80" height="5" rx="2.5" fill="#F1EEF7" />
          <rect x="448" y={r.y} width="58" height="18" rx="9" fill={r.pill} />
          <text
            x="477"
            y={r.y + 12.5}
            fontSize="9.5"
            fontWeight="700"
            fill={r.ink}
            textAnchor="middle"
          >
            {r.label}
          </text>
        </g>
      ))}

      {/* Notification : paiement */}
      <g className="auth-mock-float">
        <g filter={SHADOW}>
          <rect x="398" y="8" width="176" height="56" rx="16" fill="#fff" />
        </g>
        <circle cx="426" cy="36" r="15" fill="#16A34A" />
        <path
          d="M419 36.5l5 5 9-10"
          fill="none"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="450" y="32" fontSize="12" fontWeight="700" fill="#1E0B3D">
          Paiement reçu
        </text>
        <text x="450" y="47" fontSize="10" fill="#64748B">
          Reçu envoyé par e-mail
        </text>
      </g>

      {/* Notification : bulletin */}
      <g className="auth-mock-float-late">
        <g filter={SHADOW}>
          <rect x="0" y="360" width="184" height="58" rx="16" fill="#fff" />
        </g>
        <circle cx="29" cy="389" r="15" fill="#670CD7" />
        <path
          d="M23 381h8l4 4v12h-12z"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M26 389h6M26 393h4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        <text x="53" y="385" fontSize="12" fontWeight="700" fill="#1E0B3D">
          Bulletin validé
        </text>
        <text x="53" y="400" fontSize="10" fill="#64748B">
          Notes verrouillées · S1
        </text>
      </g>
    </svg>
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

        <div className="relative flex min-h-0 flex-1 items-center justify-center py-6">
          <Showcase />
        </div>

        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1 text-xs font-medium text-white/85 ring-1 ring-white/20">
            <span className="size-1.5 rounded-full bg-[#4ADE80]" />
            ERP de l’enseignement supérieur
          </p>
          <h2 className="mt-4 text-[2.1rem] leading-[1.12] font-bold tracking-tight">
            De l’admission au diplôme,{' '}
            <span className="text-[#86EFAC]">tout votre établissement</span> au même endroit.
          </h2>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80">
            {MODULES.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-1.5">
                <Icon className="size-4 text-[#86EFAC]" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="auth-dots relative flex min-h-dvh flex-col lg:min-h-0">
        <div className="auth-aurora relative overflow-hidden px-6 pt-6 pb-16 lg:hidden [@media(max-height:720px)]:pt-4 [@media(max-height:720px)]:pb-14">
          <div className="auth-grain pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative">
            <Logo inverse />
            <p className="mt-5 max-w-[19rem] text-[1.35rem] leading-snug font-bold text-white [@media(max-height:720px)]:hidden">
              De l’admission au diplôme,{' '}
              <span className="text-[#86EFAC]">tout votre établissement</span> au même endroit.
            </p>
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
