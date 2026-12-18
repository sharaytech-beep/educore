'use client';

import { RefreshCw, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { REFRESH_EVENT } from '@/lib/use-api';
import { cn } from '@/lib/utils';

/** Distance (px) à tirer pour déclencher l'actualisation. */
const THRESHOLD = 72;

/**
 * « Tirer pour actualiser », comme dans les applications : en haut de l'écran, sur téléphone, tirer vers le bas
 * relit toutes les données affichées (chaque `useApi` écoute l'événement) et les données du serveur.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<number | null>(null);
  const distance = useRef(0);

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)');
    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        !mobile.matches ||
        window.scrollY > 0 ||
        target?.closest('[data-no-pull], [role="dialog"]')
      ) {
        start.current = null;
        return;
      }
      start.current = e.touches[0]?.clientY ?? null;
    };
    const onMove = (e: TouchEvent) => {
      if (start.current === null) return;
      const dy = (e.touches[0]?.clientY ?? 0) - start.current;
      if (dy <= 0 || window.scrollY > 0) {
        distance.current = 0;
        setPull(0);
        return;
      }
      // Résistance : plus on tire, moins l'indicateur descend.
      distance.current = Math.min(110, dy * 0.5);
      setPull(distance.current);
    };
    const onEnd = () => {
      if (start.current === null) return;
      start.current = null;
      const triggered = distance.current >= THRESHOLD * 0.75;
      distance.current = 0;
      setPull(0);
      if (!triggered) return;
      setRefreshing(true);
      window.dispatchEvent(new Event(REFRESH_EVENT));
      router.refresh();
      window.setTimeout(() => setRefreshing(false), 900);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [router]);

  const visible = pull > 4 || refreshing;
  const offset = refreshing ? 56 : pull;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-14 z-20 flex justify-center md:hidden"
      style={{
        transform: `translateY(${offset - 44}px)`,
        opacity: visible ? 1 : 0,
        transition: pull > 0 ? 'none' : 'transform .25s ease, opacity .2s ease',
      }}
      aria-hidden={!refreshing}
      role={refreshing ? 'status' : undefined}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-white text-primary shadow-pop ring-1 ring-line">
        <RefreshCw
          className={cn('size-5', refreshing && 'animate-spin')}
          style={refreshing ? undefined : { transform: `rotate(${pull * 3}deg)` }}
        />
        {refreshing && <span className="sr-only">Actualisation…</span>}
      </span>
    </div>
  );
}

/**
 * Panneau qui monte du bas de l'écran (téléphone) : poignée, titre, fermeture par le fond, la croix ou Échap.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Fermer"
        onClick={onClose}
        className="app-backdrop absolute inset-0 bg-navy/45 backdrop-blur-[2px]"
      />
      <div className="app-sheet absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white pb-[calc(env(safe-area-inset-bottom)+12px)] shadow-pop">
        <div className="sticky top-0 z-10 bg-white px-5 pt-2.5 pb-2">
          <span className="mx-auto block h-1.5 w-10 rounded-full bg-line" aria-hidden />
          <div className="mt-2 flex items-center justify-between">
            <p className="text-base font-semibold text-navy">{title}</p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="app-press flex size-9 items-center justify-center rounded-full bg-surface text-muted"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
        <div className="px-4 pb-2">{children}</div>
      </div>
    </div>
  );
}
