'use client';

import type { NotificationDto, NotificationSummary } from '@educore/validation';
import { Bell, CheckCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Menu } from '@/components/ui/menu';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const REFRESH_MS = 60_000;
/** Sans message du flux pendant ce délai, la cloche repasse au rafraîchissement périodique. */
const STREAM_TIMEOUT_MS = 75_000;

function when(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  return new Date(iso).toLocaleDateString('fr-SN', { day: 'numeric', month: 'short' });
}

/**
 * Cloche des notifications : flux temps réel (SSE, GET /notifications/stream) qui pousse le compteur et les dernières
 * notifications ; si le flux est coupé ou bloqué par un intermédiaire, rafraîchissement chaque minute.
 */
export function NotificationBell() {
  const router = useRouter();
  const [summary, setSummary] = useState<NotificationSummary>({ unread: 0, latest: [] });

  const load = useCallback(async () => {
    const result = await apiFetch<NotificationSummary>('/notifications/summary');
    if (result.ok) setSummary(result.data);
  }, []);

  useEffect(() => {
    let poll: ReturnType<typeof setInterval> | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | undefined;
    const fallback = () => {
      source?.close();
      source = undefined;
      if (watchdog) clearTimeout(watchdog);
      if (!poll) {
        void load();
        poll = setInterval(() => void load(), REFRESH_MS);
      }
    };
    const arm = () => {
      if (watchdog) clearTimeout(watchdog);
      watchdog = setTimeout(fallback, STREAM_TIMEOUT_MS);
    };
    if (typeof EventSource === 'undefined') {
      fallback();
    } else {
      source = new EventSource('/api/v1/notifications/stream', { withCredentials: true });
      arm();
      source.onmessage = (event: MessageEvent<string>) => {
        arm();
        try {
          setSummary(JSON.parse(event.data) as NotificationSummary);
        } catch {
          /* message illisible : ignoré, le suivant corrige */
        }
      };
      source.onerror = () => {
        // Reconnexion automatique du navigateur ; si elle échoue (session expirée…), retour au rafraîchissement.
        if (source?.readyState === EventSource.CLOSED) fallback();
      };
    }
    return () => {
      source?.close();
      if (poll) clearInterval(poll);
      if (watchdog) clearTimeout(watchdog);
    };
  }, [load]);

  async function open(n: NotificationDto, close: () => void) {
    close();
    if (!n.readAt) {
      await apiFetch(`/notifications/${n.id}/read`, { method: 'POST' });
      void load();
    }
    if (n.link) router.push(n.link);
  }

  async function readAll() {
    await apiFetch('/notifications/read-all', { method: 'POST' });
    void load();
  }

  return (
    <Menu
      label={summary.unread > 0 ? `Notifications, ${summary.unread} non lue(s)` : 'Notifications'}
      trigger={() => (
        <span className="relative flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-navy">
          <Bell className="size-5" aria-hidden />
          {summary.unread > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
              {summary.unread > 9 ? '9+' : summary.unread}
            </span>
          )}
        </span>
      )}
    >
      {(close) => (
        <div className="w-80 max-w-full">
          <div className="flex items-center justify-between px-2.5 pb-2 pt-1">
            <p className="text-sm font-semibold text-navy">Notifications</p>
            {summary.unread > 0 && (
              <button
                type="button"
                onClick={() => void readAll()}
                className="flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <CheckCheck className="size-3.5" aria-hidden /> Tout marquer comme lu
              </button>
            )}
          </div>
          {summary.latest.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <Bell className="mx-auto size-8 text-line" aria-hidden />
              <p className="mt-2 text-sm text-muted">Aucune notification pour le moment.</p>
            </div>
          ) : (
            <ul className="scroll-thin max-h-96 overflow-y-auto">
              {summary.latest.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void open(n, close)}
                    className="flex w-full gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface"
                  >
                    <span
                      className={cn(
                        'mt-1.5 size-2 shrink-0 rounded-full',
                        n.readAt ? 'bg-transparent' : 'bg-primary',
                      )}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm text-navy', !n.readAt && 'font-semibold')}>
                        {n.title}
                      </span>
                      {n.body && <span className="block text-xs text-muted">{n.body}</span>}
                      <span className="block text-[11px] text-muted">{when(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Menu>
  );
}
