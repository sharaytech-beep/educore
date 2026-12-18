/**
 * Site public d'IUP-Santé, repris à l'identique de iupsante.sn (D-87) : coordonnées, menu, pied de page et textes
 * des pages. Les images viennent de iupsante.sn (public/images/iupsante, catalogue docs/site/images-catalogue.md).
 */
import { FORMATIONS } from './formations';
import { IMAGE_MAP, normalizeImageName } from './image-map';

/**
 * Image de iupsante.sn désignée par son nom WordPress : fichier récupéré (public/images/iupsante, voir
 * image-map.ts), sinon public/site/iup.
 */
export const img = (file: string) => {
  const key = normalizeImageName(file);
  return (
    IMAGE_MAP[key] ??
    IMAGE_MAP[key.replace(/-1$/, '')] ??
    IMAGE_MAP[`${key}-1`] ??
    `/site/iup/${file}`
  );
};
/**
 * Photos de l'IUP-Santé récupérées sur iupsante.sn (catalogue : docs/site/images-catalogue.md), en version web
 * (WebP redimensionné) ; les originaux sont dans public/images/iupsante/<rubrique>.
 */
export const photo = (name: string) => `/images/iupsante/web/${name}.webp`;

export const SITE = {
  name: 'IUP-Santé',
  fullName: 'Institut Universitaire Professionnel en Santé',
  logo: img('2025-07-LOGO-IUP-SANTE-PNG-1024x431.png'),
  /** Sceau « Habilitation de l'ANAQ-Sup » des fiches formation. */
  badge: img('2025-08-IUP-Sante-icon-e1755859020157.webp'),
  phones: ['+221 33 820 10 96', '+221 78 474 60 60'],
  email: 'contact@iupsante.sn',
  /** Slug de l'établissement dans EDUCORE : les candidatures du site arrivent dans ses admissions. */
  institutionSlug: 'iup-sante',
  campuses: [
    {
      name: 'Campus Dakar',
      address: 'Nord Foire villa 10, Dakar',
      phones: ['+221 33 820 10 96', '+221 78 474 60 60'],
      /** Numéro WhatsApp (sans + ni espaces) : bouton WhatsApp et assistant du site. */
      whatsapp: '221784746060',
    },
    {
      name: 'Campus Thiés',
      address: 'Cité Malick SY villa 110, Thiés',
      phones: ['+221 33 999 16 13', '+221 78 768 18 18'],
      whatsapp: '221787681818',
    },
  ],
  hours: [
    ['Lundi', '08H - 18H'],
    ['Mardi', '08H - 18H'],
    ['Mercredi', '08H - 18H'],
    ['Jeudi', '08H - 18H'],
    ['Vendredi', '08H - 18H'],
    ['Samedi', '08H - 13H'],
  ] as const,
  social: [
    { label: 'Facebook', href: 'https://www.facebook.com/iupsantedakar', icon: 'facebook' },
    { label: 'Instagram', href: 'https://www.instagram.com/iupsantesn/', icon: 'instagram' },
    { label: 'TikTok', href: 'https://www.tiktok.com/@iupsante_sn', icon: 'tiktok' },
    { label: 'YouTube', href: 'https://www.youtube.com/@iupsante215', icon: 'youtube' },
  ] as const,
};

const formation = (slug: string) => {
  const f = FORMATIONS.find((x) => x.slug === slug);
  if (!f) throw new Error(`Formation inconnue : ${slug}`);
  return f;
};
const href = (slug: string) => `/${slug}`;

export interface MenuItem {
  label: string;
  href: string;
  /** Présentation de la rubrique dans son méga-menu (texte de iupsante.sn). */
  description?: string;
  children?: Array<{ label: string; href: string; group?: string }>;
}

