'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, type ApiError } from './api-client';

/** Événement qui demande à chaque `useApi` affiché de relire sa ressource. */
export const REFRESH_EVENT = 'educore:refresh';

/**
 * Lecture d'une ressource de l'API depuis un composant client : chargement, erreur, rechargement.
 * `path` null : rien n'est chargé (paramètre pas encore connu).
 */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (path === null) return;
    let cancelled = false;
    setLoading(true);
    void apiFetch<T>(path).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setData(result.data);
        setError(null);
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  // « Tirer pour actualiser » (portails sur téléphone) : toutes les données affichées se rechargent.
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener(REFRESH_EVENT, refresh);
    return () => window.removeEventListener(REFRESH_EVENT, refresh);
  }, []);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  /** Remplace la donnée affichée par la réponse d'une action (évite un rechargement). */
  const mutate = useCallback((next: T) => setData(next), []);
  return { data, error, loading, reload, mutate };
}
