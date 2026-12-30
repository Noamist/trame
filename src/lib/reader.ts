import type { Act, Chapter, Character, Note, Place, Project, StoryEvent } from '../types';
import { APP_VERSION, SCHEMA_VERSION, sanitizeProject } from './migrations.ts';
import { slugify } from './utils.ts';

/* -------------------------------------------------------------------------- */
/* Modèle du partage en lecture seule                                         */
/* -------------------------------------------------------------------------- */

export const READER_FORMAT = 'trame-reader';
/** Version 2 : un même contenu peut être verrouillé par plusieurs codes (entrées multiples). */
export const READER_VERSION = 2;
export const READER_HASH_PREFIX = '#lecture=';
export const READER_TOKEN_VERSION = '1';
export const READER_CONFIG_KEY = 'trame.reader-config.v1';
export const READER_UNLOCK_KEY = 'trame.reader.v1';

/**
 * Les images importées (data URLs) sont incluses par défaut dans le lien de
 * lecture, sous forme de copies allégées (voir lib/readerImages.ts) pour que le
 * lien reste court. Au-delà de cette longueur, on conseille de les retirer.
 * Le fichier de lecture, lui, conserve les images telles quelles.
 */
export const READER_LINK_WARN_LENGTH = 60_000;
/** Au-delà de cette longueur, les navigateurs ne peuvent plus ouvrir le lien. */
export const READER_LINK_MAX_LENGTH = 2_000_000;
/** Longueur visée pour le lien complet (images allégées comprises). */
export const READER_LINK_TARGET_LENGTH = 60_000;
/** Marge de sécurité (en caractères) gardée sous la longueur visée. */
export const READER_LINK_TARGET_MARGIN = 1_200;

export type ReaderCategory = 'overview' | 'story' | 'characters' | 'places' | 'timeline' | 'notes';
export type ReaderCardKind = 'scene' | 'character' | 'place' | 'event' | 'note';
export type ReaderFieldKind = ReaderCardKind | 'project';

export type ReaderTarget =
  | { type: 'category'; category: ReaderCategory }
  | { type: 'card'; kind: ReaderCardKind; id: string }
  | { type: 'field'; kind: ReaderFieldKind; id: string; field: string };

export interface ReaderCode {
  id: string;
  /** Code affiché (saisi par l'auteur ou généré). */
  value: string;
  /** Nom donné au code par l'auteur (facultatif). */
  label: string;
}

/**
 * Un verrou associe un contenu à un code. Plusieurs verrous peuvent viser le
 * même contenu avec des codes différents : le contenu s'ouvre dès que l'un de
 * ces codes est trouvé (ET entre les niveaux, OU entre les codes d'un niveau).
 */
export interface ReaderLock {
  target: ReaderTarget;
  codeId: string;
}

export interface ReaderShareConfig {
  codes: ReaderCode[];
  locks: ReaderLock[];
}

export interface ReaderPayload {
  format: typeof READER_FORMAT;
  version: number;
  appVersion: string;
  schemaVersion: number;
  sharedAt: string;
  project: Project;
  codes: ReaderCode[];
  locks: ReaderLock[];
}

/** Fichier de lecture importé, affiché en lecture seule sans modifier les projets locaux. */
export interface ReaderDocument {
  payload: ReaderPayload;
  fingerprint: string;
}

export const READER_CATEGORIES: Array<{ id: ReaderCategory; label: string }> = [
  { id: 'overview', label: 'Le projet' },
  { id: 'story', label: 'Trame narrative' },
  { id: 'characters', label: 'Personnages' },
  { id: 'places', label: 'Lieux' },
  { id: 'timeline', label: 'Chronologie' },
  { id: 'notes', label: 'Carnet de notes' },
];

export const READER_CARD_KINDS: Array<{ id: ReaderCardKind; label: string; plural: string }> = [
  { id: 'scene', label: 'Scène', plural: 'Scènes' },
  { id: 'character', label: 'Personnage', plural: 'Personnages' },
  { id: 'place', label: 'Lieu', plural: 'Lieux' },
  { id: 'event', label: 'Événement', plural: 'Événements' },
  { id: 'note', label: 'Note', plural: 'Notes' },
];

