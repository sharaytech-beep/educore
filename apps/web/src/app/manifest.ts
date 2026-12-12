import type { MetadataRoute } from 'next';

/** Application installable (PWA, prompt 17) : portails étudiant, enseignant et parent sur téléphone. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EDUCORE',
    short_name: 'EDUCORE',
    description: 'Espace étudiant, enseignant et parent de votre établissement.',
    lang: 'fr',
    start_url: '/connexion',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F3F5F9',
    theme_color: '#1E0B3D',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