export const MENU: MenuItem[] = [
  {
    label: 'Institut',
    href: '/institut',
    description:
      'L’Institut Universitaire Professionnel en Santé IUP-Santé) est un établissement d’enseignement privé qui participe à la mission de service public relative à la formation professionnelle, à l’enseignement supérieur et à la recherche dans le domaine de la santé.',
    children: [
      { label: 'Qui sommes-nous ?', href: '/qui-sommes-nous' },
      { label: 'Mission - Vision - Valeurs', href: '/mission-vision-valeurs' },
      { label: 'Gouvernance', href: '/direction-gouvernance' },
      { label: 'Mot du Directeur', href: '/mot-du-directeur' },
    ],
  },
  {
    label: 'Formations',
    href: '/formations',
    description:
      'À l’IUP-Santé, notre offre de formation allie rigueur académique, innovation pédagogique et excellence professionnelle. Conçus selon les standards nationaux et régionaux, nos programmes préparent des professionnels de santé compétents et visionnaires, capables de relever les défis du secteur sanitaire et social.',
    children: [
      ...FORMATIONS.filter((f) => f.kind === 'universitaire').map((f) => ({
        label: `${f.name}${f.option ? ` – ${f.option}` : ''} (${f.code.replace(/ /g, '')})`,
        href: href(f.slug),
        group: 'Universitaires',
      })),
      ...FORMATIONS.filter((f) => f.kind === 'professionnel').map((f) => ({
        label: `${f.name} (${f.code})`,
        href: href(f.slug),
        group: 'Professionnelles',
      })),
      { label: 'Formations Continues', href: '/formations-continues', group: 'Continues' },
    ],
  },
  {
    label: 'Recherche',
    href: '/recherche',
    description:
      'L’Institut Universitaire Professionnel en Santé (IUP-Santé) s’engage à promouvoir une recherche scientifique de qualité, éthique et utile, au service de l’amélioration des systèmes de santé et du bien-être des populations.',
    children: [
      { label: 'Politique de recherche', href: '/politique-de-recherche' },
      { label: 'Publications', href: '/publication' },
    ],
  },
  {
    label: 'Campus',
    href: '/campus',
    description:
      'Un cadre moderne et accueillant, propice à l’apprentissage, et à la vie étudiante épanouie.',
    children: [
      { label: 'Sites', href: '/campus' },
      { label: 'Vie étudiante', href: '/campus#vie-etudiante' },
    ],
  },
  {
    label: 'Actualités',
    href: '/actualites',
    description:
      'Suivez toute l’actualité de la santé et de notre école : innovations, événements, réformes et initiatives qui façonnent l’avenir du secteur. »',
    children: [
      { label: 'Actu Santé', href: '/actualites' },
      { label: 'Vidéos', href: '/videos' },
    ],
  },
];
export const FOOTER_HOME = [
  { label: 'Institut', href: '/institut' },
  { label: 'Formations', href: '/formations' },
  { label: 'Recherche', href: '/recherche' },
  { label: 'Campus', href: '/campus' },
  { label: 'Actualités', href: '/actualites' },
  { label: 'Admission', href: '/admission' },
  { label: 'Application mobile', href: '/application' },
];

export const FOOTER_LINKS = [
  { label: 'Master en Pédagogie des Sciences de la Santé', href: href('master-en-sante-publique') },
  {
    label: 'Master en Management des Organisations de Santé',
    href: href('master-en-management-des-organisations-de-sante'),
  },
  { label: 'Licence en Biologie Médicale', href: href('licence-en-biologie-medicale-lbm') },
  {
    label: 'LSIO - Infirmier',
    href: href('licence-en-sciences-infirmieres-et-obstetricales-option-infirmier-lsio-i'),
  },
  {
    label: 'LSIO - Sage-femme',
    href: href('licence-en-sciences-infirmieres-et-obstetricales-option-sage-femme-lsio-s'),
  },
  { label: 'Assistant infirmier', href: href('assistant-infirmier-ai') },
  { label: 'Aide-soignant', href: href('aide-soignant-as') },
];

/** Bandeau des pages intérieures (photo vue du ciel teintée de violet). */
export const DEFAULT_BANNER = photo('campus-iup-vue-du-ciel');

// ─── Accueil ───

/** Photo de chaque formation sur l'accueil (formations sans photo propre : image de leur fiche). */
export const FORMATION_PHOTOS: Record<string, string> = {
  'licence-en-sciences-infirmieres-et-obstetricales-option-infirmier-lsio-i':
    photo('formation-infirmier'),
  'licence-en-sciences-infirmieres-et-obstetricales-option-sage-femme-lsio-s':
    photo('formation-sage-femme'),
  'licence-en-biologie-medicale-lbm': photo('formation-biologie'),
  'master-en-sante-publique': photo('formation-master'),
  'master-en-management-des-organisations-de-sante': photo('recherche-numerique'),
  'assistant-infirmier-ai': photo('formation-professionnelle'),
  'aide-soignant-as': photo('formation-aide-soignant'),
};

