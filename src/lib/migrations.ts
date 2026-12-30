import type {
  Act,
  Chapter,
  Character,
  MapTheme,
  Note,
  Place,
  PlaceLink,
  PlaceLinkType,
  PlacePin,
  Project,
  Relation,
  StoryEvent,
  StoryMap,
} from '../types';
import {
  ACT_COLORS,
  COVER_THEMES,
  EVENT_TYPES,
  GENRES,
  MAP_THEMES,
  NOTE_CATEGORIES,
  NOTE_COLORS,
  PLACE_COLORS,
  PLACE_LINK_TYPES,
  PLACE_TYPES,
  RELATION_TYPES,
  ROLES,
  STATUSES,
} from './constants.ts';
import {
  PLACE_POSITION_SLOTS,
  autoLayoutPositions,
  createStoryMap,
  normalizePlaceName,
  slugify,
  uid,
} from './utils.ts';
import { EXPORT_SECTION_ORDER, type ExportSection } from './exportSections.ts';

/* -------------------------------------------------------------------------- */
/* Versions et formats                                                        */
/* -------------------------------------------------------------------------- */

/** Version du logiciel, inscrite dans chaque export. */
export const APP_VERSION = '1.8.0';

/**
 * Version du format de données.
 * 1 — version initiale (actes, scènes, personnages, liens, événements, notes).
 * 2 — ajout des lieux (fiches + liens vers les scènes et les événements).
 * 3 — cartes multiples (épingles des lieux par carte) et liens entre lieux.
 *
 * Pour faire évoluer le format : incrémenter SCHEMA_VERSION, ajouter une étape
 * dans MIGRATIONS (version N → N+1) et compléter sanitizeProject. Ne jamais
 * modifier une étape déjà publiée : les anciens exports doivent rester lisibles.
 */
export const SCHEMA_VERSION = 3;

/** Clé de stockage local. Le nom reste « v1 » pour retrouver les sauvegardes existantes. */
export const STORAGE_KEY = 'trame.workspace.v1';

export const EXPORT_FORMAT = 'trame-project';

/** Noms des éléments référencés par les liens, pour un export partiel. */
export interface ExportRefs {
  characters: Record<string, string>;
  places: Record<string, string>;
  chapters: Record<string, string>;
}

export interface ExportEnvelope {
  format: typeof EXPORT_FORMAT;
  /** Version du format de données (SCHEMA_VERSION au moment de l'export). */
  version: number;
  /** Version du logiciel qui a produit l'export. */
  appVersion: string;
  exportedAt: string;
  /** Absent pour un export complet ; liste des éléments d'un export partiel. */
  sections?: ExportSection[];
  /** Noms des personnages, lieux et scènes cités par les liens (export partiel). */
  refs?: ExportRefs;
  project: Project;
}

export interface ImportOutcome {
  project: Project;
  /** Version détectée dans le fichier importé. */
  sourceVersion: number;
  /** Version d'origine si le fichier a été mis à niveau, sinon null. */
  migratedFrom: number | null;
  /** Vrai si le fichier vient d'une version plus récente du logiciel. */
  future: boolean;
}

export interface LoadedWorkspace {
  projects: Project[];
  activeProjectId: string | null;
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asTimestamp(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Borne une abscisse d'épingle (en pourcentage) entre 4 et 96. */
function toPinX(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.min(96, Math.max(4, value)) * 100) / 100
    : fallback;
}

/** Borne une ordonnée d'épingle (en pourcentage) entre 6 et 94. */
function toPinY(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.min(94, Math.max(6, value)) * 100) / 100
    : fallback;
}

function readVersion(value: unknown): number | null {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(num) || num < 1) return null;
  return Math.floor(num);
}

/* -------------------------------------------------------------------------- */
/* Étapes de migration (une fonction pure par version)                        */
/* -------------------------------------------------------------------------- */

type Migration = (raw: RawRecord) => RawRecord;

