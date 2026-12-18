'use client';

import { ArrowRight, Bot, Clock, Mail, MapPin, Phone, RotateCcw, Send, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from '../i18n/client';
import { BackToTop } from './back-to-top';
import type { Dict } from '../i18n/dict';

/** Ce que l'assistant sait : repris du contenu du site par le serveur (rien d'inventé). */
export interface BotFormation {
  slug: string;
  code: string;
  name: string;
  kind: 'universitaire' | 'professionnel';
  years: string;
  required: string | null;
  fees: Array<{ label: string; value: string }>;
}
export interface BotData {
  formations: BotFormation[];
  campuses: Array<{ name: string; address: string; phones: string[]; whatsapp: string }>;
  hours: ReadonlyArray<readonly [string, string]>;
  email: string;
}

const waLink = (number: string, text: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.04 21.5h-.01a9.43 9.43 0 0 1-4.8-1.32l-.35-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.45-9.44a9.38 9.38 0 0 1 9.43 9.45c0 5.2-4.24 9.44-9.44 9.44m8.03-17.47A11.27 11.27 0 0 0 12.04.7C5.78.7.69 5.79.69 12.05c0 2 .52 3.95 1.52 5.67L.6 23.6l6.02-1.58a11.33 11.33 0 0 0 5.42 1.38h.01c6.25 0 11.35-5.09 11.35-11.35 0-3.03-1.18-5.88-3.33-8.02" />
    </svg>
  );
}