/** Galerie « Vie de campus » (photos de l'institut). */
export const GALLERY = [
  {
    src: photo('campus-iup-vue-du-ciel'),
    alt: 'Les étudiants de l’IUP-Santé forment les lettres « IUP » sur la pelouse du campus',
  },
  { src: photo('campus-tp-soins'), alt: 'Travaux pratiques de soins en salle de simulation' },
  { src: photo('campus-cours'), alt: 'Étudiantes en cours' },
  { src: photo('campus-simulation-obstetrique'), alt: 'Simulation en obstétrique' },
  { src: photo('campus-examen'), alt: 'Étudiante pendant une évaluation' },
  { src: photo('campus-etudiantes'), alt: 'Étudiantes en séance de travail' },
  { src: photo('campus-binome'), alt: 'Étudiants révisant en binôme' },
];

/** Photos du diaporama de l'accueil (WebP allégé, public/images/iupsante/slider). */
const slide = (name: string) => `/images/iupsante/slider/${name}.webp`;

/** Diaporama de l'accueil. `position` : partie de la photo gardée quand l'écran la recadre (téléphone). */
export const SLIDES = [
  {
    title: 'Rentrée Académique 2026 - 2027',
    subtitle: 'Lundi 05 Octobre 2026',
    image: slide('etudiants-devant-institut'),
    position: '50% 72%',
    href: '/admission',
  },
  {
    title: 'Fiers de nos diplômés',
    subtitle: 'Des professionnels de santé prêts pour le terrain',
    image: slide('diplomees'),
    position: '50% 25%',
    href: '/formations',
  },
  {
    title: 'Réussir ensemble',
    subtitle: 'Un encadrement proche de chaque étudiant',
    image: slide('etudiantes-en-cours'),
    position: '45% 35%',
    href: '/institut',
  },
  {
    title: 'Une communauté, une passion',
    subtitle: 'Venez vite travailler pour la santé !',
    image: slide('vue-du-ciel-iup'),
    position: '50% 85%',
    href: '/campus',
  },
  {
    title: 'Des formations tournées vers le terrain',
    subtitle: 'Licences et masters en santé',
    image: slide('travaux-pratiques-oxygene'),
    position: '40% 35%',
    href: '/formations',
  },
  {
    title: 'Apprendre en pratiquant',
    subtitle: 'Salles de simulation et travaux pratiques',
    image: slide('simulation-et-stethoscope'),
    position: '60% 30%',
    href: '/formations',
  },
];

export const STEPS = [
  { step: 'Étape 1', label: 'Choisir sa formation', href: '/formations' },
  { step: 'Étape 2', label: "Demande d'admission", href: '/admission' },
  { step: 'Étape 3', label: 'Inscription administrative', href: '/admission' },
  { step: 'Étape 4', label: 'Inscription pédagogique', href: '/admission' },
];

export const HOME_FORMATIONS = [
  {
    code: 'LBM',
    label: 'Licence Biologie Médicale',
    image: img('2025-07-0J9A1790.webp'),
    f: formation('licence-en-biologie-medicale-lbm'),
  },
  {
    code: 'MSP',
    label: 'Master en Santé Publique',
    image: img('2025-09-mpss-1.webp'),
    f: formation('master-en-sante-publique'),
  },
  {
    code: 'LSIO-I',
    label: 'Licence Sciences Infirmières et Obstétricales – Option Infirmier',
    image: img('2025-07-0J9A1299.webp'),
    f: formation('licence-en-sciences-infirmieres-et-obstetricales-option-infirmier-lsio-i'),
  },
  {
    code: 'LSIO-S',
    label: 'Licence Sciences Infirmières et Obstétricales – Option Sage-femme',
    image: img('2025-09-lsio-s.webp'),
    f: formation('licence-en-sciences-infirmieres-et-obstetricales-option-sage-femme-lsio-s'),
  },
];