function migrateV1ToV2(raw: RawRecord): RawRecord {
  const chaptersRaw = Array.isArray(raw.chapters) ? raw.chapters.filter(isRecord) : [];
  const eventsRaw = Array.isArray(raw.events) ? raw.events.filter(isRecord) : [];
  const existingPlaces = Array.isArray(raw.places) ? raw.places : [];

  // Les projets v1 n'avaient pas de fiches lieux : on les crée à partir des
  // lieux saisis à la main dans les scènes et les événements.
  const places: RawRecord[] = existingPlaces.filter(isRecord).map((place) => ({ ...place }));
  const idByName = new Map<string, string>();
  places.forEach((place, index) => {
    const key = normalizePlaceName(asString(place.name));
    if (key && typeof place.id === 'string' && place.id) idByName.set(key, place.id);
    else if (key) {
      const id = `lieu-${slugify(key)}-${index + 1}`;
      place.id = id;
      idByName.set(key, id);
    }
  });

  const now = Date.now();
  const stamps = { createdAt: now, updatedAt: now };
  const ensurePlace = (rawName: unknown, characterIds: string[]): string => {
    const display = asString(rawName).trim();
    const key = normalizePlaceName(display);
    if (!key) return '';
    const existingId = idByName.get(key);
    if (existingId) {
      const existing = places.find((place) => place.id === existingId);
      if (existing && Array.isArray(existing.characterIds)) {
        const merged = new Set([...existing.characterIds.filter((id): id is string => typeof id === 'string'), ...characterIds]);
        existing.characterIds = [...merged];
      }
      return existingId;
    }
    const index = places.length;
    const idBase = `lieu-${slugify(key).slice(0, 32) || 'lieu'}`;
    let id = idBase;
    let suffix = 2;
    while (places.some((place) => place.id === id)) {
      id = `${idBase}-${suffix}`;
      suffix += 1;
    }
    const slot = PLACE_POSITION_SLOTS[index % PLACE_POSITION_SLOTS.length];
    places.push({
      id,
      name: display,
      type: 'autre',
      tagline: '',
      description: '',
      ambiance: '',
      image: '',
      color: PLACE_COLORS[index % PLACE_COLORS.length],
      x: slot.x,
      y: slot.y,
      characterIds: [...new Set(characterIds)],
      ...stamps,
    });
    idByName.set(key, id);
    return id;
  };

  const chapters = chaptersRaw.map((chapter) => {
    const characterIds = Array.isArray(chapter.characterIds)
      ? chapter.characterIds.filter((id): id is string => typeof id === 'string')
      : [];
    const placeId =
      typeof chapter.placeId === 'string' && chapter.placeId
        ? chapter.placeId
        : ensurePlace(chapter.location, characterIds);
    return { ...chapter, placeId };
  });

  const events = eventsRaw.map((event) => {
    const characterIds = Array.isArray(event.characterIds)
      ? event.characterIds.filter((id): id is string => typeof id === 'string')
      : [];
    const placeId =
      typeof event.placeId === 'string' && event.placeId
        ? event.placeId
        : ensurePlace(event.location, characterIds);
    return { ...event, placeId };
  });

  return { ...raw, places, chapters, events };
}

/**
 * v2 → v3 : les positions x/y de chaque lieu deviennent les épingles d'une
 * carte par défaut « Carte du récit », et les liens entre lieux sont créés vides.
 */
function migrateV2ToV3(raw: RawRecord): RawRecord {
  const placesRaw = Array.isArray(raw.places) ? raw.places.filter(isRecord) : [];
  const pins: PlacePin[] = [];
  placesRaw.forEach((place, index) => {
    const placeId = asString(place.id);
    if (!placeId || pins.some((pin) => pin.placeId === placeId)) return;
    const slot = PLACE_POSITION_SLOTS[index % PLACE_POSITION_SLOTS.length];
    pins.push({
      placeId,
      x: toPinX(place.x, slot.x),
      y: toPinY(place.y, slot.y),
    });
  });
  const existingMaps = Array.isArray(raw.maps) ? raw.maps.filter(isRecord) : [];
  const maps = existingMaps.length > 0
    ? existingMaps
    : [{ ...createStoryMap({ name: 'Carte du récit', description: '', theme: 'cote', pins }) }];
  const placeLinks = Array.isArray(raw.placeLinks) ? raw.placeLinks : [];
  return { ...raw, maps, placeLinks };
}

