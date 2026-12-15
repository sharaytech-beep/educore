/**
 * En-tête officiel de l'État pour les documents académiques (attestations, diplômes) : drapeau, devise et tutelle,
 * selon le pays de l'établissement. Pays non pris en charge : null (le modèle n'affiche pas ce bloc).
 */
export interface StateHeader {
  /** Drapeau en data URI SVG (embarqué : le rendu se fait sans accès réseau). */
  flag: string;
  name: string;
  motto: string;
  ministry: string;
  direction: string;
}

const svg = (body: string) =>
  `data:image/svg+xml;base64,${Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 600">${body}</svg>`,
  ).toString('base64')}`;

// Étoile à cinq branches centrée sur la bande jaune (rayon extérieur 100, intérieur 38).
const star = (() => {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 100 : 38;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${(450 + r * Math.cos(a)).toFixed(1)},${(300 + r * Math.sin(a)).toFixed(1)}`);
  }
  return points.join(' ');
})();

const STATES: Record<string, StateHeader> = {
  SN: {
    flag: svg(
      `<rect width="300" height="600" fill="#00853F"/><rect x="300" width="300" height="600" fill="#FDEF42"/>` +
        `<rect x="600" width="300" height="600" fill="#E31B23"/><polygon points="${star}" fill="#00853F"/>`,
    ),
    name: 'République du Sénégal',
    motto: 'Un peuple - un but - une foi',
    ministry: 'Ministère de l’Enseignement supérieur, de la Recherche et de l’Innovation (MESRI)',
    direction: 'Direction générale de l’Enseignement supérieur (DGES)',
  },
};

export function stateHeader(country: string | null | undefined): StateHeader | null {
  return (country && STATES[country.toUpperCase()]) || null;
}