export const RESEARCH = [
  {
    tag: 'Recherche',
    label: 'Sur le cancer du sein',
    short: 'Cancer du sein',
    image: img('2025-08-IUP-Sante-images-_4_-e1755793483985.webp'),
  },
  {
    tag: 'Innovation',
    label: 'Innovation sur l’intelligence artificielle pour la santé',
    short: 'IA pour la santé',
    image: img('2025-11-msp-768x768.webp'),
  },
  {
    tag: 'Développement',
    label: 'Santé des enfants',
    short: 'Santé des enfants',
    image: img('2025-08-IUP-Sante-images-_7_-e1755793001913.webp'),
  },
];

export const CAMPUS_LIFE = [
  {
    label: 'Vie associative',
    text: 'Vie associative riche et diversifiée',
    image: img('2025-07-0J9A1277.webp'),
  },
  {
    label: 'Vie culturelle',
    text: 'Offres culturelles variées pour tous',
    image: img('2025-11-Iupsante-image-3.webp'),
  },
  {
    label: 'Sport',
    text: 'Activités sportives variées',
    image: img('2025-11-Iupsante-image-2.webp'),
  },
  {
    label: 'Santé et prévention',
    text: 'Conseils santé gratuits',
    image: img('2025-07-0J9A0707-scaled.webp'),
  },
];

export const COUNTERS = [
  { value: '478', label: 'Etudiants' },
  { value: '14', label: 'Nationalités' },
  { value: '63', label: 'Enseignants' },
  { value: '1027', label: 'Diplômés' },
  { value: '100%', label: 'Insertion' },
  { value: '20', label: 'Partenaires' },
];

// ─── Institut ───

export const ABOUT = {
  intro: [
    'L’Institut Universitaire Professionnel en Santé (IUP-Santé) est un établissement d’enseignement privé qui participe à la mission de service public relative à la formation professionnelle, à l’enseignement supérieur et à la recherche dans le domaine de la santé.',
    'L’IUP-Santé bénéficie des agréments officiels du Ministère de l’Enseignement Supérieur, de la Recherche et de l’Innovation (MESRI) ainsi que du Ministère de la Formation Professionnelle (MFP), conformément aux arrêtés suivants :',
  ],
  decrees: [
    '- Arrêté n°001154 du 18 janvier 2023, modifié par l’arrêté n°003380 du 21 février 2024 portant habilitation de l’Institut Universitaire Professionnel en Santé (IUP-Santé) à délivrer les diplômes du système LMD ;',
    '- Arrêté n°002802 du 14 février 2025 portant agrément de l’Établissement Privés de Formation Professionnelle dénommé « Institut Universitaire Professionnel en Santé (IUP-Santé).',
  ],
  experience:
    'Fort de plus d’une décennie d’expérience, l’IUP-Santé occupe une place de leader dans la formation des professionnels de santé au Sénégal et s’affirme comme un acteur de référence en Afrique de l’Ouest. L’IUP-Santé offre un environnement académique moderne et inclusif, ouvert sur le monde, favorisant la réussite, l’innovation et le développement durable. Ouvert à tous les candidats remplissant les conditions requises, il promeut l’égalité des chances, la diversité et l’inclusion, sans distinction de sexe, d’origine, de religion ou de nationalité.',
  image: img('2025-07-0J9A0995-1-1024x683.webp'),
};

