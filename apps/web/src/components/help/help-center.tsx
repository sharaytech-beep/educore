'use client';

import { Search, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMe } from '@/components/providers/me-provider';
import { helpText, visibleHelp, type HelpBlock, type HelpSection } from '@/lib/help';
import { cn } from '@/lib/utils';

/** « **mot** » → mot en gras ; le reste tel quel. */
export function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-navy">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export function HelpBlockView({ block }: { block: HelpBlock }) {
  switch (block.kind) {
    case 'p':
      return <p className="leading-relaxed">{rich(block.text)}</p>;
    case 'h':
      return <h3 className="pt-2 text-base font-semibold text-navy">{block.text}</h3>;
    case 'steps':
      return (
        <ol className="space-y-2.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <span className="leading-relaxed">{rich(item)}</span>
            </li>
          ))}
        </ol>
      );
    case 'list':
      return (
        <ul className="space-y-2">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span className="leading-relaxed">{rich(item)}</span>
            </li>
          ))}
        </ul>
      );
    case 'table':
      return (
        <div className="relative overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-navy">
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} className="px-4 py-2.5 font-semibold">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {block.rows.map(([a, b]) => (
                <tr key={a}>
                  <td className="px-4 py-2.5 font-medium text-navy">{a}</td>
                  <td className="px-4 py-2.5">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'faq':
      return (
        <div className="rounded-xl bg-surface px-4 py-3">
          <p className="font-semibold text-navy">{block.question}</p>
          <p className="mt-1 leading-relaxed">{rich(block.answer)}</p>
        </div>
      );
  }
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function HelpCenter() {
  const me = useMe();
  const sections = useMemo(() => visibleHelp(me.permissions), [me.permissions]);
  const [q, setQ] = useState('');
  const [active, setActive] = useState<string | null>(null);

  const index = useMemo(
    () => new Map(sections.map((s) => [s.id, normalize(helpText(s))])),
    [sections],
  );
  const shown: HelpSection[] = useMemo(() => {
    const phrase = normalize(q).trim().replace(/\s+/g, ' ');
    if (!phrase) return sections;
    // L'expression entière d'abord (« mot de passe ») ; sinon chaque mot, dans n'importe quel ordre.
    const exact = sections.filter((s) => index.get(s.id)?.includes(phrase));
    if (exact.length > 0) return exact;
    const words = phrase.split(' ');
    return sections.filter((s) => words.every((w) => index.get(s.id)?.includes(w)));
  }, [q, sections, index]);

  // Arrivée par le bouton « ? » : /aide#section → on fait défiler jusqu'à la section.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <label className="relative block">
          <span className="sr-only">Rechercher dans l’aide</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher : attestation, mot de passe…"
            className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-9 text-sm text-navy outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted hover:bg-surface"
              aria-label="Effacer la recherche"
            >
              <X className="size-4" />
            </button>
          )}
        </label>
        <nav aria-label="Sommaire de l’aide" className="mt-4 space-y-0.5">
          {shown.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={() => setActive(s.id)}
              className={cn(
                'block rounded-lg px-3 py-2 text-sm hover:bg-surface',
                active === s.id ? 'bg-primary-light font-medium text-primary' : 'text-navy',
              )}
            >
              {s.title}
            </a>
          ))}
        </nav>
      </aside>

      <div className="space-y-6">
        {shown.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-12 text-center text-sm text-muted">
            Aucune rubrique ne correspond à « {q} ». Essayez un autre mot.
          </div>
        )}
        {shown.map((s) => (
          <section
            key={s.id}
            id={s.id}
            className={cn(
              'scroll-mt-24 rounded-2xl border bg-white p-6 shadow-sm',
              active === s.id ? 'border-primary/40 ring-2 ring-primary/10' : 'border-line',
            )}
          >
            <h2 className="text-lg font-bold text-navy">{s.title}</h2>
            <p className="mt-1 text-sm text-muted">{s.summary}</p>
            <div className="mt-5 space-y-4 text-sm text-slate-700">
              {s.blocks.map((block, i) => (
                <HelpBlockView key={i} block={block} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