/** Champs d'une fiche que l'auteur peut verrouiller séparément. */
export const READER_FIELDS: Record<ReaderFieldKind, Array<{ field: string; label: string }>> = {
  project: [{ field: 'synopsis', label: 'Synopsis' }],
  scene: [{ field: 'summary', label: 'Résumé' }],
  character: [
    { field: 'description', label: 'Description' },
    { field: 'motivation', label: 'Motivation' },
    { field: 'secret', label: 'Secret' },
    { field: 'arc', label: 'Arc' },
  ],
  place: [
    { field: 'description', label: 'Description' },
    { field: 'ambiance', label: 'Ambiance' },
  ],
  event: [{ field: 'description', label: 'Description' }],
  note: [{ field: 'content', label: 'Contenu' }],
};

export function categoryForCardKind(kind: ReaderCardKind): ReaderCategory {
  switch (kind) {
    case 'scene':
      return 'story';
    case 'character':
      return 'characters';
    case 'place':
      return 'places';
    case 'event':
      return 'timeline';
    case 'note':
      return 'notes';
  }
}

export function targetKey(target: ReaderTarget): string {
  if (target.type === 'category') return `cat:${target.category}`;
  if (target.type === 'card') return `card:${target.kind}:${target.id}`;
  return `field:${target.kind}:${target.id}:${target.field}`;
}

/* -------------------------------------------------------------------------- */
/* Index du projet                                                           */
/* -------------------------------------------------------------------------- */

export interface ProjectIndex {
  actById: Map<string, Act>;
  chapterById: Map<string, Chapter>;
  characterById: Map<string, Character>;
  placeById: Map<string, Place>;
  eventById: Map<string, StoryEvent>;
  noteById: Map<string, Note>;
  chapters: Chapter[];
  characters: Character[];
  places: Place[];
  events: StoryEvent[];
  notes: Note[];
}