export const GOVERNANCE = {
  intro: [
    'La gouvernance de l’Institut Universitaire Professionnel en Santé (IUP-Santé) établit la structure organisationnelle ainsi que le cadre décisionnel destiné à définir les stratégies, à superviser la conduite des activités et à garantir la responsabilité administrative, académique, pédagogique et disciplinaire de l’institution.',
    'Elle repose sur un mode de fonctionnement collégial et démocratique, fondé sur des dispositions statutaires et réglementaires, et mis en œuvre par l’action coordonnée de ses organes délibérants et exécutifs.',
  ],
  deliberative: {
    intro:
      'Les organes délibérants de l’Institut Universitaire Professionnel en Santé (IUP-Santé) ont pour mission d’adopter des décisions formalisées par des délibérations. Trois conseils centraux, véritables instances de concertation et de décision, constituent des cadres privilégiés de débat sur les choix stratégiques, académiques et de gestion. Ils rassemblent l’ensemble des composantes de la communauté de l’IUP-Santé. Ces conseils traduisent la tradition démocratique de l’IUP-Santé, en conciliant la richesse du débat collégial et l’exigence de décision collective. Ils offrent, en outre, à l’équipe de direction un cadre institutionnel pour la présentation et la discussion de sa politique.',
    items: [
      '<strong>Le Conseil de Direction (CODIR)</strong> constitue l’organe délibérant chargé de définir les orientations stratégiques, de statuer sur les décisions majeures de gestion et d’assurer la coordination générale des activités de l’IUP-Santé.',
      '<strong>Le Conseil de la Formation Universitaire (CFU) et le Conseil de la Formation Professionnelle (CFP)</strong> sont respectivement compétents en matière de formation universitaire et de formation professionnelle.',
      'À ce titre, ces deux conseils assurent la planification, la régulation et le suivi des formations de l’IUP-Santé. Ils veillent à la qualité pédagogique des enseignements, à l’adéquation des programmes avec les besoins du système de santé et à leur conformité avec les standards nationaux et internationaux.',
      'Ils examinent les questions stratégiques inscrites à l’ordre du jour par le Directeur général et valident les délibérations du Conseil de la Formation Universitaire (CFU) ainsi que celles du Conseil de la Formation Professionnelle (CFP).',
    ],
  },
  executive: {
    intro:
      'Les organes exécutifs de l’institut universitaire en santé ont pour rôle de préparer et d’exécuter les délibérations.',
    items: [
      '<strong>La Direction générale</strong> a pour mission de piloter la vision stratégique et créer un environnement stimulant et innovant, où étudiants, enseignants et partenaires évoluent ensemble pour relever les défis de la société et du système de santé. Elle s’attache à garantir la qualité des formations, à promouvoir la recherche et l’innovation, et à développer des partenariats solides aux niveaux national et international.',
      '<strong>La Direction de la formation universitaire (DFU)</strong> a pour mission de garantir la qualité et la pertinence de l’offre de formation universitaire, en assurant la conception, la mise en œuvre et l’évaluation des programmes, adaptés aux standards internationaux et aux besoins du système de santé.',
      '<strong>La Direction de la formation professionnelle (DFP)</strong> a pour mission de garantir la qualité et la pertinence de l’offre de formation professionnelle, en assurant la conception, la mise en œuvre et l’évaluation des programmes, adaptés aux standards internationaux et aux besoins du système de santé.',
      '<strong>La Direction administrative et financière (DAF)</strong> a pour mission d’assurer une gestion transparente et efficiente des ressources de l’IUP-Santé, en garantissant le suivi budgétaire, la conformité financière et le soutien stratégique à la Direction générale.',
      '<strong>La Direction de l’IUP-Santé de Thiès</strong> représente l’Institut au niveau local et veille à garantir l’excellence académique et administrative des formations. Elle construit des partenariats stratégiques avec les acteurs de la santé et de l’enseignement, tout en offrant aux étudiants un environnement moderne, dynamique et adapté aux besoins du marché.',
    ],
  },
  team: [
    {
      name: 'M. Ibrahima COULIBALY',
      role: 'Directeur Général',
      bio: 'Économiste de la santé – Ingénieur en pédagogie',
      photo: img('2025-08-IUP-Sante-images-3-300x300.webp'),
    },
    {
      name: 'Pr. Papa NDIAYE',
      role: 'Directeur de la Formation Professionnelle (DFU)',
      bio: 'Ancien Interne des Hôpitaux de Dakar – Gynécologue accoucheur – Professeur titulaire de Santé Publique',
      photo: null,
    },
    {
      name: 'Mme Marième FALL',
      role: 'Directeur de la Formation Universitaire (DFP)',
      bio: 'Sage-femme cadre – Experte en management de la santé de la reproduction.',
      photo: null,
    },
    {
      name: 'M. Abdoulaye AMAR',
      role: 'Directeur Administratif & Financier',
      bio: 'Expert Juriste',
      photo: null,
    },
    {
      name: 'Mme Ndeye Magatte NIANG',
      role: 'Directrice IUP-Santé Thiès',
      bio: 'Infirmière cadre – Master en management de la santé',
      photo: null,
    },
  ],
};

