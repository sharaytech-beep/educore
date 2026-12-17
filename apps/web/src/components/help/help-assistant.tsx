'use client';

import { ArrowRight, Bot, BookOpen, RotateCcw, SendHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useMe } from '@/components/providers/me-provider';
import {
  helpChunks,
  helpSectionFor,
  searchHelp,
  visibleHelp,
  type HelpChunk,
  type HelpSection,
} from '@/lib/help';
import { HelpBlockView, rich } from './help-center';

type Msg = { id: number; from: 'bot' | 'user'; body: ReactNode };
type Choice = { label: string; run: () => void };

function ChunkView({ chunk }: { chunk: HelpChunk }) {
  return (
    <div className="space-y-3">
      <p className="font-semibold text-primary">{chunk.title}</p>
      {chunk.blocks.map((block, i) =>
        // Question fréquente : la question est déjà le titre, on ne montre que la réponse.
        block.kind === 'faq' ? (
          <p key={i}>{rich(block.answer)}</p>
        ) : (
          <HelpBlockView key={i} block={block} />
        ),
      )}
    </div>
  );
}

function ReadMore({ section }: { section: HelpSection }) {
  return (
    <Link
      href={`/aide#${section.id}`}
      className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:brightness-110"
    >
      <BookOpen className="size-3.5" aria-hidden /> Lire toute la rubrique
    </Link>
  );
}

/**
 * Assistant guidé du back-office : sujets à boutons et question libre, réponses tirées du guide d'utilisation
 * (`lib/help.ts`). Aucun service externe, aucune donnée de l'établissement : il explique comment faire.
 */