export function indexProject(project: Project): ProjectIndex {
  const chapters = [...project.chapters].sort((a, b) => a.order - b.order);
  const events = [...project.events].sort(
    (a, b) => a.date.localeCompare(b.date) || a.narrativePosition - b.narrativePosition,
  );
  const notes = [...project.notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  return {
    actById: new Map(project.acts.map((act) => [act.id, act])),
    chapterById: new Map(chapters.map((chapter) => [chapter.id, chapter])),
    characterById: new Map(project.characters.map((character) => [character.id, character])),
    placeById: new Map(project.places.map((place) => [place.id, place])),
    eventById: new Map(events.map((event) => [event.id, event])),
    noteById: new Map(notes.map((note) => [note.id, note])),
    chapters,
    characters: project.characters,
    places: project.places,
    events,
    notes,
  };
}

/* -------------------------------------------------------------------------- */
/* Validation des cibles de verrouillage                                      */
/* -------------------------------------------------------------------------- */

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCategory(value: unknown): value is ReaderCategory {
  return typeof value === 'string' && READER_CATEGORIES.some((category) => category.id === value);
}

function isCardKind(value: unknown): value is ReaderCardKind {
  return typeof value === 'string' && READER_CARD_KINDS.some((kind) => kind.id === value);
}

function isFieldKind(value: unknown): value is ReaderFieldKind {
  return value === 'project' || isCardKind(value);
}

function itemExists(index: ProjectIndex, kind: ReaderCardKind, id: string): boolean {
  switch (kind) {
    case 'scene':
      return index.chapterById.has(id);
    case 'character':
      return index.characterById.has(id);
    case 'place':
      return index.placeById.has(id);
    case 'event':
      return index.eventById.has(id);
    case 'note':
      return index.noteById.has(id);
  }
}

function readTarget(value: unknown, index: ProjectIndex): ReaderTarget | null {
  if (!isRecord(value)) return null;
  if (value.type === 'category' && isCategory(value.category)) {
    return { type: 'category', category: value.category };
  }
  if (value.type === 'card' && isCardKind(value.kind) && typeof value.id === 'string' && value.id) {
    return itemExists(index, value.kind, value.id) ? { type: 'card', kind: value.kind, id: value.id } : null;
  }
  if (
    value.type === 'field' &&
    isFieldKind(value.kind) &&
    typeof value.id === 'string' &&
    value.id &&
    typeof value.field === 'string' &&
    value.field
  ) {
    const fieldExists = READER_FIELDS[value.kind].some((field) => field.field === value.field);
    if (!fieldExists) return null;
    if (value.kind !== 'project' && !itemExists(index, value.kind, value.id)) return null;
    return { type: 'field', kind: value.kind, id: value.id, field: value.field };
  }
  return null;
}

export function isValidReaderTarget(index: ProjectIndex, value: unknown): value is ReaderTarget {
  return readTarget(value, index) !== null;
}

/* -------------------------------------------------------------------------- */
/* Codes                                                                      */
/* -------------------------------------------------------------------------- */

/** Forme de comparaison d'un code : majuscules, sans accents ni séparateurs. */
export function normalizeReaderCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Génère un code lisible du type « K7M-4PQ », sans caractères ambigus. */
export function generateReaderCode(existingValues: string[] = []): string {
  const taken = new Set(existingValues.map(normalizeReaderCode).filter(Boolean));
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    const chars = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
    const value = `${chars.slice(0, 3)}-${chars.slice(3)}`;
    if (!taken.has(normalizeReaderCode(value))) return value;
  }
  return `CODE-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

/* -------------------------------------------------------------------------- */
/* Configuration : nettoyage et lien avec les codes                           */
/* -------------------------------------------------------------------------- */

/**
 * Nettoie une configuration de verrouillage : codes valides et uniques,
 * verrous rattachés à un contenu existant et à un code connu. Un contenu peut
 * avoir plusieurs verrous (un par code) ; un même couple contenu + code n'est
 * gardé qu'une fois. Les codes sans contenu associé sont conservés.
 */
export function sanitizeReaderConfig(project: Project, raw: unknown): ReaderShareConfig {
  const index = indexProject(project);
  const source = isRecord(raw) ? raw : {};
  const rawCodes = Array.isArray(source.codes) ? source.codes : [];
  const rawLocks = Array.isArray(source.locks) ? source.locks : [];

  const codes: ReaderCode[] = [];
  const byId = new Map<string, ReaderCode>();
  const byNormalized = new Map<string, ReaderCode>();
  // Identifiant déclaré → identifiant du code conservé (fusion des doublons).
  const aliases = new Map<string, string>();

  for (const item of rawCodes) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const value = typeof item.value === 'string' ? item.value.trim() : '';
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    const normalized = normalizeReaderCode(value);
    if (!id || !normalized) continue;
    const sameValue = byNormalized.get(normalized);
    if (sameValue) {
      aliases.set(id, sameValue.id);
      continue;
    }
    const sameId = byId.get(id);
    if (sameId) {
      aliases.set(id, sameId.id);
      continue;
    }
    const code: ReaderCode = { id, value, label };
    codes.push(code);
    byId.set(id, code);
    byNormalized.set(normalized, code);
    aliases.set(id, id);
  }

  const locks: ReaderLock[] = [];
  const seenLocks = new Set<string>();
  for (const item of rawLocks) {
    if (!isRecord(item)) continue;
    const rawCodeId = typeof item.codeId === 'string' ? item.codeId : '';
    const codeId = aliases.get(rawCodeId);
    if (!codeId || !byId.has(codeId)) continue;
    const target = readTarget(item.target, index);
    if (!target) continue;
    const key = `${targetKey(target)}\u0000${codeId}`;
    if (seenLocks.has(key)) continue;
    seenLocks.add(key);
    locks.push({ target, codeId });
  }

  return { codes, locks };
}

/** Configuration prête pour le lien : nettoie puis retire les codes qui ne verrouillent rien. */
export function finalizeReaderConfig(project: Project, config: ReaderShareConfig): ReaderShareConfig {
  const clean = sanitizeReaderConfig(project, config);
  const used = new Set(clean.locks.map((lock) => lock.codeId));
  return { codes: clean.codes.filter((code) => used.has(code.id)), locks: clean.locks };
}

export function createReaderPayload(project: Project, config: ReaderShareConfig): ReaderPayload {
  const clean = finalizeReaderConfig(project, config);
  return {
    format: READER_FORMAT,
    version: READER_VERSION,
    appVersion: APP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    sharedAt: new Date().toISOString(),
    project: { ...project, schemaVersion: SCHEMA_VERSION },
    codes: clean.codes,
    locks: clean.locks,
  };
}

/* -------------------------------------------------------------------------- */
/* Images : estimation et retrait facultatif des images importées (data:)     */
/* -------------------------------------------------------------------------- */

function imageValues(project: Project): string[] {
  const values: string[] = [project.coverImage];
  project.chapters.forEach((chapter) => values.push(chapter.image));
  project.characters.forEach((character) => values.push(character.image));
  project.places.forEach((place) => values.push(place.image));
  project.events.forEach((event) => values.push(event.image));
  return values.filter(Boolean);
}

/** Taille totale (en caractères) des images importées dans le projet. */
export function embeddedImageSize(project: Project): number {
  return imageValues(project).reduce((sum, value) => sum + (value.startsWith('data:') ? value.length : 0), 0);
}

/** Nombre d'images importées (data URLs) dans le projet. */
export function embeddedImageCount(project: Project): number {
  return imageValues(project).filter((value) => value.startsWith('data:')).length;
}

/** Copie du projet sans les images importées ; les adresses d'images distantes sont conservées. */
export function stripEmbeddedImages(project: Project): Project {
  const strip = (value: string) => (value.startsWith('data:') ? '' : value);
  return {
    ...project,
    coverImage: strip(project.coverImage),
    chapters: project.chapters.map((chapter) => ({ ...chapter, image: strip(chapter.image) })),
    characters: project.characters.map((character) => ({ ...character, image: strip(character.image) })),
    places: project.places.map((place) => ({ ...place, image: strip(place.image) })),
    events: project.events.map((event) => ({ ...event, image: strip(event.image) })),
  };
}

/* -------------------------------------------------------------------------- */
/* Accès : contenu visible ou verrouillé selon les codes trouvés              */
/* -------------------------------------------------------------------------- */

export interface ReaderAccess {
  isCategoryLocked(category: ReaderCategory): boolean;
  isCardLocked(kind: ReaderCardKind, id: string): boolean;
  isFieldLocked(kind: ReaderFieldKind, id: string, field: string): boolean;
}

export function createReaderAccess(locks: ReaderLock[], unlockedCodeIds: Iterable<string>): ReaderAccess {
  const unlocked = new Set(unlockedCodeIds);
  // Codes associés à chaque contenu : un seul code trouvé suffit à l'ouvrir.
  const codesByTarget = new Map<string, string[]>();
  for (const lock of locks) {
    const key = targetKey(lock.target);
    const codeIds = codesByTarget.get(key);
    if (codeIds) codeIds.push(lock.codeId);
    else codesByTarget.set(key, [lock.codeId]);
  }
  const lockedKeys = new Set<string>();
  for (const [key, codeIds] of codesByTarget) {
    if (!codeIds.some((codeId) => unlocked.has(codeId))) lockedKeys.add(key);
  }

  const isCategoryLocked = (category: ReaderCategory): boolean =>
    lockedKeys.has(targetKey({ type: 'category', category }));

  const isCardLocked = (kind: ReaderCardKind, id: string): boolean =>
    isCategoryLocked(categoryForCardKind(kind)) || lockedKeys.has(targetKey({ type: 'card', kind, id }));

  const isFieldLocked = (kind: ReaderFieldKind, id: string, field: string): boolean => {
    if (kind === 'project') {
      return isCategoryLocked('overview') || lockedKeys.has(targetKey({ type: 'field', kind, id, field }));
    }
    return isCardLocked(kind, id) || lockedKeys.has(targetKey({ type: 'field', kind, id, field }));
  };

  return { isCategoryLocked, isCardLocked, isFieldLocked };
}

function isTargetLocked(access: ReaderAccess, target: ReaderTarget): boolean {
  if (target.type === 'category') return access.isCategoryLocked(target.category);
  if (target.type === 'card') return access.isCardLocked(target.kind, target.id);
  return access.isFieldLocked(target.kind, target.id, target.field);
}

/** Vrai s'il reste au moins un contenu verrouillé (un code manquant sur un niveau). */
export function hasLockedTargets(locks: ReaderLock[], access: ReaderAccess): boolean {
  return locks.some((lock) => isTargetLocked(access, lock.target));
}

export interface ReaderCount {
  visible: number;
  total: number;
  locked: number;
}

export function readerCounts(index: ProjectIndex, access: ReaderAccess): Record<ReaderCardKind, ReaderCount> {
  const count = (kind: ReaderCardKind, items: Array<{ id: string }>): ReaderCount => {
    const total = items.length;
    const visible = items.filter((item) => !access.isCardLocked(kind, item.id)).length;
    return { visible, total, locked: total - visible };
  };
  return {
    scene: count('scene', index.chapters),
    character: count('character', index.characters),
    place: count('place', index.places),
    event: count('event', index.events),
    note: count('note', index.notes),
  };
}

/* -------------------------------------------------------------------------- */
/* Description lisible des contenus débloqués                                 */
/* -------------------------------------------------------------------------- */

const CATEGORY_DESCRIPTIONS: Record<ReaderCategory, string> = {
  overview: 'La vue d’ensemble du projet',
  story: 'La trame narrative',
  characters: 'Les personnages',
  places: 'Les lieux',
  timeline: 'La chronologie',
  notes: 'Le carnet de notes',
};

export function describeReaderTarget(payload: ReaderPayload, target: ReaderTarget): string {
  const index = indexProject(payload.project);
  if (target.type === 'category') return CATEGORY_DESCRIPTIONS[target.category];

  if (target.type === 'card') {
    switch (target.kind) {
      case 'scene': {
        const chapter = index.chapterById.get(target.id);
        return chapter ? `Scène ${String(chapter.order).padStart(2, '0')} · ${chapter.title}` : 'Une scène';
      }
      case 'character':
        return `Personnage · ${index.characterById.get(target.id)?.name ?? 'sans nom'}`;
      case 'place':
        return `Lieu · ${index.placeById.get(target.id)?.name ?? 'sans nom'}`;
      case 'event':
        return `Événement · ${index.eventById.get(target.id)?.title ?? 'sans titre'}`;
      case 'note':
        return `Note · ${index.noteById.get(target.id)?.title ?? 'sans titre'}`;
    }
  }

  const fieldDef = READER_FIELDS[target.kind].find((item) => item.field === target.field);
  const fieldLabel = fieldDef?.label ?? 'Contenu';
  if (target.kind === 'project') return `${fieldLabel} du projet`;
  if (target.kind === 'scene') {
    const chapter = index.chapterById.get(target.id);
    return `${chapter ? `Scène ${String(chapter.order).padStart(2, '0')}` : 'Scène'} · ${fieldLabel}`;
  }
  if (target.kind === 'character') {
    const character = index.characterById.get(target.id);
    return `${character?.name ?? 'Personnage'} · ${fieldLabel}`;
  }
  if (target.kind === 'place') {
    const place = index.placeById.get(target.id);
    return `${place?.name ?? 'Lieu'} · ${fieldLabel}`;
  }
  if (target.kind === 'event') {
    const event = index.eventById.get(target.id);
    return `${event?.title ?? 'Événement'} · ${fieldLabel}`;
  }
  const note = index.noteById.get(target.id);
  return `${note?.title ?? 'Note'} · ${fieldLabel}`;
}

/**
 * Liste des contenus qu'un code donné révèle en plus des codes déjà trouvés
 * (`unlockedCodeIds`). Un contenu déjà visible par un autre code, ou encore
 * masqué par un verrou parent, n'est pas annoncé.
 */
export function describeUnlockedTargets(
  payload: ReaderPayload,
  codeId: string,
  unlockedCodeIds: Iterable<string> = [],
): string[] {
  const before = createReaderAccess(payload.locks, unlockedCodeIds);
  const nextUnlocked = new Set(unlockedCodeIds);
  nextUnlocked.add(codeId);
  const after = createReaderAccess(payload.locks, nextUnlocked);
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const lock of payload.locks) {
    if (lock.codeId !== codeId) continue;
    const key = targetKey(lock.target);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isTargetLocked(before, lock.target) || isTargetLocked(after, lock.target)) continue;
    labels.push(describeReaderTarget(payload, lock.target));
  }
  return labels;
}

/* -------------------------------------------------------------------------- */
/* Encodage du lien : JSON → deflate-raw → base64url                          */
/* -------------------------------------------------------------------------- */

function toBase64Url(bytes: Uint8Array<ArrayBufferLike>): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('INVALID_BASE64URL');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const MAX_READER_BYTES = 32 * 1024 * 1024;

type ByteStream = ReadableWritablePair<Uint8Array, Uint8Array>;

async function pipeBytes(
  bytes: Uint8Array<ArrayBuffer>,
  transform: ByteStream,
  maxBytes?: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;
    total += value.byteLength;
    if (maxBytes !== undefined && total > maxBytes) {
      await reader.cancel();
      throw new Error('READER_TOO_LARGE');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Produit le jeton placé après `#lecture=` dans le lien. */
export async function encodeReaderPayload(payload: ReaderPayload): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let flag: 'z' | 'r' = 'r';
  let body: Uint8Array<ArrayBuffer> = bytes;
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new CompressionStream('deflate-raw') as unknown as ByteStream;
      body = await pipeBytes(bytes, stream);
      flag = 'z';
    } catch {
      flag = 'r';
      body = bytes;
    }
  }
  return `${READER_TOKEN_VERSION}${flag}${toBase64Url(body)}`;
}

