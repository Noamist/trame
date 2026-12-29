import type {
  ChapterStatus,
  CoverTheme,
  EventType,
  MapTheme,
  NoteCategory,
  NoteColor,
  PlaceLinkType,
  PlaceType,
  RelationType,
  Role,
} from '../types';

export interface Meta {
  label: string;
  color: string;
  bg: string;
  description?: string;
}

export const ROLES: Record<Role, Meta> = {
  protagoniste: {
    label: 'Protagoniste',
    color: '#B84A2B',
    bg: '#F7E3DA',
    description: 'Porte le récit et prend les décisions décisives.',
  },
  antagoniste: {
    label: 'Antagoniste',
    color: '#6E3F63',
    bg: '#F0E3EC',
    description: 'S’oppose au désir du protagoniste.',
  },
  secondaire: {
    label: 'Secondaire',
    color: '#2E6658',
    bg: '#E1EFE9',
    description: 'Fait avancer l’intrigue ou éclaire le héros.',
  },
  mentor: {
    label: 'Mentor',
    color: '#96671D',
    bg: '#F6ECD8',
    description: 'Guide, transmet un savoir ou un secret.',
  },
  figurant: {
    label: 'Figurant',
    color: '#53687A',
    bg: '#E5ECF1',
    description: 'Complète le monde sans porter l’intrigue.',
  },
};

export const RELATION_TYPES: Record<RelationType, Meta> = {
  alliance: {
    label: 'Alliance',
    color: '#2E7D64',
    bg: '#E3F2EB',
    description: 'Ils avancent dans la même direction.',
  },
  conflit: {
    label: 'Conflit',
    color: '#C24C32',
    bg: '#FAE5DE',
    description: 'Une opposition ouverte les dresse l’un contre l’autre.',
  },
  amour: {
    label: 'Amour',
    color: '#C15A7C',
    bg: '#F9E4EC',
    description: 'Un lien amoureux ou une attirance forte.',
  },
  famille: {
    label: 'Famille',
    color: '#A97522',
    bg: '#F8EDD9',
    description: 'Un lien de sang ou d’adoption.',
  },
  rivalite: {
    label: 'Rivalité',
    color: '#7D4C8C',
    bg: '#EFE5F3',
    description: 'Une compétition ou une jalousie tenace.',
  },
  mystere: {
    label: 'Secret',
    color: '#3B6488',
    bg: '#E4EDF6',
    description: 'Un non-dit, une dette ou une vérité cachée.',
  },
  autre: {
    label: 'Autre',
    color: '#7A756B',
    bg: '#EFEBE3',
    description: 'Un lien qui sort du cadre.',
  },
};

export const STATUSES: Record<ChapterStatus, Meta> = {
  idee: { label: 'Idée', color: '#776F62', bg: '#EFEAE0' },
  brouillon: { label: 'Brouillon', color: '#95631F', bg: '#F6EAD5' },
  'en-cours': { label: 'En cours', color: '#2D607F', bg: '#E2EEF5' },
  termine: { label: 'Terminé', color: '#2F7258', bg: '#E1F0E7' },
};

export const STATUS_ORDER: ChapterStatus[] = ['idee', 'brouillon', 'en-cours', 'termine'];

export const EVENT_TYPES: Record<EventType, Meta> = {
  intrigue: { label: 'Intrigue', color: '#C4512F', bg: '#F8E5DD' },
  personnage: { label: 'Personnage', color: '#2E6B5C', bg: '#E2EFEA' },
  revelation: { label: 'Révélation', color: '#9B6A1D', bg: '#F7EDD8' },
  contexte: { label: 'Contexte', color: '#476A88', bg: '#E5EEF5' },
  souvenir: { label: 'Souvenir', color: '#7B4B7E', bg: '#F0E5F2' },
};

export const NOTE_CATEGORIES: Record<NoteCategory, Meta> = {
  idee: { label: 'Idée', color: '#9B6A1D', bg: '#F7EDD8' },
  recherche: { label: 'Recherche', color: '#3E6685', bg: '#E5EEF5' },
  personnage: { label: 'Personnage', color: '#2E6B5C', bg: '#E2EFEA' },
  intrigue: { label: 'Intrigue', color: '#C4512F', bg: '#F8E5DD' },
  ambiance: { label: 'Ambiance', color: '#7B4B7E', bg: '#F0E5F2' },
  autre: { label: 'Divers', color: '#776F62', bg: '#EFEAE0' },
};

export const NOTE_COLORS: Record<NoteColor, { label: string; bg: string; border: string; accent: string }> = {
  paper: { label: 'Ivoire', bg: '#FFFDF8', border: '#E7E0D2', accent: '#8D8475' },
  butter: { label: 'Miel', bg: '#FBF1D8', border: '#EDDDB4', accent: '#A77820' },
  sage: { label: 'Sauge', bg: '#E8F0E6', border: '#CFDFCC', accent: '#3E7357' },
  peach: { label: 'Pêche', bg: '#FBE7DC', border: '#F1CDBD', accent: '#BC5738' },
  lilac: { label: 'Lilas', bg: '#EFE7F4', border: '#DDCDE7', accent: '#754C82' },
  sky: { label: 'Ciel', bg: '#E6EFF6', border: '#CCDDEB', accent: '#3D6888' },
};

export const NOTE_COLOR_ORDER: NoteColor[] = ['paper', 'butter', 'sage', 'peach', 'lilac', 'sky'];

