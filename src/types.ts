export type Page = 'overview' | 'story' | 'characters' | 'places' | 'timeline' | 'notes';

export type Role = 'protagoniste' | 'antagoniste' | 'secondaire' | 'mentor' | 'figurant';

export type RelationType =
  | 'alliance'
  | 'conflit'
  | 'amour'
  | 'famille'
  | 'rivalite'
  | 'mystere'
  | 'autre';

export type ChapterStatus = 'idee' | 'brouillon' | 'en-cours' | 'termine';

export type EventType = 'intrigue' | 'personnage' | 'revelation' | 'contexte' | 'souvenir';

export type NoteCategory = 'idee' | 'recherche' | 'personnage' | 'intrigue' | 'ambiance' | 'autre';

export type NoteColor = 'paper' | 'butter' | 'sage' | 'peach' | 'lilac' | 'sky';

export type CoverTheme = 'nuit' | 'aube' | 'automne' | 'emeraude' | 'prune';

export type PlaceType = 'ville' | 'batiment' | 'nature' | 'interieur' | 'autre';

export type MapTheme = 'cote' | 'campagne' | 'ville' | 'interieur' | 'parchemin';

export type PlaceLinkType = 'route' | 'proximite' | 'passage' | 'frontiere' | 'autre';

export interface Act {
  id: string;
  title: string;
  color: string;
}

export interface Chapter {
  id: string;
  actId: string;
  order: number;
  title: string;
  summary: string;
  status: ChapterStatus;
  tension: number;
  povId: string;
  characterIds: string[];
  location: string;
  /** Fiche lieu associée (facultative). */
  placeId: string;
  image: string;
  createdAt: number;
  updatedAt: number;
}

export interface Character {
  id: string;
  name: string;
  role: Role;
  tagline: string;
  age: string;
  description: string;
  motivation: string;
  secret: string;
  arc: string;
  traits: string[];
  image: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface Relation {
  id: string;
  fromId: string;
  toId: string;
  type: RelationType;
  label: string;
  strength: 1 | 2 | 3;
  createdAt: number;
}

export interface Place {
  id: string;
  name: string;
  type: PlaceType;
  tagline: string;
  description: string;
  ambiance: string;
  image: string;
  color: string;
  characterIds: string[];
  createdAt: number;
  updatedAt: number;
}

/** Emplacement d'un lieu sur une carte, en pourcentage (0 à 100). */
export interface PlacePin {
  placeId: string;
  x: number;
  y: number;
}

/** Une carte du récit : un fond, un nom et les lieux qui y sont placés. */
export interface StoryMap {
  id: string;
  name: string;
  description: string;
  theme: MapTheme;
  pins: PlacePin[];
  createdAt: number;
  updatedAt: number;
}

/** Lien entre deux lieux (route, passage, proximité…). */
export interface PlaceLink {
  id: string;
  fromId: string;
  toId: string;
  type: PlaceLinkType;
  label: string;
  createdAt: number;
}

export interface StoryEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  dateLabel: string;
  endDate: string;
  type: EventType;
  location: string;
  /** Fiche lieu associée (facultative). */
  placeId: string;
  chapterId: string;
  characterIds: string[];
  narrativePosition: number;
  image: string;
  createdAt: number;
  updatedAt: number;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  category: NoteCategory;
  color: NoteColor;
  pinned: boolean;
  linkedType: '' | 'chapter' | 'character';
  linkedId: string;
  createdAt: number;
  updatedAt: number;
}

export interface GraphPoint {
  x: number;
  y: number;
}

export interface Project {
  id: string;
  /** Version du format de données du projet (voir lib/migrations.ts). */
  schemaVersion?: number;
  title: string;
  genre: string;
  synopsis: string;
  coverTheme: CoverTheme;
  coverImage: string;
  createdAt: number;
  updatedAt: number;
  acts: Act[];
  chapters: Chapter[];
  characters: Character[];
  places: Place[];
  /** Cartes du récit (au moins une), avec les épingles des lieux. */
  maps: StoryMap[];
  /** Liens entre les lieux, affichés sur les cartes où les deux lieux sont placés. */
  placeLinks: PlaceLink[];
  relations: Relation[];
  events: StoryEvent[];
  notes: Note[];
  graph: Record<string, GraphPoint>;
}

export interface ProjectInput {
  title: string;
  genre: string;
  synopsis: string;
  coverTheme: CoverTheme;
  coverImage: string;
  template: 'canevas' | 'vierge';
}

export type CreateIntent = 'chapter' | 'character' | 'relation' | 'event' | 'note' | 'place' | null;