export function parseReaderHash(hash: string): string | null {
  if (!hash.startsWith(READER_HASH_PREFIX)) return null;
  const raw = hash.slice(READER_HASH_PREFIX.length).split('&')[0] ?? '';
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Construit l'adresse complète du lecteur à partir de l'adresse de l'application. */
export function buildReaderUrl(token: string, baseHref: string): string {
  const url = new URL(baseHref);
  url.hash = `lecture=${token}`;
  return url.toString();
}

/** Lit et valide le contenu d'un lien de lecture. */
export function parseReaderPayload(parsed: unknown): ReaderPayload {
  const invalid = () => new Error('Ce lien de lecture ne contient pas de projet Trame lisible.');
  if (!isRecord(parsed) || parsed.format !== READER_FORMAT) throw invalid();
  const version = typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? Math.floor(parsed.version) : NaN;
  if (!Number.isFinite(version) || version < 1) throw invalid();

  const projectRaw = parsed.project;
  if (!isRecord(projectRaw)) throw invalid();
  const declaredProjectVersion =
    typeof projectRaw.schemaVersion === 'number' && Number.isFinite(projectRaw.schemaVersion)
      ? Math.floor(projectRaw.schemaVersion)
      : typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
        ? Math.floor(parsed.schemaVersion)
        : SCHEMA_VERSION;
  const project = sanitizeProject(projectRaw, Math.max(1, declaredProjectVersion));
  if (!project) throw invalid();

  const config = finalizeReaderConfig(project, {
    codes: Array.isArray(parsed.codes) ? parsed.codes : [],
    locks: Array.isArray(parsed.locks) ? parsed.locks : [],
  });

  return {
    format: READER_FORMAT,
    version,
    appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : '',
    schemaVersion: project.schemaVersion ?? SCHEMA_VERSION,
    sharedAt: typeof parsed.sharedAt === 'string' ? parsed.sharedAt : '',
    project,
    codes: config.codes,
    locks: config.locks,
  };
}

/* -------------------------------------------------------------------------- */
/* Fichier de lecture : le même colis que le lien, échangé en fichier .json    */
/* -------------------------------------------------------------------------- */

/** Vrai si la donnée vient d'un fichier de lecture (et non d'un export de projet). */
export function isReaderFilePayload(parsed: unknown): boolean {
  return isRecord(parsed) && parsed.format === READER_FORMAT;
}

/** Nom proposé pour le fichier de lecture téléchargé. */
export function readerFileName(title: string): string {
  return `trame-lecture-${slugify(title)}.json`;
}

/** Décode un jeton de lien de lecture (compatible avec les liens sans compression). */
export async function decodeReaderPayload(token: string): Promise<ReaderPayload> {
  const clean = token.trim();
  if (clean.length < 3 || clean[0] !== READER_TOKEN_VERSION) {
    throw new Error('Ce lien de lecture est incomplet ou abîmé.');
  }
  const flag = clean[1];
  if (flag !== 'z' && flag !== 'r') {
    throw new Error('Ce lien de lecture est incomplet ou abîmé.');
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64Url(clean.slice(2));
  } catch {
    throw new Error('Ce lien de lecture est incomplet ou abîmé.');
  }
  if (flag === 'z') {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Ce navigateur ne peut pas ouvrir ce lien de lecture.');
    }
    try {
      const stream = new DecompressionStream('deflate-raw') as unknown as ByteStream;
      bytes = await pipeBytes(bytes, stream, MAX_READER_BYTES);
    } catch (error) {
      throw new Error(
        error instanceof Error && error.message === 'READER_TOO_LARGE'
          ? 'Ce lien de lecture est trop volumineux.'
          : 'Ce lien de lecture est incomplet ou abîmé.',
      );
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Ce lien de lecture est incomplet ou abîmé.');
  }
  return parseReaderPayload(parsed);
}

/** Empreinte courte d'un jeton, pour mémoriser les codes trouvés par le lecteur. */
export function fingerprintToken(token: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16).padStart(8, '0')}-${token.length.toString(36)}`;
}

/* -------------------------------------------------------------------------- */
/* Stockage local (configuration de l'auteur, codes trouvés par le lecteur)   */
/* -------------------------------------------------------------------------- */

function readStorageObject(key: string): RawRecord | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorageObject(key: string, value: RawRecord): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Stockage indisponible ou plein : le partage reste utilisable. */
  }
}

export function loadReaderShareConfig(project: Project): ReaderShareConfig {
  const all = readStorageObject(READER_CONFIG_KEY);
  return sanitizeReaderConfig(project, all ? all[project.id] : null);
}

export function saveReaderShareConfig(projectId: string, config: ReaderShareConfig): void {
  const all = readStorageObject(READER_CONFIG_KEY) ?? {};
  writeStorageObject(READER_CONFIG_KEY, { ...all, [projectId]: config });
}

export function loadReaderUnlocks(fingerprint: string): string[] {
  const all = readStorageObject(READER_UNLOCK_KEY);
  const list = all ? all[fingerprint] : null;
  return Array.isArray(list) ? list.filter((value): value is string => typeof value === 'string') : [];
}

export function saveReaderUnlocks(fingerprint: string, codeIds: string[]): void {
  const all = readStorageObject(READER_UNLOCK_KEY) ?? {};
  const next: RawRecord = { ...all };
  if (codeIds.length === 0) delete next[fingerprint];
  else next[fingerprint] = codeIds;
  writeStorageObject(READER_UNLOCK_KEY, next);
}