function Assistant({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const pathname = usePathname();
  const sections = useMemo(() => visibleHelp(me.permissions), [me.permissions]);
  const chunks = useMemo(() => helpChunks(sections), [sections]);
  const screen = helpSectionFor(pathname, sections);

  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState('');
  const idRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = (body: ReactNode, next: Choice[]) => {
    setTyping(true);
    setChoices([]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, { id: ++idRef.current, from: 'bot', body }]);
      setChoices(next);
    }, 450);
  };
  const userSays = (label: string) =>
    setMsgs((m) => [...m, { id: ++idRef.current, from: 'user', body: label }]);
  const choice = (label: string, then: () => void): Choice => ({
    label,
    run: () => {
      userSays(label);
      then();
    },
  });

  const menu = (): Choice[] => [
    ...(screen ? [choice('Aide sur cet écran', () => showSection(screen))] : []),
    ...sections.filter((s) => s !== screen).map((s) => choice(s.title, () => showSection(s))),
  ];
  const back = (): Choice =>
    choice('Autre sujet', () => say('Quel sujet vous intéresse ?', menu()));

  function showSection(section: HelpSection) {
    const parts = chunks.filter((c) => c.section === section);
    const intro = parts.find((c) => c.key === section.id);
    say(
      <div className="space-y-3">
        {intro ? <ChunkView chunk={intro} /> : <p>{section.summary}</p>}
        <ReadMore section={section} />
      </div>,
      [...parts.filter((c) => c !== intro).map((c) => choice(c.title, () => showChunk(c))), back()],
    );
  }

  function showChunk(chunk: HelpChunk, others: HelpChunk[] = []) {
    const siblings = others.length
      ? others
      : chunks.filter((c) => c.section === chunk.section && c !== chunk);
    say(
      <div className="space-y-3">
        <ChunkView chunk={chunk} />
        <ReadMore section={chunk.section} />
      </div>,
      [...siblings.map((c) => choice(c.title, () => showChunk(c))), back()],
    );
  }

  function answer(question: string) {
    const found = searchHelp(question, chunks);
    if (found.length === 0) {
      say(
        'Je n’ai pas trouvé de réponse dans le guide. Essayez avec d’autres mots (par exemple « attestation », « signature », « note fausse »), choisissez un sujet ci-dessous, ou adressez-vous à l’administrateur de l’établissement.',
        menu(),
      );
      return;
    }
    const [first, ...rest] = found;
    showChunk(first!, rest);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const question = q.trim();
    if (!question) return;
    setQ('');
    userSays(question);
    answer(question);
  }

  const restart = () => {
    setMsgs([]);
    say(
      `Bonjour ${me.user.firstName} ! Je suis l’assistant EDUCORE. Choisissez un sujet ou écrivez votre question : je vous explique comment faire, étape par étape.`,
      menu(),
    );
  };

  useEffect(() => {
    restart();
    inputRef.current?.focus();
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- premier message à l'ouverture seulement
  }, []);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing, choices]);

  return (
    <div
      role="dialog"
      aria-label="Assistant EDUCORE"
      className="fixed inset-x-0 bottom-0 z-50 flex h-[88dvh] rounded-b-none! sm:bottom-24 sm:left-auto sm:h-[min(640px,calc(100dvh-8rem))] sm:rounded-b-3xl! sm:right-4 sm:w-[420px] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_80px_rgba(30,11,61,0.35)] ring-1 ring-line"
    >
      <div className="relative isolate overflow-hidden bg-gradient-to-br from-primary to-navy px-5 py-4 text-white">
        <span
          className="absolute -right-10 -top-10 -z-10 size-40 rounded-full bg-accent/40"
          aria-hidden
        />
        <div className="flex items-center gap-3">
          <span className="relative grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Bot className="size-6" aria-hidden />
            <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-success ring-2 ring-navy" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold">Assistant EDUCORE</p>
            <p className="truncate text-xs text-white/75">Le mode d’emploi, à portée de question</p>
          </div>
          <button
            type="button"
            onClick={restart}
            aria-label="Recommencer"
            title="Recommencer"
            className="grid size-9 place-items-center rounded-full hover:bg-white/15"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l’assistant"
            className="grid size-9 place-items-center rounded-full hover:bg-white/15"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div
        ref={listRef}
        className="flex-1 space-y-3 overflow-y-auto bg-surface px-4 py-4 text-sm leading-relaxed text-slate-700"
        aria-live="polite"
      >
        {msgs.map((m) =>
          m.from === 'bot' ? (
            <div key={m.id} className="flex items-end gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-white">
                <Bot className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-sm ring-1 ring-line">
                {m.body}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-white shadow-sm">
                {m.body}
              </div>
            </div>
          ),
        )}
        {typing && (
          <div className="flex items-end gap-2" aria-hidden>
            <span className="grid size-7 place-items-center rounded-full bg-primary text-white">
              <Bot className="size-4" />
            </span>
            <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3.5 ring-1 ring-line">
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="size-2 animate-bounce rounded-full bg-primary/60"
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
                className="rounded-full bg-white px-3.5 py-1.5 text-left text-[13px] font-semibold text-primary ring-1 ring-primary/25 transition hover:bg-primary hover:text-white"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-white p-3">
        <label className="sr-only" htmlFor="assistant-question">
          Votre question
        </label>
        <input
          id="assistant-question"
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ex. : comment émettre une attestation ?"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-navy outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
        />
        <button
          type="submit"
          disabled={!q.trim()}
          aria-label="Envoyer la question"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white transition hover:brightness-110 disabled:opacity-40"
        >
          <SendHorizontal className="size-4" />
        </button>
      </form>
      <p className="flex items-center gap-1.5 bg-white px-4 pb-2.5 text-[11px] text-muted">
        <ArrowRight className="size-3 shrink-0 text-accent" aria-hidden /> Réponses tirées du guide
        d’utilisation d’EDUCORE.
      </p>
    </div>
  );
}

/** Bouton flottant en bas à droite qui ouvre l'assistant. */
export function HelpAssistant() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {open && <Assistant onClose={() => setOpen(false)} />}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Fermer l’assistant' : 'Ouvrir l’assistant EDUCORE'}
        aria-expanded={open}
        title={open ? undefined : 'Une question ? L’assistant vous guide'}
        className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-30 size-12 place-items-center sm:bottom-5 sm:right-5 sm:z-50 sm:grid sm:size-14 ${open ? 'hidden' : 'grid'} rounded-full bg-gradient-to-br from-primary to-navy text-white shadow-[0_14px_30px_rgba(103,12,215,0.4)] transition hover:-translate-y-0.5 hover:scale-105`}
      >
        {!open && (
          <span
            className="absolute inset-0 animate-ping rounded-full bg-primary/30 [animation-duration:2.8s] motion-reduce:hidden"
            aria-hidden
          />
        )}
        {open ? <X className="size-6" /> : <Bot className="relative size-7" />}
      </button>
    </>
  );
}
