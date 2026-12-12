/** Bloc de texte d'une page du site : titre, paragraphe ou élément de liste (gras et retours à la ligne conservés). */
export type Block =
  | { t: 'h'; text: string }
  | { t: 'eyebrow'; text: string }
  | { t: 'p'; html: string }
  | { t: 'li'; html: string }
  | { t: 'img'; src: string };

export interface Formation {
  slug: string;
  code: string;
  name: string;
  option: string | null;
  kind: 'universitaire' | 'professionnel';
  years: string;
  /** Couleur de l'étiquette de durée sur la carte. */
  color: string;
  /** Image de la carte (fichier de public/site/iup). */
  card: string;
  /** Image du bandeau de la page. */
  banner: string | null;
  /** Diplôme requis, crédits, durée, mode. */
  info: Array<{ label: string; value: string }>;
  presentation: Block[];
  fees: Array<{ label: string; value: string }>;
  extraFees: Block[];
  admission: Block[];
  outlets: Block[];
  brochure: string | null;
}

export interface Article {
  slug: string;
  title: string;
  date: string;
  cover: string;
  excerpt: string;
  body: Block[];
}