/** Migrations indexées par version de départ : MIGRATIONS[1] transforme la v1 en v2. */
const MIGRATIONS: Record<number, Migration> = {
  1: migrateV1ToV2,
  2: migrateV2ToV3,
};

/** Applique les étapes manquantes jusqu'à la version courante. */
export function applyMigrations(raw: RawRecord, fromVersion: number): RawRecord {
  let current = raw;
  let version = Number.isFinite(fromVersion) && fromVersion >= 1 ? Math.floor(fromVersion) : 1;
  while (version < SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (step) current = step(current);
    version += 1;
  }
  return current;
}

/* -------------------------------------------------------------------------- */
/* Normalisation (le filet de sécurité de toutes les versions)                */
/* -------------------------------------------------------------------------- */

function defaultActs(): Act[] {
  return [
    { id: uid('acte'), title: 'Acte I — Les débuts', color: ACT_COLORS[0] },
    { id: uid('acte'), title: 'Acte II — Les épreuves', color: ACT_COLORS[1] },
    { id: uid('acte'), title: 'Acte III — La résolution', color: ACT_COLORS[2] },
  ];
}

/**
 * Transforme n'importe quelle donnée (stockage local, export ancien, export
 * plus récent ou fichier abîmé) en un projet valide et complet.
 */
