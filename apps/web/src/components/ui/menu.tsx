'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Menu déroulant léger : fermé au clic extérieur et avec Échap, gardé dans l'écran sur téléphone. */
export function Menu({
  trigger,
  children,
  align = 'right',
  label,
}: {
  trigger: (open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Un déclencheur loin du bord ferait sortir le menu de l'écran : on le décale d'autant.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const margin = 8;
    const { left, right } = el.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const shift =
      left < margin ? margin - left : right > width - margin ? width - margin - right : 0;
    if (shift) el.style.transform = `translateX(${shift}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
        className="block max-w-full"
      >
        {trigger(open)}
      </button>
      {open && (
        <div
          ref={panel}
          role="menu"
          className={cn(
            'absolute top-full z-40 mt-2 min-w-56 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-white p-1.5 shadow-pop',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({
  children,
  onClick,
  icon,
  active,
  danger,
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm',
        danger ? 'text-danger hover:bg-danger/10' : 'text-navy hover:bg-surface',
        active && 'bg-primary-light text-primary',
      )}
    >
      {icon}
      <span className="flex-1">{children}</span>
    </button>
  );
}