export const DIRECTOR_WORD = {
  quote: '« Nous croyons fermement en l’excellence académique, en l’innovation pédagogique. »',
  greeting: 'Chers étudiants, chers partenaires,',
  left: [
    'Le Sénégal, avec un indice de 0,42, illustre cette réalité : un enfant né aujourd’hui n’atteindra que 42 % de son potentiel économique.',
    'Dans la conjoncture actuelle, il est universellement admis que le capital humain, alliant essentiellement de la santé et de l’éducation, constitue la véritable richesse des nations et le levier principal de leur développement.',
    'Pourtant, selon la Banque mondiale, l’Afrique subsaharienne enregistre l’indice de capital humain le plus faible au monde, avec une moyenne de 0,40 contre 0,57 au niveau mondial.',
    'Face à ce défi, l’atteinte des <strong>Objectifs de Développement Durable n°3 (Bonne santé et bien-être) et n°4 (Éducation de qualité)</strong> impose de renforcer les systèmes de santé par la formation de professionnels qualifiés, compétents et responsables.',
    'C’est précisément la mission de l’<strong>Institut Universitaire Professionnalisé de Santé (IUP-Santé)</strong>, né de la conviction que nul système de santé ne peut fonctionner sans ressources humaines disponibles, accessibles et de qualité.',
  ],
  commitment: 'Notre engagement repose sur une double exigence :',
  commitments: [
    '<strong>Académique</strong>, en offrant des formations de haut niveau, harmonisées avec les standards internationaux et les curricula de l’Organisation Ouest-Africaine de la Santé (OOAS) ;',
    '<strong>Sociétale</strong>, en dotant nos diplômés des compétences nécessaires pour améliorer l’accès, la qualité et l’efficacité des soins au bénéfice des populations.',
  ],
  handwritten:
    'Conscients des mutations rapides qui traversent le secteur de la santé, avec notamment les innovations technologiques, la transformation des pratiques et l’émergence de nouveaux besoins, nous avons fait le choix d’une pédagogie innovante et professionnalisante.',
  right: [
    'Nos étudiants évoluent dans un environnement d’apprentissage moderne, alliant rigueur scientifique, immersion clinique et ancrage communautaire, pour devenir des acteurs immédiatement opérationnels.',
    'Choisir l’IUP-Santé, c’est rejoindre un <strong>écosystème d’excellence</strong> où formation, recherche et innovation s’articulent pour bâtir la santé de demain.',
    'Ensemble, faisons de l’IUP-Santé un acteur majeur du développement humain et de la transformation durable de nos systèmes de santé.',
  ],
  closing: 'Alors n’attendez plus… Venez vite travaillez pour la santé !',
  // Chemin direct : « Signature-3 » désigne aussi une photo de formation dans la table des images.
  signature: '/images/iupsante/institut/signature-3.webp',
  signatureCaption: 'Economiste de la santé - Ingénieur en pédagogie.',
  photo: img('2025-09-IUP-Sante-images-2-1024x1024.webp'),
};

