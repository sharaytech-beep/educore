'use client';
import { useEffect, useState } from 'react';

const TYPE_MS = 95;
const ERASE_MS = 45;
const HOLD_MS = 2200;

/**
 * Mot du titre qui s'écrit, reste affiché, s'efface puis laisse place au suivant, avec un curseur vert clignotant.
 * Les lecteurs d'écran lisent le premier mot ; sans animation (préférence système), le premier mot reste fixe.
 */
export function TypedWords({ words }: { words: readonly string[] }) {
  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(words[0]?.length ?? 0);
  const [erasing, setErasing] = useState(false);
  const [still, setStill] = useState(true);

  useEffect(() => {
    setStill(words.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, [words.length]);

  useEffect(() => {
    if (still) return;
    const word = words[index] ?? '';
    let delay = erasing ? ERASE_MS : TYPE_MS;
    if (!erasing && length === word.length) delay = HOLD_MS;
    const timer = window.setTimeout(() => {
      if (!erasing && length === word.length) setErasing(true);
      else if (erasing && length === 0) {
        setErasing(false);
        setIndex((i) => (i + 1) % words.length);
      } else setLength((n) => n + (erasing ? -1 : 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [still, words, index, length, erasing]);

  const word = words[index] ?? '';
  return (
    <span className="text-[#36A900]">
      <span className="sr-only">{words[0]}.</span>
      <span aria-hidden>
        {still ? words[0] : word.slice(0, length)}
        {!still && (
          <span className="site-caret ml-0.5 inline-block h-[0.82em] w-[4px] translate-y-[0.08em] rounded-full bg-[#36A900]" />
        )}
        .
      </span>
    </span>
  );
}
