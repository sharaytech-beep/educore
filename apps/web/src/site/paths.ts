import { FORMATIONS } from './content/formations';

/** Adresses publiques du site d'IUP-Santé (mêmes chemins que sur iupsante.sn), ouvertes sans session. */
export const SITE_PATHS = [
  '/accueil',
  '/institut',
  '/qui-sommes-nous',
  '/mission-vision-valeurs',
  '/direction-gouvernance',
  '/mot-du-directeur',
  '/formations',
  '/formations-continues',
  '/recherche',
  '/politique-de-recherche',
  '/publication',
  '/campus',
  '/actualites',
  '/admission',
  '/bibliotheque-numerique',
  '/videos',
  '/application',
  // Fichiers du site (images, brochures PDF).
  '/site',
  ...FORMATIONS.map((f) => `/${f.slug}`),
];
