'use client';
/* eslint-disable @next/next/no-img-element -- images du site servies telles quelles depuis public/site */
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type CSSProperties } from 'react';
import { SLIDES } from '../content/site';
import { useTr } from '../i18n/client';

/** Déplacement du doigt (px) à partir duquel on change de diapositive. */
const SWIPE = 45;

const delay = (ms: number) => ({ '--rise-delay': `${ms}ms` }) as CSSProperties;

/**
 * Diaporama de l'accueil, transition « Curtain Reveal » : deux pans de rideau aux couleurs du logo se ferment sur la
 * diapositive affichée, puis s'ouvrent depuis le centre sur la suivante, dont le texte arrive une fois le rideau
 * ouvert. Zoom lent, double voile (violet nuit qui monte du bas, puis violet et vert du logo), textes
 * en cascade, flèches, glissement au doigt. La barre de progression commande le défilement : il s'arrête avec elle
 * (pause, survol, clavier) et reste manuel si le visiteur a réduit les animations.
 */
export function HomeSlider() {
  const [{ index, prev }, setShow] = useState<{ index: number; prev: number | null }>({
    index: 0,
    prev: null,
  });
  const [paused, setPaused] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const T = useTr();
  const go = (step: number) =>
    setShow((s) => ({ index: (s.index + step + SLIDES.length) % SLIDES.length, prev: s.index }));
  const goTo = (i: number) => setShow((s) => (i === s.index ? s : { index: i, prev: s.index }));

  return (
    <section
      className="group/slider relative h-[480px] touch-pan-y overflow-hidden bg-[#23014E] md:h-[640px]"
      aria-roledescription="carrousel"
      aria-label={T('À la une')}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const end = e.changedTouches[0];
        touch.current = null;
        if (!start || !end) return;
        const dx = end.clientX - start.x;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(end.clientY - start.y)) {
          go(dx < 0 ? 1 : -1);
        }
      }}
    >
      {SLIDES.map((s, i) => {
        const active = i === index;
        const leaving = i === prev && !active;
        const rise = active ? 'site-rise' : '';
        const curtain = active && prev !== null;
        // Diapositive qui entre (au-dessus), qui sort (dessous, le temps que le rideau se ferme), ou cachée.
        const motion = active
          ? `z-[2] ${curtain ? 'site-curtain-in' : ''}`
          : leaving
            ? 'z-[1] pointer-events-none'
            : 'pointer-events-none opacity-0';
        return (
          <div key={s.title} className={`absolute inset-0 ${motion}`} aria-hidden={!active}>
            {/* Scène : photo et voiles, dévoilés depuis le centre quand le rideau s'ouvre. */}
            <div className="site-curtain-scene absolute inset-0">
              <img
                src={s.image}
                alt=""
                fetchPriority={i === 0 ? 'high' : 'auto'}
                className="site-kenburns size-full object-cover"
                style={{ objectPosition: s.position }}
              />
              {/* Voile 1 : violet nuit, dense en bas pour le texte. Voile 2 : couleurs du logo, en biais. */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#23014E]/90 via-[#23014E]/40 to-[#23014E]/10" />
              <div className="absolute inset-0 bg-[linear-gradient(115deg,rgb(103_12_215/0.45)_0%,rgb(103_12_215/0.12)_45%,rgb(10_186_0/0.28)_100%)]" />
            </div>
            {/* Les deux pans du rideau. */}
            {curtain && (
              <div key={`${index}-${prev}`} aria-hidden>
                <div className="site-curtain site-curtain-left" />
                <div className="site-curtain site-curtain-right" />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-[92px] flex flex-col items-center px-5 text-center text-white md:bottom-[112px]">
              <h2
                className={`${rise} max-w-4xl font-[family-name:var(--font-roboto)] text-[32px] leading-[1.15] font-black tracking-wide text-balance [text-shadow:0_2px_14px_rgba(35,1,78,0.6)] md:text-[54px]`}
                style={delay(250)}
              >
                {T(s.title)}
              </h2>
              <span
                className={`${rise} mt-4 block h-1 w-20 rounded-full bg-[#0ABA00]`}
                style={delay(400)}
                aria-hidden
              />
              <p
                className={`${rise} mt-4 font-[family-name:var(--font-roboto)] text-[19px] font-bold [text-shadow:0_2px_10px_rgba(35,1,78,0.6)] md:text-[26px]`}
                style={delay(520)}
              >
                {T(s.subtitle)}
              </p>
              <div className={rise} style={delay(680)}>
                <Link
                  href={s.href}
                  tabIndex={active ? 0 : -1}
                  className="group/cta mt-6 inline-flex items-center gap-2 rounded-full bg-[#0ABA00] px-6 py-3 font-[family-name:var(--font-poppins)] text-[15px] font-semibold text-white shadow-[0_12px_30px_rgba(10,186,0,0.35)] transition hover:bg-[#670CD7] hover:shadow-[0_12px_30px_rgba(103,12,215,0.45)]"
                >
                  {T('En savoir plus')}
                  <ArrowRight
                    className="size-4 transition group-hover/cta:translate-x-1"
                    aria-hidden
                  />
                </Link>
              </div>
            </div>
          </div>
        );
      })}

      {[
        { step: -1, label: 'Diapositive précédente', Icon: ChevronLeft, side: 'left-5' },
        { step: 1, label: 'Diapositive suivante', Icon: ChevronRight, side: 'right-5' },
      ].map(({ step, label, Icon, side }) => (
        <button
          key={label}
          type="button"
          aria-label={T(label)}
          onClick={() => go(step)}
          className={`absolute top-1/2 ${side} z-[3] hidden size-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/35 backdrop-blur-sm transition hover:bg-[#0ABA00] hover:ring-[#0ABA00] md:grid`}
        >
          <Icon className="size-6" aria-hidden />
        </button>
      ))}

      <div className="absolute inset-x-0 bottom-6 z-[3] flex items-center justify-center gap-2 md:bottom-9">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`${T('Diapositive')} ${i + 1} : ${T(s.title)}`}
            aria-current={i === index}
            onClick={() => goTo(i)}
            className="w-12 py-3 md:w-16"
          >
            <span className="block h-1 overflow-hidden rounded-full bg-white/35">
              {i === index && (
                <span
                  key={index}
                  className={`site-slide-progress block h-full rounded-full bg-[#0ABA00] group-hover/slider:[animation-play-state:paused] group-has-[:focus-visible]/slider:[animation-play-state:paused] ${paused ? '[animation-play-state:paused]' : ''}`}
                  onAnimationEnd={() => go(1)}
                />
              )}
            </span>
          </button>
        ))}
        <button
          type="button"
          aria-label={T(paused ? 'Reprendre le défilement' : 'Mettre le défilement en pause')}
          onClick={() => setPaused((v) => !v)}
          className="ml-1 grid size-8 place-items-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white motion-reduce:hidden"
        >
          {paused ? (
            <Play className="size-4 fill-current" aria-hidden />
          ) : (
            <Pause className="size-4 fill-current" aria-hidden />
          )}
        </button>
      </div>
    </section>
  );
}