/** Numéro WhatsApp lisible : 221784746060 → +221 78 474 60 60. */
function waDisplay(n: string) {
  const d = n.replace(/\D/g, '');
  const m = /^221(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(d);
  return m ? `+221 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : `+${d}`;
}

/** Choix du campus avant d'ouvrir WhatsApp avec un message déjà écrit. */
function CampusChoice({ data, t }: { data: BotData; t: Dict }) {
  return (
    <div className="grid gap-2">
      {data.campuses.map((c) => (
        <a
          key={c.name}
          href={waLink(c.whatsapp, t.whatsapp.message)}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left ring-1 ring-[#E4F6E1] transition hover:bg-[#E9F8E7] hover:ring-[#22A33A]"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#25D366] text-white">
            <WhatsAppIcon className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-[#2A0B52]">{c.name}</span>
            <span className="block text-[12.5px] text-[#54595F]">{waDisplay(c.whatsapp)}</span>
          </span>
          <ArrowRight className="size-4 text-[#18862F] transition group-hover:translate-x-0.5" />
        </a>
      ))}
    </div>
  );
}

type Msg = { id: number; from: 'bot' | 'user'; body: ReactNode };
type Choice = { label: string; run: () => void };

/** Assistant guidé : questions à boutons, réponses tirées du contenu du site, relais vers WhatsApp. */
function Assistant({ data, onClose }: { data: BotData; onClose: () => void }) {
  const { t } = useT();
  const b = t.bot;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [typing, setTyping] = useState(false);
  const idRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = (body: ReactNode, next: Choice[]) => {
    setTyping(true);
    setChoices([]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, { id: ++idRef.current, from: 'bot', body }]);
      setChoices(next);
    }, 550);
  };
  const ask = (label: string, then: () => void) => {
    setMsgs((m) => [...m, { id: ++idRef.current, from: 'user', body: label }]);
    then();
  };
  const choice = (label: string, then: () => void): Choice => ({
    label,
    run: () => ask(label, then),
  });

  const menu = (): Choice[] => [
    choice(b.topics.formations, showFormations),
    choice(b.topics.fees, showFeesMenu),
    choice(b.topics.admission, showAdmission),
    choice(b.topics.campus, showCampus),
    choice(b.topics.hours, showHours),
    choice(b.topics.human, showHuman),
  ];
  const after = (): Choice[] => [choice(b.back, () => say(b.hello, menu()))];

  const formationList = (onPick: (f: BotFormation) => void): Choice[] =>
    data.formations.map((f) => choice(`${f.code}`, () => onPick(f)));

  function showFormations() {
    const group = (kind: BotFormation['kind']) => data.formations.filter((f) => f.kind === kind);
    say(
      <div className="space-y-2">
        <p>{b.formationsIntro}</p>
        {(['universitaire', 'professionnel'] as const).map((k) => (
          <div key={k}>
            <p className="text-[12px] font-bold tracking-wide text-[#18862F] uppercase">
              {k === 'universitaire' ? b.university : b.professional}
            </p>
            <ul className="mt-1 space-y-0.5">
              {group(k).map((f) => (
                <li key={f.slug}>
                  <span className="font-semibold">{f.code}</span> · {f.name}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>,
      [...formationList(showFormation), ...after()],
    );
  }

  function formationCard(f: BotFormation, withFees: boolean) {
    return (
      <div className="space-y-2">
        <p className="font-semibold text-[#561C96]">
          {f.name} ({f.code})
        </p>
        <p>
          {b.durationIs(f.years)} {f.required ? b.required(f.required) : null}
        </p>
        {withFees && f.fees.length > 0 && (
          <ul className="space-y-0.5 rounded-xl bg-[#F7F2FE] px-3 py-2">
            {f.fees.map((fee) => (
              <li key={fee.label} className="flex justify-between gap-3">
                <span>{fee.label}</span>
                <b className="text-right text-[#18862F]">{fee.value}</b>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href={`/${f.slug}`}
            className="inline-flex items-center gap-1 rounded-full bg-[#561C96] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#3B0F73]"
          >
            {b.seeSheet} <ArrowRight className="size-3.5" />
          </Link>
          <Link
            href="/admission"
            className="inline-flex items-center gap-1 rounded-full bg-[#22A33A] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#18862F]"
          >
            {b.applyNow}
          </Link>
        </div>
      </div>
    );
  }

  function showFormation(f: BotFormation) {
    say(formationCard(f, true), [
      choice(b.topics.admission, showAdmission),
      choice(b.topics.human, showHuman),
      ...after(),
    ]);
  }

  function showFeesMenu() {
    say(b.feesIntro, [...formationList((f) => say(formationCard(f, true), after())), ...after()]);
  }

  function showAdmission() {
    say(
      <div className="space-y-2">
        <p>{b.admissionText}</p>
        <ol className="space-y-1">
          {b.admissionSteps.map((s, i) => (
            <li key={s} className="flex gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#561C96] text-[11px] font-bold text-white">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <Link
          href="/admission"
          className="inline-flex items-center gap-1 rounded-full bg-[#22A33A] px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-[#18862F]"
        >
          {b.applyNow} <ArrowRight className="size-3.5" />
        </Link>
      </div>,
      [choice(b.topics.fees, showFeesMenu), ...after()],
    );
  }

  function showCampus() {
    say(
      <div className="space-y-2">
        <p>{b.campusIntro}</p>
        {data.campuses.map((c) => (
          <div key={c.name} className="rounded-xl bg-[#F7F2FE] px-3 py-2">
            <p className="flex items-center gap-1.5 font-semibold text-[#561C96]">
              <MapPin className="size-4" /> {c.name}
            </p>
            <p className="text-[13px]">{c.address}</p>
            <div className="mt-1 flex flex-wrap gap-x-3">
              {c.phones.map((p) => (
                <a
                  key={p}
                  href={`tel:${p.replace(/\s/g, '')}`}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#18862F] hover:underline"
                >
                  <Phone className="size-3.5" /> {p}
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>,
      [choice(b.topics.hours, showHours), choice(b.topics.human, showHuman), ...after()],
    );
  }

  function showHours() {
    say(
      <div className="space-y-2">
        <p>{b.hoursIntro}</p>
        <ul className="rounded-xl bg-[#F7F2FE] px-3 py-2">
          <li className="flex justify-between gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4 text-[#561C96]" /> {t.footer.weekdays}
            </span>
            <b>{data.hours[0]?.[1]}</b>
          </li>
          <li className="flex justify-between gap-3">
            <span className="pl-[22px]">{t.footer.saturday}</span>
            <b>{data.hours[5]?.[1]}</b>
          </li>
        </ul>
        <a
          href={`mailto:${data.email}`}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#18862F] hover:underline"
        >
          <Mail className="size-4" /> {b.emailUs} · {data.email}
        </a>
      </div>,
      [choice(b.topics.campus, showCampus), choice(b.topics.human, showHuman), ...after()],
    );
  }

  function showHuman() {
    say(
      <div className="space-y-2">
        <p>{b.humanIntro}</p>
        <CampusChoice data={data} t={t} />
      </div>,
      after(),
    );
  }

  const restart = () => {
    setMsgs([]);
    say(b.hello, menu());
  };

  // Premier message à l'ouverture ; relancé si la langue change.
  useEffect(() => {
    restart();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relance seulement au changement de langue
  }, [t]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing, choices]);

  return (
    <div
      role="dialog"
      aria-label={b.title}
      className="site-rise fixed right-4 bottom-24 z-50 flex h-[min(600px,calc(100dvh-8rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_rgba(30,11,61,0.35)] ring-1 ring-[#E9DDFA]"
    >
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-[#561C96] via-[#4A1585] to-[#2A0B52] px-5 py-4 text-white">
        <span
          className="site-blob absolute -top-10 -right-10 -z-10 size-40 rounded-full bg-[#22A33A]/50"
          aria-hidden
        />
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Bot className="size-6" />
            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-[#7BEA72] ring-2 ring-[#4A1585]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-[family-name:var(--font-poppins)] text-[16px] font-bold">
              {b.title}
            </p>
            <p className="truncate text-[12px] text-white/75">{b.status}</p>
          </div>
          <button
            type="button"
            onClick={restart}
            aria-label={b.restart}
            title={b.restart}
            className="grid size-9 place-items-center rounded-full hover:bg-white/15"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={b.close}
            className="grid size-9 place-items-center rounded-full hover:bg-white/15"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div
        ref={listRef}
        className="site-dots flex-1 space-y-3 overflow-y-auto bg-[#FBF9FE] px-4 py-4 text-[14px] leading-[1.6] text-[#2A0B52]"
        aria-live="polite"
      >
        {msgs.map((m) =>
          m.from === 'bot' ? (
            <div key={m.id} className="site-rise flex items-end gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#561C96] text-white">
                <Bot className="size-4" />
              </span>
              <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 shadow-[0_4px_14px_rgba(35,1,78,0.08)] ring-1 ring-[#F0E8FB]">
                {m.body}
              </div>
            </div>
          ) : (
            <div key={m.id} className="site-rise flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-gradient-to-br from-[#22A33A] to-[#18862F] px-3.5 py-2 text-white shadow-[0_4px_14px_rgba(34,163,58,0.25)]">
                {m.body}
              </div>
            </div>
          ),
        )}
        {typing && (
          <div className="flex items-end gap-2" aria-hidden>
            <span className="grid size-7 place-items-center rounded-full bg-[#561C96] text-white">
              <Bot className="size-4" />
            </span>
            <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 ring-1 ring-[#F0E8FB]">
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="size-2 animate-bounce rounded-full bg-[#561C96]/60"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
          </div>
        )}
        {choices.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {choices.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={c.run}
                className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#561C96] ring-1 ring-[#DCCBF7] transition hover:-translate-y-0.5 hover:bg-[#561C96] hover:text-white hover:ring-[#561C96]"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="flex items-center gap-1.5 border-t border-[#F0E8FB] px-4 py-2.5 text-[11.5px] text-[#7a7a7a]">
        <Send className="size-3.5 shrink-0 text-[#22A33A]" /> {b.disclaimer}
      </p>
    </div>
  );
}

/** Boutons flottants en bas à droite : assistant guidé et WhatsApp (choix du campus). */
export function ContactDock({ data }: { data: BotData }) {
  const { t } = useT();
  const [panel, setPanel] = useState<'bot' | 'wa' | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPanel(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Sur téléphone, les bulles n'apparaissent qu'une fois la page défilée : en haut, elles masqueraient le diaporama.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 160);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const hideTop =
    scrolled || panel ? '' : 'max-md:pointer-events-none max-md:translate-y-6 max-md:opacity-0';

  return (
    <>
      {panel === 'bot' && <Assistant data={data} onClose={() => setPanel(null)} />}
      {panel === 'wa' && (
        <div
          role="dialog"
          aria-label={t.whatsapp.title}
          className="site-rise fixed bottom-24 left-4 z-50 w-[min(320px,calc(100vw-2rem))] rounded-3xl bg-[#F3FCF1] p-4 shadow-[0_30px_80px_rgba(30,11,61,0.3)] ring-1 ring-[#D5F0D0]"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="font-[family-name:var(--font-poppins)] text-[16px] font-bold text-[#2A0B52]">
                {t.whatsapp.title}
              </p>
              <p className="text-[13px] text-[#54595F]">{t.whatsapp.choose}</p>
            </div>
            <button
              type="button"
              onClick={() => setPanel(null)}
              aria-label={t.whatsapp.close}
              className="grid size-8 place-items-center rounded-full text-[#2A0B52] hover:bg-white"
            >
              <X className="size-4" />
            </button>
          </div>
          <CampusChoice data={data} t={t} />
        </div>
      )}

      {/* WhatsApp dans le coin bas gauche ; à droite, l’assistant puis « remonter en haut » dans le coin. */}
      <button
        type="button"
        onClick={() => setPanel((p) => (p === 'wa' ? null : 'wa'))}
        aria-label={t.whatsapp.button}
        aria-expanded={panel === 'wa'}
        title={t.whatsapp.button}
        className={`fixed bottom-5 left-4 z-50 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_14px_30px_rgba(37,211,102,0.45)] transition duration-300 hover:-translate-y-0.5 hover:scale-105 ${hideTop}`}
      >
        {panel === 'wa' ? <X className="size-6" /> : <WhatsAppIcon className="size-8" />}
      </button>
      <div
        className={`fixed right-4 bottom-5 z-50 flex items-center gap-3 transition duration-300 ${hideTop}`}
      >
        <button
          type="button"
          onClick={() => setPanel((p) => (p === 'bot' ? null : 'bot'))}
          aria-label={panel === 'bot' ? t.bot.close : t.bot.open}
          aria-expanded={panel === 'bot'}
          className="group relative grid size-14 place-items-center rounded-full bg-gradient-to-br from-[#7B2FD0] via-[#561C96] to-[#3B0F73] text-white shadow-[0_14px_30px_rgba(86,28,150,0.45)] transition hover:-translate-y-0.5 hover:scale-105"
        >
          {panel !== 'bot' && (
            <span
              className="absolute inset-0 animate-ping rounded-full bg-[#7B2FD0]/40 [animation-duration:2.6s] motion-reduce:hidden"
              aria-hidden
            />
          )}
          {panel === 'bot' ? <X className="size-6" /> : <Bot className="relative size-7" />}
        </button>
        <BackToTop />
      </div>
    </>
  );
}
