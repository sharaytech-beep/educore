import { FORMATION_PHOTOS, img } from '../content/site';
import type { Formation } from '../content/types';
import type { Dict } from '../i18n/dict';
import type { HomeFormation } from './home-formations';

/** Données publiées d'une formation pour sa carte (accueil, fiche formation) : niveau, durée et mode lus dans la fiche. */
export function formationCardData(f: Formation, t: Dict): HomeFormation {
  const professional = f.kind !== 'universitaire';
  const level = professional
    ? t.formations.professionalLevel
    : f.name.startsWith('Master')
      ? t.home.levelMaster
      : t.home.levelLicence;
  return {
    slug: f.slug,
    name: f.name,
    option: f.option,
    subtitle: f.option ?? level,
    image: FORMATION_PHOTOS[f.slug] ?? img(f.card),
    duration: f.info.find((i) => i.label === 'Durée')?.value,
    level,
    mode: f.info.find((i) => i.label === 'Formation initiale')?.value,
    professional,
  };
}