export const PLACE_TYPES: Record<PlaceType, Meta> = {
  ville: {
    label: 'Ville ou village',
    color: '#3B6488',
    bg: '#E4EDF6',
    description: 'Une cité, un bourg ou un quartier qui donne son cadre au récit.',
  },
  batiment: {
    label: 'Bâtiment',
    color: '#B0562F',
    bg: '#F8E5DA',
    description: 'Une maison, un phare, une gare, un lieu construit par les hommes.',
  },
  nature: {
    label: 'Nature et paysage',
    color: '#2E6B5C',
    bg: '#E2EFEA',
    description: 'Une forêt, une côte, une jetée ou un bord de mer.',
  },
  interieur: {
    label: 'Intérieur',
    color: '#7B4B7E',
    bg: '#F0E5F2',
    description: 'Une pièce, un atelier, un lieu intime où les scènes se resserrent.',
  },
  autre: {
    label: 'Autre',
    color: '#776F62',
    bg: '#EFEAE0',
    description: 'Un lieu qui sort du cadre.',
  },
};

export const PLACE_TYPE_ORDER: PlaceType[] = ['ville', 'batiment', 'nature', 'interieur', 'autre'];

export const PLACE_COLORS = ['#3B6488', '#B0562F', '#2E6B5C', '#7B4B7E', '#96671D', '#A34E6B'];

export const PLACE_LINK_TYPES: Record<PlaceLinkType, Meta> = {
  route: {
    label: 'Route',
    color: '#B0742F',
    bg: '#F7EBD8',
    description: 'Un chemin, une route ou une traversée qui relie les deux lieux.',
  },
  proximite: {
    label: 'À proximité',
    color: '#2E7D64',
    bg: '#E3F2EB',
    description: 'Les deux lieux sont proches, voisins ou se font face.',
  },
  passage: {
    label: 'Passage',
    color: '#7D4C8C',
    bg: '#EFE5F3',
    description: 'Un passage discret, un raccourci ou un souterrain.',
  },
  frontiere: {
    label: 'Séparation',
    color: '#C24C32',
    bg: '#FAE5DE',
    description: 'Une frontière, un obstacle ou une limite entre les deux lieux.',
  },
  autre: {
    label: 'Autre lien',
    color: '#6E685D',
    bg: '#EFEBE3',
    description: 'Un lien qui sort du cadre.',
  },
};

export const PLACE_LINK_TYPE_ORDER: PlaceLinkType[] = ['route', 'proximite', 'passage', 'frontiere', 'autre'];

export const MAP_THEMES: Record<MapTheme, { label: string; description: string; accent: string }> = {
  cote: {
    label: 'Côte et mer',
    description: 'Falaises, port, jetées et horizon marin.',
    accent: '#3B6488',
  },
  campagne: {
    label: 'Campagne',
    description: 'Champs, forêts, rivière et petits chemins.',
    accent: '#2E6B5C',
  },
  ville: {
    label: 'Ville',
    description: 'Rues, quartiers, places et bâtiments.',
    accent: '#B0562F',
  },
  interieur: {
    label: 'Intérieur',
    description: 'Plan d’un bâtiment : pièces, couloirs et portes.',
    accent: '#7B4B7E',
  },
  parchemin: {
    label: 'Parchemin',
    description: 'Fond neutre et quadrillé, à composer librement.',
    accent: '#96671D',
  },
};

export const MAP_THEME_ORDER: MapTheme[] = ['cote', 'campagne', 'ville', 'interieur', 'parchemin'];

export const COVER_THEMES: Record<
  CoverTheme,
  { label: string; sky: [string, string, string]; sea: [string, string]; land: string; orb: string; accent: string; dark: boolean }
> = {
  nuit: {
    label: 'Nuit marine',
    sky: ['#0D2027', '#284B4E', '#C36D47'],
    sea: ['#173A3D', '#0A1D21'],
    land: '#081618',
    orb: '#F4D6A2',
    accent: '#EF8B58',
    dark: true,
  },
  aube: {
    label: 'Aube dorée',
    sky: ['#F7D9BB', '#EDA47C', '#B75B57'],
    sea: ['#9A776B', '#5F4B4B'],
    land: '#352D30',
    orb: '#FFF2D8',
    accent: '#7A403A',
    dark: false,
  },
  automne: {
    label: 'Automne',
    sky: ['#F2DEC3', '#D99164', '#8F4A38'],
    sea: ['#6C4A3E', '#3B2B28'],
    land: '#2A1F1D',
    orb: '#FFE6B8',
    accent: '#8F3E2C',
    dark: false,
  },
  emeraude: {
    label: 'Émeraude',
    sky: ['#C9DDD2', '#6E9B8D', '#2D5B52'],
    sea: ['#386A60', '#173A35'],
    land: '#0F2B27',
    orb: '#F8F0D6',
    accent: '#1E5349',
    dark: false,
  },
  prune: {
    label: 'Prune',
    sky: ['#241A35', '#573A68', '#B7687A'],
    sea: ['#3F2A50', '#1B1227'],
    land: '#130D1C',
    orb: '#F7DCB8',
    accent: '#F1B58A',
    dark: true,
  },
};

export const COVER_THEME_ORDER: CoverTheme[] = ['nuit', 'aube', 'automne', 'emeraude', 'prune'];

export const ACT_COLORS = ['#C4512F', '#2E6B5C', '#B4822E', '#6D4A7A', '#3F6285', '#A34E6B'];

export const CHARACTER_COLORS = ['#B84A2B', '#2E6658', '#96671D', '#6E3F63', '#3B6488', '#A34E6B'];

export const GENRES = [
  'Roman littéraire',
  'Policier & mystère',
  'Fantasy',
  'Science-fiction',
  'Romance',
  'Roman historique',
  'Thriller',
  'Contemporain',
  'Autre',
];

export const STRENGTH_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Discret',
  2: 'Marqué',
  3: 'Fort',
};
