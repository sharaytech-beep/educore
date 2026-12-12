'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { BrowserFrame } from './frames';

type Space = { id: string; label: string; title: string; text: string; shot: string };

/** Visite de l'interface : un onglet par espace, la capture réelle correspondante à droite. */
export function ProductTour({ spaces }: { spaces: readonly Space[] }) {
  const [active, setActive] = useState(0);
  const current = spaces[active] ?? spaces[0];
  if (!current) return null;
  return (
    <div className="mt-12 grid items-start gap-8 lg:grid-cols-[320px_1fr] lg:gap-12">
      <div
        role="tablist"
        aria-label="Espaces de l’application"
        className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {spaces.map((s, i) => {
          const on = i === active;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={`onglet-${s.id}`}
              aria-selected={on}
              aria-controls="apercu-panneau"
              onClick={() => setActive(i)}
              className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition-all lg:px-5 lg:py-4 ${
                on
                  ? 'border-primary/30 bg-white shadow-lg shadow-primary/10'
                  : 'border-transparent hover:bg-white/70'
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                    on ? 'bg-primary text-white' : 'bg-primary-light text-primary'
                  }`}
                >
                  {i + 1}
                </span>
                <span className={`font-bold ${on ? 'text-navy' : 'text-navy/70'}`}>{s.label}</span>
              </span>
              <span
                className={`mt-1.5 hidden text-sm leading-relaxed text-muted ${on ? 'lg:block' : ''}`}
              >
                {s.text}
              </span>
            </button>
          );
        })}
      </div>

      <div
        id="apercu-panneau"
        role="tabpanel"
        aria-labelledby={`onglet-${current.id}`}
        className="min-w-0"
      >
        <BrowserFrame key={current.id} src={current.shot} alt={current.title} className="tour-in" />
        <div className="mt-5 flex items-start gap-3 lg:hidden">
          <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
          <p className="text-muted">
            <span className="font-bold text-navy">{current.title}.</span> {current.text}
          </p>
        </div>
        <p className="mt-4 hidden text-lg font-bold text-navy lg:block">{current.title}</p>
      </div>
    </div>
  );
}