export const MISSION = {
  mission: {
    lead: 'L’Institut Universitaire Professionnel en Santé (IUP-Santé) s’est doté de la mission :',
    quote:
      '« Offrir des formations de qualité qui répondent aux besoins en matière de santé, avec des mesures qui soutiennent la réussite académique et l’insertion professionnelle des étudiants ».',
    image: img('2025-08-IUP-Sante-images-1-1-600x600.webp'),
  },
  vision: {
    lead: 'La vision de l’Institut Universitaire Professionnel en Santé (IUP-Santé) est :',
    quote:
      '« Être une référence mondiale dans la formation de professionnels d’élite, capables de relever les défis actuels et futurs du secteur de la santé. »',
    image: img('2025-08-IUP-Sante-images-4-600x600.webp'),
  },
  values: {
    title: 'Former des professionnels de la santé compétents, responsables et engagés.',
    lead: 'Les valeurs de l’Institut Universitaire Professionnel en Santé (IUP-Santé) sont :',
    items: [
      {
        name: 'Le professionnalisme',
        text: [
          'C’est la capacité et l’engagement à adopter le juste comportement dans le milieu de travail. Il se traduit par une série d’attitudes, d’aptitudes, de normes comportementales, de qualités et de valeurs auxquelles on s’attend dans les secteurs de la formation et de la santé.',
          'IUP-SANTE s’investit au quotidien, dans le respect des principes du professionnalisme, pour assurer pleinement son engagement envers la société et répondre à ses attentes.',
        ],
      },
      {
        name: 'La responsabilité',
        text: [
          'C’est la capacité et l’obligation de répondre et d’être garant de ses actes en vertu des lois, actes et règlements applicables.',
          'IUP-SANTE s’investit dans la recherche permanente de l’efficacité économique, sociale, sociale et environnementale de ses actions avec une conscience aigue de leurs impacts sur l’ensemble des parties prenantes et une volonté d’en rendre compte de manière transparente.',
        ],
      },
      {
        name: 'L’ouverture',
        text: [
          'C’est la capacité à se confronter volontairement ou involontairement à la diversité sous toutes ses formes, sans intention démagogique et avec une intelligence d’ouverture positive.',
          'IUP-SANTE s’engage en faveur des savoirs et compétences ouverts à l’innovation et la créativité, dans une dynamique partenariale et entrepreneuriale. Nous défendons également les principes de l’intégrité, de l’égalité, de la diversité culturelle et du respect des autres.',
        ],
      },
      {
        name: 'L’humanisme',
        text: [
          'C’est la capacité de placer la personne humaine et son épanouissement au-dessus de toutes les autres valeurs.',
          'IUP-SANTE manifeste une haute estime à l’égard de la personne humaine, sa culture, sa liberté et sa dignité. Nous cultivons partout l’altruisme, la bienveillance, la bienfaisance, l’amour et l’affection mutuels.',
        ],
      },
    ],
  },
};

// ─── Campus ───

export const CAMPUS = {
  intro:
    'Les campus de l’IUP-Santé sont de véritables lieux d’excellence où se conjuguent apprentissage, recherche et vie étudiante. Conçus pour répondre aux plus hauts standards académiques et professionnels, ils offrent aux étudiants un environnement moderne, sécurisé et propice à l’excellence.',
  ours: [
    'L’IUP-Santé dispose de deux campus modernes et parfaitement équipés, conçus pour offrir aux étudiants un cadre stimulant et adapté aux exigences académiques et professionnelles.',
    'Stratégiquement implantés à Dakar et à Thiès, nos campus favorisent la proximité avec les structures hospitalières et les acteurs de santé, garantissant ainsi une formation ancrée dans la réalité sanitaire nationale et internationale.',
  ],
  sites: [
    {
      name: 'Campus IUP-Santé Dakar',
      image: img('2025-09-campus-dkr-1024x614.webp'),
      text: [
        'Situé au cœur de la capitale, le campus de Dakar bénéficie d’un environnement dynamique, riche de diversité culturelle et d’opportunités professionnelles.',
        'Doté d’infrastructures pédagogiques modernes et de laboratoires spécialisés, il constitue un cadre privilégié pour les étudiants aspirant à l’excellence académique tout en s’ouvrant au monde professionnel.',
      ],
    },
    {
      name: 'Campus IUP-Santé Thiès',
      image: img('2025-09-campus-dkr-1024x614.webp'),
      text: [
        'Implanté dans une ville universitaire en pleine expansion, le campus de Thiès offre un cadre d’étude serein, sécurisé et propice à la réussite.',
        'Favorisant la proximité avec la communauté locale, il permet aux étudiants de participer activement à des projets de santé communautaire et constitue un véritable incubateur d’innovation et de compétences en sciences de la santé.',
      ],
    },
  ],
  life: [
    'La vie étudiante à l’IUP-Santé est pensée comme une expérience globale, alliant rigueur académique, épanouissement personnel et engagement communautaire. Originale, dynamique et cosmopolite, elle stimule l’intégration, la créativité et l’esprit d’initiative.',
    'Dans un environnement sécurisant et motivant, chaque étudiant dispose des conditions idéales pour réussir, obtenir un diplôme reconnu et accéder à de réelles opportunités professionnelles aux niveaux national, régional et international.',
  ],
  traits: [
    {
      name: 'Cosmopolite',
      image: img('2025-08-0J9A1299-1.webp'),
      text: 'Nos campus accueillent des étudiants issus de divers horizons culturels et géographiques, enrichissant ainsi l’expérience académique et favorisant le dialogue interculturel, l’ouverture d’esprit et le sentiment d’appartenance à une communauté internationale.',
    },
    {
      name: 'Originale',
      image: img('2025-07-0J9A1459.webp'),
      text: 'La vie étudiante à l’IUP-Santé se distingue par son caractère unique : une formation scientifique de qualité, enrichie par des activités culturelles, sociales et sportives qui contribuent à l’épanouissement global des étudiants.',
    },
    {
      name: 'Sécurisante',
      image: img('2025-08-IUP-Sante-images-_3_-e1755793559258.webp'),
      text: 'La sécurité des étudiants est une priorité absolue. Nos campus disposent d’un environnement serein et encadré, garantissant des conditions de vie et d’étude stables et rassurantes.',
    },
    {
      name: 'Motivante',
      image: img('2025-07-0J9A0766.webp'),
      text: 'Grâce à une pédagogie active, un accompagnement constant des enseignants et des partenariats solides, chaque étudiant est encouragé à donner le meilleur de lui-même et à atteindre ses objectifs.',
    },
    {
      name: 'Dynamique',
      image: img('2025-07-0J9A0995.webp'),
      text: 'La vie associative et les initiatives étudiantes sont au cœur du campus. Clubs, séminaires, conférences et actions communautaires rythment la vie universitaire, créant une atmosphère stimulante et collaborative.',
    },
    {
      name: 'Diplômante',
      image: img('2025-08-IUP-Sante-images-_7_-e1755793001913.webp'),
      text: 'Les formations de l’IUP-Santé sont professionnalisantes et débouchent sur des diplômes reconnus, gage d’insertion rapide dans le marché du travail et de mobilité régionale et internationale.',
    },
  ],
};