export function sanitizeProject(rawInput: unknown, sourceVersion = SCHEMA_VERSION): Project | null {
  if (!isRecord(rawInput)) return null;
  const raw = applyMigrations(rawInput, sourceVersion);
  const title = asString(raw.title).trim();
  if (!title) return null;
  const now = Date.now();

  const actsRaw = Array.isArray(raw.acts) ? raw.acts : [];
  const acts: Act[] = actsRaw
    .filter(isRecord)
    .map((a, i) => ({
      id: asString(a.id) || uid('acte'),
      title: asString(a.title).trim() || `Acte ${i + 1}`,
      color: asString(a.color) || ACT_COLORS[i % ACT_COLORS.length],
    }));
  if (acts.length === 0) acts.push(...defaultActs());
  const actIds = new Set(acts.map((a) => a.id));

  const characters: Character[] = (Array.isArray(raw.characters) ? raw.characters : [])
    .filter(isRecord)
    .map((c) => ({
      id: asString(c.id) || uid('perso'),
      name: asString(c.name).trim() || 'Personnage sans nom',
      role: typeof c.role === 'string' && c.role in ROLES ? (c.role as Character['role']) : 'secondaire',
      tagline: asString(c.tagline),
      age: asString(c.age),
      description: asString(c.description),
      motivation: asString(c.motivation),
      secret: asString(c.secret),
      arc: asString(c.arc),
      traits: Array.isArray(c.traits) ? c.traits.filter((t): t is string => typeof t === 'string') : [],
      image: asString(c.image),
      color: asString(c.color) || '#B84A2B',
      createdAt: asTimestamp(c.createdAt, now),
      updatedAt: asTimestamp(c.updatedAt, now),
    }));
  const charIds = new Set(characters.map((c) => c.id));

  const rawPlaces = (Array.isArray(raw.places) ? raw.places : []).filter(isRecord);
  // Positions héritées des sauvegardes v2 (x/y sur chaque lieu), utilisées
  // seulement si une carte ou une épingle arrive sans coordonnées valides.
  const legacyPositions = new Map<string, { x: number; y: number }>();
  rawPlaces.forEach((p, i) => {
    const id = asString(p.id);
    if (!id || legacyPositions.has(id)) return;
    const slot = PLACE_POSITION_SLOTS[i % PLACE_POSITION_SLOTS.length];
    legacyPositions.set(id, { x: toPinX(p.x, slot.x), y: toPinY(p.y, slot.y) });
  });

  const places: Place[] = rawPlaces.map((p, i) => ({
    id: asString(p.id) || uid('lieu'),
    name: asString(p.name).trim() || 'Lieu sans nom',
    type: typeof p.type === 'string' && p.type in PLACE_TYPES ? (p.type as Place['type']) : 'autre',
    tagline: asString(p.tagline),
    description: asString(p.description),
    ambiance: asString(p.ambiance),
    image: asString(p.image),
    color: asString(p.color) || PLACE_COLORS[i % PLACE_COLORS.length],
    characterIds: Array.isArray(p.characterIds)
      ? p.characterIds.filter((id): id is string => typeof id === 'string' && charIds.has(id))
      : [],
    createdAt: asTimestamp(p.createdAt, now),
    updatedAt: asTimestamp(p.updatedAt, now),
  }));
  const placeIds = new Set(places.map((p) => p.id));

  // Cartes du récit : au moins une, avec des épingles propres (lieu existant,
  // une seule épingle par lieu, coordonnées bornées).
  const cleanPins = (pinsInput: unknown): PlacePin[] => {
    const seen = new Set<string>();
    const result: PlacePin[] = [];
    (Array.isArray(pinsInput) ? pinsInput : []).filter(isRecord).forEach((pin) => {
      const placeId = asString(pin.placeId);
      if (!placeId || !placeIds.has(placeId) || seen.has(placeId)) return;
      seen.add(placeId);
      const slot = PLACE_POSITION_SLOTS[result.length % PLACE_POSITION_SLOTS.length];
      const legacy = legacyPositions.get(placeId);
      result.push({
        placeId,
        x: toPinX(pin.x, legacy?.x ?? slot.x),
        y: toPinY(pin.y, legacy?.y ?? slot.y),
      });
    });
    return result;
  };
  const mapIds = new Set<string>();
  const maps: StoryMap[] = (Array.isArray(raw.maps) ? raw.maps : [])
    .filter(isRecord)
    .map((m) => {
      let mapId = asString(m.id) || uid('carte');
      if (mapIds.has(mapId)) mapId = uid('carte');
      mapIds.add(mapId);
      return {
        id: mapId,
        name: asString(m.name).trim() || 'Carte sans nom',
        description: asString(m.description),
        theme: typeof m.theme === 'string' && m.theme in MAP_THEMES ? (m.theme as MapTheme) : 'cote',
        pins: cleanPins(m.pins),
        createdAt: asTimestamp(m.createdAt, now),
        updatedAt: asTimestamp(m.updatedAt, now),
      };
    });
  if (maps.length === 0) {
    // Sauvegarde sans carte exploitable : on reconstitue la carte par défaut
    // avec tous les lieux (positions héritées si elles existent, sinon en grille).
    const pins: PlacePin[] = [];
    places.forEach((place) => {
      const legacy = legacyPositions.get(place.id);
      const slot = PLACE_POSITION_SLOTS[pins.length % PLACE_POSITION_SLOTS.length];
      pins.push({ placeId: place.id, x: legacy?.x ?? slot.x, y: legacy?.y ?? slot.y });
    });
    const base = createStoryMap();
    maps.push({ ...base, name: 'Carte du récit', theme: 'cote', pins });
  }

  // Liens entre lieux : lieux existants et différents, une seule paire par lieux.
  const placeLinks: PlaceLink[] = [];
  const seenPairs = new Set<string>();
  const seenLinkIds = new Set<string>();
  (Array.isArray(raw.placeLinks) ? raw.placeLinks : []).filter(isRecord).forEach((l, i) => {
    const fromId = asString(l.fromId);
    const toId = asString(l.toId);
    if (!fromId || !toId || fromId === toId || !placeIds.has(fromId) || !placeIds.has(toId)) return;
    const pair = fromId < toId ? `${fromId}|${toId}` : `${toId}|${fromId}`;
    if (seenPairs.has(pair)) return;
    seenPairs.add(pair);
    let id = asString(l.id) || uid('liend');
    if (seenLinkIds.has(id)) id = uid('liend');
    seenLinkIds.add(id);
    placeLinks.push({
      id,
      fromId,
      toId,
      type: typeof l.type === 'string' && l.type in PLACE_LINK_TYPES ? (l.type as PlaceLinkType) : 'autre',
      label: asString(l.label).trim(),
      createdAt: asTimestamp(l.createdAt, now - i),
    });
  });

  const chapters: Chapter[] = (Array.isArray(raw.chapters) ? raw.chapters : [])
    .filter(isRecord)
    .map((c, i) => ({
      id: asString(c.id) || uid('scene'),
      actId: typeof c.actId === 'string' && actIds.has(c.actId) ? c.actId : acts[0].id,
      order: typeof c.order === 'number' && Number.isFinite(c.order) ? c.order : i + 1,
      title: asString(c.title).trim() || 'Scène sans titre',
      summary: asString(c.summary),
      status: typeof c.status === 'string' && c.status in STATUSES ? (c.status as Chapter['status']) : 'idee',
      tension: typeof c.tension === 'number' && Number.isFinite(c.tension) ? Math.min(5, Math.max(1, Math.round(c.tension))) : 3,
      povId: typeof c.povId === 'string' && charIds.has(c.povId) ? c.povId : '',
      characterIds: Array.isArray(c.characterIds)
        ? c.characterIds.filter((id): id is string => typeof id === 'string' && charIds.has(id))
        : [],
      location: asString(c.location),
      placeId: typeof c.placeId === 'string' && placeIds.has(c.placeId) ? c.placeId : '',
      image: asString(c.image),
      createdAt: asTimestamp(c.createdAt, now),
      updatedAt: asTimestamp(c.updatedAt, now),
    }));
  chapters.sort((a, b) => a.order - b.order);
  chapters.forEach((c, i) => {
    c.order = i + 1;
  });

  const chapterIds = new Set(chapters.map((c) => c.id));
  const relations: Relation[] = (Array.isArray(raw.relations) ? raw.relations : [])
    .filter(isRecord)
    .map((r, i) => ({
      id: asString(r.id) || uid('lien'),
      fromId: asString(r.fromId),
      toId: asString(r.toId),
      type: typeof r.type === 'string' && r.type in RELATION_TYPES ? (r.type as Relation['type']) : 'autre',
      label: asString(r.label),
      strength: (r.strength === 1 || r.strength === 2 || r.strength === 3 ? r.strength : 2) as Relation['strength'],
      createdAt: asTimestamp(r.createdAt, now - i),
    }))
    .filter((r) => r.fromId !== r.toId && charIds.has(r.fromId) && charIds.has(r.toId));

  const events: StoryEvent[] = (Array.isArray(raw.events) ? raw.events : [])
    .filter(isRecord)
    .map((e, i) => ({
      id: asString(e.id) || uid('evt'),
      title: asString(e.title).trim() || 'Événement sans titre',
      description: asString(e.description),
      date: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : '2000-01-01',
      dateLabel: asString(e.dateLabel),
      endDate: typeof e.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.endDate) ? e.endDate : '',
      type: typeof e.type === 'string' && e.type in EVENT_TYPES ? (e.type as StoryEvent['type']) : 'intrigue',
      location: asString(e.location),
      placeId: typeof e.placeId === 'string' && placeIds.has(e.placeId) ? e.placeId : '',
      chapterId: typeof e.chapterId === 'string' && chapterIds.has(e.chapterId) ? e.chapterId : '',
      characterIds: Array.isArray(e.characterIds)
        ? e.characterIds.filter((id): id is string => typeof id === 'string' && charIds.has(id))
        : [],
      narrativePosition: typeof e.narrativePosition === 'number' && Number.isFinite(e.narrativePosition) ? e.narrativePosition : i + 1,
      image: asString(e.image),
      createdAt: asTimestamp(e.createdAt, now),
      updatedAt: asTimestamp(e.updatedAt, now),
    }));
  // Normalise narrative order to 1..N
  events.sort((a, b) => a.narrativePosition - b.narrativePosition || a.date.localeCompare(b.date));
  events.forEach((e, i) => {
    e.narrativePosition = i + 1;
  });

  const notes: Note[] = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter(isRecord)
    .map((n) => ({
      id: asString(n.id) || uid('note'),
      title: asString(n.title).trim() || 'Note sans titre',
      content: asString(n.content),
      category: typeof n.category === 'string' && n.category in NOTE_CATEGORIES ? (n.category as Note['category']) : 'idee',
      color: typeof n.color === 'string' && n.color in NOTE_COLORS ? (n.color as Note['color']) : 'paper',
      pinned: Boolean(n.pinned),
      linkedType:
        (n.linkedType === 'chapter' && chapterIds.has(String(n.linkedId))) ||
        (n.linkedType === 'character' && charIds.has(String(n.linkedId)))
          ? (n.linkedType as Note['linkedType'])
          : '',
      linkedId: asString(n.linkedId),
      createdAt: asTimestamp(n.createdAt, now),
      updatedAt: asTimestamp(n.updatedAt, now),
    }));
  notes.forEach((n) => {
    if (n.linkedType === 'chapter' && !chapterIds.has(n.linkedId)) {
      n.linkedType = '';
      n.linkedId = '';
    }
    if (n.linkedType === 'character' && !charIds.has(n.linkedId)) {
      n.linkedType = '';
      n.linkedId = '';
    }
  });

  const fallback = autoLayoutPositions(characters.length);
  const graph: Project['graph'] = {};
  characters.forEach((c, i) => {
    const rawGraph = isRecord(raw.graph) ? raw.graph : {};
    const entry = rawGraph[c.id];
    if (isRecord(entry) && typeof entry.x === 'number' && typeof entry.y === 'number') {
      graph[c.id] = { x: entry.x, y: entry.y };
    } else if (fallback[i]) {
      graph[c.id] = fallback[i];
    }
  });

  const genre = asString(raw.genre).trim() ? (raw.genre as string) : GENRES[0];

  return {
    id: asString(raw.id) || uid('projet'),
    schemaVersion: SCHEMA_VERSION,
    title,
    genre,
    synopsis: asString(raw.synopsis),
    coverTheme: typeof raw.coverTheme === 'string' && raw.coverTheme in COVER_THEMES ? (raw.coverTheme as Project['coverTheme']) : 'nuit',
    coverImage: asString(raw.coverImage),
    createdAt: asTimestamp(raw.createdAt, now),
    updatedAt: asTimestamp(raw.updatedAt, now),
    acts,
    chapters,
    characters,
    places,
    maps,
    placeLinks,
    relations,
    events,
    notes,
    graph,
  };
}

