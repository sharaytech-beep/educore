'use client';

import { useEffect } from 'react';

/** Invitation d'installation de Chrome (Android, ordinateur), gardée pour le bouton « Installer l'application ». */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __educoreInstall?: InstallPromptEvent | null;
  }
}

export const INSTALLABLE_EVENT = 'educore:installable';

/**
 * Enregistre le service worker (application installable, page hors ligne) ; en production seulement.
 * Garde l'invitation d'installation du navigateur, qui n'arrive qu'une fois et souvent avant l'affichage de la page
 * « Télécharger l'application ».
 */
export function PwaRegister() {
  useEffect(() => {
    // Sans preventDefault : Chrome garde sa propre proposition d'installation ailleurs sur le site.
    const keep = (e: Event) => {
      window.__educoreInstall = e as InstallPromptEvent;
      window.dispatchEvent(new Event(INSTALLABLE_EVENT));
    };
    const installed = () => {
      window.__educoreInstall = null;
      window.dispatchEvent(new Event(INSTALLABLE_EVENT));
    };
    window.addEventListener('beforeinstallprompt', keep);
    window.addEventListener('appinstalled', installed);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', keep);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);
  return null;
}
