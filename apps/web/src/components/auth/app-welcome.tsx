'use client';
/* eslint-disable @next/next/no-img-element -- photos de l'établissement servies telles quelles */
import {
  ArrowRight,
  BellRing,
  BookOpen,
  CalendarDays,
  FileText,
  GraduationCap,
  Megaphone,
  MessageCircle,
  UserX,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { EducoreMark } from '@/components/ui/educore-mark';

/** Mémorise, sur ce téléphone, que les écrans d'accueil ont été vus (confort d'affichage seulement). */
const SEEN_KEY = 'educore.bienvenue';
const SWIPE = 45;

/**
 * Posé avant les écrans, il s'exécute pendant le chargement de la page : les écrans ne clignotent jamais.
 * `?bienvenue=1` les montre même hors de l'application installée (vérification, démonstration).
 */
const BOOT = `try{var d=document.documentElement;if(/[?&]bienvenue=1/.test(location.search))d.setAttribute('data-welcome','force');else if(localStorage.getItem('${SEEN_KEY}'))d.setAttribute('data-welcome','seen')}catch(e){}`;

interface Slide {
  title: [string, string];
  text: string;
  image: string;
  position: string;
  chips: { icon: LucideIcon; label: string }[];
}

const SLIDES: Slide[] = [
  {
    title: ['Apprendre aujourd’hui', 'pour un meilleur demain'],
    text: 'Votre espace étudiant, parent et enseignant, toujours avec vous.',
    image: '/images/iupsante/slider/etudiantes-en-cours.webp',
    position: '28% 30%',
    chips: [
      { icon: GraduationCap, label: 'Notes et relevés' },
      { icon: CalendarDays, label: 'Emploi du temps' },
      { icon: Wallet, label: 'Paiements' },
      { icon: BookOpen, label: 'Bibliothèque numérique' },
    ],
  },
  {
    title: ['Votre scolarité', 'dans la poche'],
    text: 'Notes, relevés, emploi du temps et absences : tout est à jour dès que l’établissement les publie.',
    image: '/images/iupsante/slider/simulation-et-stethoscope.webp',
    position: '45% 30%',
    chips: [
      { icon: FileText, label: 'Relevés de notes' },
      { icon: CalendarDays, label: 'Cours du jour' },
      { icon: UserX, label: 'Absences' },
    ],
  },
  {
    title: ['Restez informé', 'à chaque instant'],
    text: 'Annonces, messages et rappels de paiement : vous êtes prévenu dès qu’il se passe quelque chose.',
    image: '/images/iupsante/slider/diplomees.webp',
    position: '50% 22%',
    chips: [
      { icon: Megaphone, label: 'Annonces' },
      { icon: MessageCircle, label: 'Messages' },
      { icon: BellRing, label: 'Rappels' },
    ],
  },
];

/**
 * Écrans d'accueil de l'application installée (trois écrans à faire défiler), montrés à la première ouverture,
 * avant la connexion. Un utilisateur déjà connecté ne les voit jamais : la page de connexion l'envoie d'abord vers
 * son espace. Sur le site ouvert dans le navigateur, rien ne change (CSS `display-mode: standalone`).
 */
export function AppWelcome() {
  const [index, setIndex] = useState(0);
  const touch = useRef<number | null>(null);
  const last = index === SLIDES.length - 1;

  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      // Navigation privée : les écrans reviendront à la prochaine ouverture, sans gêne.
    }
    document.documentElement.setAttribute('data-welcome', 'seen');
  };
  const go = (i: number) => setIndex(Math.max(0, Math.min(SLIDES.length - 1, i)));

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      <div
        className="app-welcome fixed inset-0 z-[100] flex-col overflow-hidden bg-[#FBF9FF] text-navy"
        role="dialog"
        aria-modal="true"
        aria-label="Bienvenue dans EDUCORE"
      >
        {/* Décor : halos violets et vague en bas d'écran. */}
        <span
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-32 size-[420px] rounded-full bg-[#C9A6FF]/40 blur-[90px]"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/3 -left-40 size-[360px] rounded-full bg-[#E9DDFA] blur-[90px]"
        />
        <svg
          aria-hidden
          viewBox="0 0 390 90"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full"
        >
          <path d="M0 50 C90 10 180 80 270 45 S390 20 390 20 V90 H0Z" fill="#E9DDFA" />
          <path
            d="M0 70 C110 40 210 95 300 62 S390 50 390 50 V90 H0Z"
            fill="#C9A6FF"
            opacity=".55"
          />
        </svg>

        <div className="relative flex h-14 shrink-0 items-center justify-end px-5 pt-[env(safe-area-inset-top)]">
          <button
            type="button"
            onClick={close}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[16px] font-bold text-primary active:bg-primary-light"
          >
            Passer <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>

        <div
          className="relative min-h-0 flex-1 overflow-hidden"
          onTouchStart={(e) => {
            touch.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            const end = e.changedTouches[0]?.clientX;
            touch.current = null;
            if (start == null || end == null || Math.abs(end - start) < SWIPE) return;
            go(index + (end < start ? 1 : -1));
          }}
        >
          <div
            className="flex h-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {SLIDES.map((s, i) => (
              <section
                key={s.image}
                aria-hidden={i !== index}
                className="flex h-full w-full shrink-0 flex-col px-6"
              >
                {i === 0 ? (
                  <div className="flex flex-col items-center">
                    <EducoreMark className="size-[68px] rounded-[20px] shadow-[0_16px_34px_rgba(103,12,215,0.35)]" />
                    <p className="mt-3 text-[30px] leading-none font-black tracking-[0.04em] text-navy">
                      EDUCORE
                    </p>
                    <span
                      aria-hidden
                      className="mt-2 h-1 w-24 rounded-full bg-gradient-to-r from-transparent via-primary to-transparent"
                    />
                  </div>
                ) : (
                  <div className="flex justify-center">
                    <EducoreMark className="size-11 rounded-[14px] shadow-[0_10px_24px_rgba(103,12,215,0.3)]" />
                  </div>
                )}
                <h2 className="mt-4 text-center text-[27px] leading-[1.12] font-black tracking-tight">
                  {s.title[0]}
                  <br />
                  <span className="text-primary">{s.title[1]}</span>
                </h2>
                <p className="mx-auto mt-2.5 max-w-[320px] text-center text-[16px] leading-[1.4] text-muted">
                  {s.text}
                </p>

                {/* Photo dans une arche, sur une vague violette ; les rubriques flottent en bas. */}
                <div className="relative mt-5 mb-3 min-h-[180px] flex-1">
                  <span
                    aria-hidden
                    className="absolute inset-x-[-24px] bottom-8 h-[62%] rounded-t-[50%] bg-gradient-to-br from-[#C9A6FF] via-[#9B5CF0] to-primary opacity-90"
                  />
                  <div className="absolute inset-x-5 top-0 bottom-12 overflow-hidden rounded-t-[999px] rounded-b-[28px] shadow-[0_24px_48px_rgba(30,11,61,0.28)] ring-4 ring-white">
                    <img
                      src={s.image}
                      alt=""
                      className="size-full object-cover"
                      style={{ objectPosition: s.position }}
                      loading={i === 0 ? 'eager' : 'lazy'}
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-[#1E0B3D]/35 via-transparent to-transparent" />
                  </div>
                  <ul
                    className={`absolute inset-x-0 bottom-0 grid rounded-[22px] bg-white/95 px-1 py-3 shadow-[0_18px_40px_rgba(30,11,61,0.16)] ring-1 ring-[#EDE4FB] backdrop-blur ${
                      s.chips.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    {s.chips.map(({ icon: Icon, label }, k) => (
                      <li
                        key={label}
                        className={`flex flex-col items-center gap-1.5 px-1 text-center ${k ? 'border-l border-[#EDE4FB]' : ''}`}
                      >
                        <Icon className="size-6 text-primary" aria-hidden />
                        <span className="text-[12.5px] leading-[1.15] font-bold text-navy">
                          {label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            ))}
          </div>
        </div>

        <div className="relative shrink-0 px-6 pt-2 pb-[max(env(safe-area-inset-bottom),20px)]">
          <div className="flex justify-center gap-2" role="tablist" aria-label="Écrans">
            {SLIDES.map((s, i) => (
              <button
                key={s.image}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Écran ${i + 1} sur ${SLIDES.length}`}
                onClick={() => go(i)}
                className={`h-2.5 rounded-full transition-all duration-300 ${i === index ? 'w-7 bg-primary' : 'w-2.5 bg-[#D9C8F5]'}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={last ? close : () => go(index + 1)}
            className="mt-4 flex h-14 w-full items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#7B2FE0] via-primary to-[#3B0F73] text-[18px] font-bold text-white shadow-[0_14px_30px_rgba(103,12,215,0.35)] active:scale-[0.98]"
          >
            {last ? 'Se connecter' : 'Découvrir'}
            <ArrowRight className="size-5" aria-hidden />
          </button>
          {last ? (
            <Link
              href="/admission"
              onClick={close}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-full border-2 border-[#C9A6FF] bg-white/80 text-[17px] font-bold text-primary"
            >
              Demande d’admission
            </Link>
          ) : (
            <button
              type="button"
              onClick={close}
              className="mt-3 flex h-12 w-full items-center justify-center rounded-full border-2 border-[#C9A6FF] bg-white/80 text-[17px] font-bold text-primary"
            >
              Se connecter
            </button>
          )}
        </div>
      </div>
    </>
  );
}