/* -------------------------------------------------------------------------- */
/* Export, import et stockage local                                           */
/* -------------------------------------------------------------------------- */

/** Construit le contenu d'un export de projet, toujours dans la version courante. */
export function createExportPayload(project: Project): ExportEnvelope {
  return {
    format: EXPORT_FORMAT,
    version: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    project: { ...project, schemaVersion: SCHEMA_VERSION },
  };
}

/**
 * Construit un export partiel : seuls les éléments cochés sont repris, avec
 * leurs liens bruts et les noms de référence (`refs`) pour les rattacher à
 * l'import. Si toutes les sections sont cochées, l'export est complet.
 */
export function createPartialExportPayload(project: Project, sections: ExportSection[]): ExportEnvelope {
  const wanted = new Set(
    sections.filter((section): section is ExportSection =>
      (EXPORT_SECTION_ORDER as readonly string[]).includes(section),
    ),
  );
  const ordered = EXPORT_SECTION_ORDER.filter((section) => wanted.has(section));
  if (ordered.length === 0) throw new Error('Choisissez au moins un élément à exporter.');
  if (ordered.length === EXPORT_SECTION_ORDER.length) return createExportPayload(project);

  const include = new Set(ordered);
  const partial: Project = {
    ...project,
    schemaVersion: SCHEMA_VERSION,
    acts: include.has('story') ? project.acts : [],
    chapters: include.has('story') ? project.chapters : [],
    characters: include.has('characters') ? project.characters : [],
    relations: [],
    graph: {},
    places: include.has('places') ? project.places : [],
    maps: [],
    placeLinks: [],
    events: include.has('timeline') ? project.events : [],
    notes: include.has('notes') ? project.notes : [],
  };
  const refs: ExportRefs = {
    characters: Object.fromEntries(project.characters.map((character) => [character.id, character.name])),
    places: Object.fromEntries(project.places.map((place) => [place.id, place.name])),
    chapters: Object.fromEntries(project.chapters.map((chapter) => [chapter.id, chapter.title])),
  };
  return {
    format: EXPORT_FORMAT,
    version: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    sections: ordered,
    refs,
    project: partial,
  };
}