// ─── Recherche ───

export const RESEARCH_POLICY = {
  preamble:
    'L’Institut Universitaire Professionnel en Santé (IUP-Santé) place la recherche scientifique au cœur de sa mission de formation et d’innovation. Sa politique de recherche, fondée sur la qualité, l’éthique et l’impact, contribue à l’amélioration des systèmes de santé et au bien-être des populations.',
  theme:
    '« Développement et intégration des savoirs en santé pour l’amélioration des systèmes sanitaires, la qualité des soins et le bien-être des populations »',
  image: img('2025-07-0J9A0893-1-1024x683.webp'),
  image2: img('2025-07-0J9A0699-1024x683.webp'),
  sections: [
    {
      title: 'Objectifs Stratégiques',
      items: [
        'Renforcer les compétences des professionnels de santé via la recherche intégrée à la formation.',
        'Initier des projets innovants et appliqués répondant aux besoins locaux, régionaux et internationaux en pédagogie et santé.',
        'Diffuser et valoriser les savoirs pour soutenir les politiques, pratiques et innovations en santé publique et clinique.',
      ],
    },
    {
      title: 'Axes Prioritaires',
      items: [
        '<strong>Pédagogie et formation en santé</strong> : moderniser les méthodes d’enseignement et d’apprentissage.',
        '<strong>Recherche clinique et biomédicale</strong> : améliorer la qualité des soins et des pratiques professionnelles.',
        '<strong>Santé publique et systèmes de santé</strong> : renforcer les politiques et services sanitaires.',
        '<strong>Innovation et technologies</strong> : intégrer les nouvelles technologies pour améliorer la formation et la santé des populations.',
      ],
    },
    {
      title: 'Ethique & Gouvernace',
      items: [
        'Tous les projets respectent les normes éthiques nationales et internationales.',
        'Un Comité de Recherche supervise la planification, l’évaluation et la diffusion des projets.',
        'La transparence, l’intégrité scientifique et la responsabilité sociale guident toutes les activités de recherche.',
      ],
    },
    {
      title: 'Impact Attendu',
      items: [
        'Produire des connaissances utiles, innovantes et applicables.',
        'Renforcer les capacités régionales et internationales en sciences de la santé.',
        'Soutenir les décideurs par des données fiables et probantes.',
        'Contribuer au développement durable du secteur sanitaire et à l’amélioration du bien-être des populations.',
      ],
    },
  ],
};
