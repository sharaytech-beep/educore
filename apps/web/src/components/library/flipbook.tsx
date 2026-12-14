'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from 'lucide-react';
import type { PageFlip } from 'page-flip';
import { useEffect, useRef, useState } from 'react';

/** Largeur de rendu d'une page (pixels) : nette sur un écran haute densité sans alourdir les gros livres. */
const RENDER_WIDTH = 1100;

/**
 * Lecture d'un PDF « comme un livre » (flipbook) : pdf.js dessine chaque page dans une image, StPageFlip les tourne
 * (clic, glisser, flèches du clavier). Le fichier vient de l'API après contrôle des droits, jamais d'une URL publique.
 * Pas de bouton de téléchargement : le livre se lit ici ; « Fermer » ferme l'onglet ouvert depuis la bibliothèque.
 */
export function Flipbook({ src, title }: { src: string; title: string }) {
  const host = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const book = useRef<PageFlip | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>({
    done: 0,
    total: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [count, setCount] = useState(0);
  const [full, setFull] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    void (async () => {
      try {
        // Version « legacy » : elle complète ce qui manque aux navigateurs moins récents (Promise.try…).
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
        // Un moteur qui ne répond pas (navigateur trop ancien…) ne doit pas laisser un écran vide.
        const doc = await Promise.race([
          pdfjs.getDocument({ url: src, withCredentials: true }).promise,
          new Promise<never>((_, fail) => setTimeout(() => fail(new Error('timeout')), 60_000)),
        ]);
        if (cancelled) return;
        const first = (await doc.getPage(1)).getViewport({ scale: 1 });
        setProgress({ done: 0, total: doc.numPages });
        for (let i = 1; i <= doc.numPages; i++) {
          const p = await doc.getPage(i);
          const viewport = p.getViewport({
            scale: RENDER_WIDTH / p.getViewport({ scale: 1 }).width,
          });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          await p.render({ canvas, viewport }).promise;
          const blob = await new Promise<Blob | null>((done) =>
            canvas.toBlob(done, 'image/jpeg', 0.85),
          );
          if (cancelled) return;
          if (blob) urls.push(URL.createObjectURL(blob));
          setProgress({ done: i, total: doc.numPages });
        }
        if (cancelled || !host.current) return;
        const { PageFlip } = await import('page-flip');
        const flip = new PageFlip(host.current, {
          width: 550,
          height: Math.round((550 * first.height) / first.width),
          size: 'stretch',
          minWidth: 280,
          maxWidth: 900,
          minHeight: 360,
          maxHeight: 1300,
          showCover: true,
          usePortrait: true,
          maxShadowOpacity: 0.5,
          flippingTime: 800,
          mobileScrollSupport: false,
        });
        flip.loadFromImages(urls);
        flip.on('flip', (e) => setPage(Number(e.data)));
        book.current = flip;
        setCount(flip.getPageCount());
        setProgress(null);
      } catch {
        if (!cancelled) setError('Impossible d’ouvrir ce livre. Réessayez dans un instant.');
      }
    })();
    return () => {
      cancelled = true;
      book.current?.destroy();
      book.current = null;
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') book.current?.flipNext();
      if (e.key === 'ArrowLeft') book.current?.flipPrev();
    };
    const onFull = () => setFull(!!document.fullscreenElement);
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFull);
    };
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen();
  };
  /** Le lecteur s'ouvre dans un nouvel onglet : on le ferme ; si le navigateur refuse, retour à la bibliothèque. */
  const close = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    window.close();
    setTimeout(() => {
      if (window.history.length > 1) window.history.back();
      else window.location.assign('/bibliotheque-numerique');
    }, 300);
  };
  const button =
    'flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-30';

  return (
    <div ref={frame} className="flex min-h-dvh flex-col bg-[#1E0B3D]">
      <header className="flex items-center gap-3 px-4 py-3 text-white">
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base">{title}</h1>
        {count > 0 && (
          <span className="text-sm text-white/70">
            Page {Math.min(page + 1, count)} / {count}
          </span>
        )}
        <button
          type="button"
          onClick={toggleFull}
          className={button}
          title={full ? 'Quitter le plein écran' : 'Plein écran'}
        >
          {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
        </button>
        <button
          type="button"
          onClick={close}
          className="flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#1E0B3D] transition hover:bg-white/90"
          title="Fermer le livre"
        >
          <X className="size-4" /> <span className="hidden sm:inline">Fermer</span>
        </button>
      </header>

      <div className="relative flex flex-1 items-center justify-center px-2 pb-6 sm:px-16">
        {error ? (
          <p className="rounded-md bg-white/10 px-4 py-3 text-sm text-white">{error}</p>
        ) : progress ? (
          <div className="w-64 text-center text-sm text-white/80">
            <p>Préparation du livre…</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-[#61CE70] transition-all"
                style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
              />
            </div>
            {progress.total > 0 && (
              <p className="mt-2 text-xs text-white/60">
                {progress.done} / {progress.total} pages
              </p>
            )}
          </div>
        ) : null}
        <div ref={host} className={progress || error ? 'hidden' : 'w-full max-w-[1800px]'} />
        {count > 0 && (
          <>
            <button
              type="button"
              onClick={() => book.current?.flipPrev()}
              disabled={page === 0}
              className={`${button} absolute top-1/2 left-2 -translate-y-1/2 sm:left-4`}
              aria-label="Page précédente"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => book.current?.flipNext()}
              disabled={page >= count - 1}
              className={`${button} absolute top-1/2 right-2 -translate-y-1/2 sm:right-4`}
              aria-label="Page suivante"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