/**
 * Lit un fichier importé : export Trame (toutes versions), ancien export sans
 * en-tête, ou projet brut. Lève une erreur lisible si rien n'est exploitable.
 */
export function parseImportPayload(parsed: unknown): ImportOutcome {
  let candidate: unknown = parsed;
  let declaredVersion: number | null = null;

  if (isRecord(parsed)) {
    const format = parsed.format;
    const hasProject = isRecord(parsed.project);
    if (hasProject && (format === undefined || format === null || (typeof format === 'string' && format.startsWith('trame')))) {
      candidate = parsed.project;
      declaredVersion = readVersion(parsed.version);
    }
  }

  if (!isRecord(candidate)) {
    throw new Error('Ce fichier ne contient pas de projet Trame lisible.');
  }

  const ownVersion = readVersion(candidate.schemaVersion);
  // La version la plus récente déclarée par le fichier fait foi.
  const sourceVersion = Math.max(declaredVersion ?? 1, ownVersion ?? 1);
  const project = sanitizeProject(candidate, sourceVersion);
  if (!project) throw new Error('Ce fichier ne contient pas de projet Trame lisible.');

  return {
    project,
    sourceVersion,
    migratedFrom: sourceVersion < SCHEMA_VERSION ? sourceVersion : null,
    future: sourceVersion > SCHEMA_VERSION,
  };
}

/** Relit le stockage local, quelle que soit la version qui l'a écrit. Renvoie null si inutilisable. */
export function restoreWorkspace(parsed: unknown): LoadedWorkspace | null {
  if (!isRecord(parsed) || !Array.isArray(parsed.projects)) return null;
  const envelopeVersion = readVersion(parsed.version) ?? 1;
  const projects = parsed.projects
    .map((item) => {
      if (!isRecord(item)) return null;
      const itemVersion = readVersion(item.schemaVersion) ?? envelopeVersion;
      return sanitizeProject(item, itemVersion);
    })
    .filter((item): item is Project => item !== null);
  const wantedId = typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : null;
  const active = projects.find((p) => p.id === wantedId) ?? projects[0] ?? null;
  return { projects, activeProjectId: active?.id ?? null };
}

/** Contenu à écrire dans le stockage local, toujours dans la version courante. */
export function serializeWorkspace(projects: Project[], activeProjectId: string | null) {
  return {
    version: SCHEMA_VERSION,
    appVersion: APP_VERSION,
    savedAt: new Date().toISOString(),
    projects,
    activeProjectId,
  };
}
