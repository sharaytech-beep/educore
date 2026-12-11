'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Étapes d'un formulaire long (CLAUDE.md §8). `free` : chaque étape est accessible à tout moment
 * (étapes enregistrées séparément) ; sinon seules les étapes déjà franchies sont cliquables.
 */
export function FormStepper({
  steps,
  current,
  onSelect,
  free = false,
}: {
  steps: readonly string[];
  current: number;
  onSelect?: (index: number) => void;
  free?: boolean;
}) {
  return (
    <ol className="mb-5 flex flex-wrap gap-2" aria-label="Étapes">
      {steps.map((title, i) => {
        const done = i < current;
        const reachable = free || i <= current;
        return (
          <li key={title}>
            <button
              type="button"
              disabled={!reachable || !onSelect}
              onClick={() => onSelect?.(i)}
              aria-current={i === current ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors disabled:cursor-default',
                i === current
                  ? 'bg-primary text-white'
                  : done && !free
                    ? 'bg-success/10 text-success'
                    : 'bg-surface text-muted enabled:hover:text-navy',
              )}
            >
              <span className="font-semibold">
                {done && !free ? <Check className="size-3.5" aria-hidden /> : i + 1}
              </span>
              {title}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
