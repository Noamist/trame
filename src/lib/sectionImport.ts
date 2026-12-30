import type { Act, Chapter, Character, Note, Place, Project, StoryEvent } from '../types.ts';
import { EXPORT_SECTION_ORDER, type ExportSection } from './exportSections.ts';
import { parseImportPayload } from './migrations.ts';
import {
  createStoryMap,
  normalizePlaceName,
  suggestMapPinPosition,
  suggestNodePosition,
  uid,
} from './utils.ts';

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function unique(values: Array<string | undefined>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value))));
}

/** Clé de comparaison des noms et des titres (accents, casse et ponctuation ignorés). */
function nameKey(value: string): string {
  return normalizePlaceName(value);
}

export interface SourcePlace extends Place {
  link: { characterNames: string[] };
}

export interface SourceChapter extends Chapter {
  link: { povName: string; characterNames: string[]; placeName: string };
}

export interface SourceEvent extends StoryEvent {
  link: { characterNames: string[]; placeName: string; chapterTitle: string };
}

export interface SourceNote extends Note {
  link: { characterName: string; chapterTitle: string };
}

/** Éléments lisibles dans un export Trame, prêts à être ajoutés à un projet. */
export interface SectionImportSource {
  title: string;
  /** Sections présentes dans le fichier (et non vides). */
  available: Record<ExportSection, boolean>;
  /** Nombre d'éléments par section, pour l'aperçu. */
  counts: Record<ExportSection, number>;
  characters: Character[];
  places: SourcePlace[];
  acts: Act[];
  chapters: SourceChapter[];
  events: SourceEvent[];
  notes: SourceNote[];
}

export type SectionImportSelection = Record<ExportSection, boolean>;

export interface SectionImportResult {
  charactersAdded: number;
  charactersSkipped: number;
  placesAdded: number;
  placesSkipped: number;
  chaptersAdded: number;
  chaptersSkipped: number;
  actsAdded: number;
  eventsAdded: number;
  eventsSkipped: number;
  notesAdded: number;
  notesSkipped: number;
  firstCharacterId: string | null;
  firstPlaceId: string | null;
  firstChapterId: string | null;
}

export const EMPTY_SECTION_IMPORT_RESULT: SectionImportResult = {
  charactersAdded: 0,
  charactersSkipped: 0,
  placesAdded: 0,
  placesSkipped: 0,
  chaptersAdded: 0,
  chaptersSkipped: 0,
  actsAdded: 0,
  eventsAdded: 0,
  eventsSkipped: 0,
  notesAdded: 0,
  notesSkipped: 0,
  firstCharacterId: null,
  firstPlaceId: null,
  firstChapterId: null,
};

interface EnvelopeMeta {
  declaredSections: ExportSection[] | null;
  refs: { characters: Record<string, string>; places: Record<string, string>; chapters: Record<string, string> };
  candidate: unknown;
}

function readEnvelopeMeta(parsed: unknown): EnvelopeMeta {
  let candidate: unknown = parsed;
  let declaredSections: ExportSection[] | null = null;
  const refs: EnvelopeMeta['refs'] = { characters: {}, places: {}, chapters: {} };
  if (isRecord(parsed)) {
    const format = parsed.format;
    const hasProject = isRecord(parsed.project);
    if (
      hasProject &&
      (format === undefined || format === null || (typeof format === 'string' && format.startsWith('trame')))
    ) {
      candidate = parsed.project;
      if (Array.isArray(parsed.sections)) {
        const declared = new Set<ExportSection>();
        parsed.sections.forEach((value) => {
          if (typeof value === 'string' && (EXPORT_SECTION_ORDER as readonly string[]).includes(value)) {
            declared.add(value as ExportSection);
          }
        });
        declaredSections = EXPORT_SECTION_ORDER.filter((section) => declared.has(section));
      }
      const rawRefs = parsed.refs;
      if (isRecord(rawRefs)) {
        (['characters', 'places', 'chapters'] as const).forEach((kind) => {
          const raw = rawRefs[kind];
          if (!isRecord(raw)) return;
          Object.entries(raw).forEach(([id, name]) => {
            if (id && typeof name === 'string' && name.trim()) refs[kind][id] = name;
          });
        });
      }
    }
  }
  return { declaredSections, refs, candidate };
}

function rawArrayById(candidate: unknown, key: string): Map<string, RawRecord> {
  const map = new Map<string, RawRecord>();
  if (isRecord(candidate) && Array.isArray(candidate[key])) {
    (candidate[key] as unknown[]).forEach((item) => {
      if (!isRecord(item)) return;
      const id = asString(item.id);
      if (id && !map.has(id)) map.set(id, item);
    });
  }
  return map;
}

function rawIds(raw: RawRecord | undefined, field: string, fallback: string[]): string[] {
  if (raw && Array.isArray(raw[field])) {
    return (raw[field] as unknown[]).filter((value): value is string => typeof value === 'string' && value.length > 0);
  }
  return fallback;
}

function rawId(raw: RawRecord | undefined, field: string, fallback: string): string {
  if (raw && typeof raw[field] === 'string') return raw[field] as string;
  return fallback;
}

/**
 * Lit un export Trame complet ou partiel. Les fichiers partiels portent la
 * liste `sections` et les noms de référence (`refs`) qui permettent de
 * rattacher les liens (personnages, lieux, scènes) par leur nom.
 */
export function parseSectionImportPayload(parsed: unknown): SectionImportSource {
  if (isRecord(parsed) && parsed.format === 'trame-reader') {
    throw new Error(
      'Ce fichier est un fichier de lecture. Importez plutôt l’export du projet pour reprendre ses éléments.',
    );
  }
  const outcome = parseImportPayload(parsed);
  const project = outcome.project;
  const { declaredSections, refs, candidate } = readEnvelopeMeta(parsed);
  const partial = declaredSections !== null;

  const charNameById = new Map(project.characters.map((character) => [character.id, character.name]));
  const placeNameById = new Map(project.places.map((place) => [place.id, place.name]));
  const chapterTitleById = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));

  const rawPlaces = rawArrayById(candidate, 'places');
  const rawChapters = rawArrayById(candidate, 'chapters');
  const rawEvents = rawArrayById(candidate, 'events');
  const rawNotes = rawArrayById(candidate, 'notes');

  const characterName = (id: string) => charNameById.get(id) ?? refs.characters[id] ?? '';
  const placeName = (id: string) => placeNameById.get(id) ?? refs.places[id] ?? '';
  const chapterTitle = (id: string) => chapterTitleById.get(id) ?? refs.chapters[id] ?? '';

  const places: SourcePlace[] = project.places.map((place) => {
    const raw = rawPlaces.get(place.id);
    const ids = rawIds(raw, 'characterIds', place.characterIds);
    return { ...place, link: { characterNames: unique(ids.map(characterName)) } };
  });

  const chapters: SourceChapter[] = project.chapters.map((chapter) => {
    const raw = rawChapters.get(chapter.id);
    const povSource = rawId(raw, 'povId', chapter.povId);
    const placeSource = rawId(raw, 'placeId', chapter.placeId);
    const ids = rawIds(raw, 'characterIds', chapter.characterIds);
    return {
      ...chapter,
      link: {
        povName: povSource ? characterName(povSource) : '',
        characterNames: unique(ids.map(characterName)),
        placeName: placeSource ? placeName(placeSource) : '',
      },
    };
  });

  const events: SourceEvent[] = project.events.map((event) => {
    const raw = rawEvents.get(event.id);
    const placeSource = rawId(raw, 'placeId', event.placeId);
    const chapterSource = rawId(raw, 'chapterId', event.chapterId);
    const ids = rawIds(raw, 'characterIds', event.characterIds);
    return {
      ...event,
      link: {
        characterNames: unique(ids.map(characterName)),
        placeName: placeSource ? placeName(placeSource) : '',
        chapterTitle: chapterSource ? chapterTitle(chapterSource) : '',
      },
    };
  });

  const notes: SourceNote[] = project.notes.map((note) => {
    const raw = rawNotes.get(note.id);
    const linkedType = raw && typeof raw.linkedType === 'string' ? raw.linkedType : note.linkedType;
    const linkedId = rawId(raw, 'linkedId', note.linkedId);
    let link: SourceNote['link'] = { characterName: '', chapterTitle: '' };
    if (linkedType === 'character' && linkedId) {
      link = { characterName: characterName(linkedId), chapterTitle: '' };
    } else if (linkedType === 'chapter' && linkedId) {
      link = { characterName: '', chapterTitle: chapterTitle(linkedId) };
    }
    return { ...note, link };
  });

  const counts: Record<ExportSection, number> = {
    story: project.chapters.length,
    characters: project.characters.length,
    places: project.places.length,
    timeline: project.events.length,
    notes: project.notes.length,
  };
  const available = {} as Record<ExportSection, boolean>;
  EXPORT_SECTION_ORDER.forEach((section) => {
    available[section] = (partial ? declaredSections!.includes(section) : true) && counts[section] > 0;
  });
  if (!EXPORT_SECTION_ORDER.some((section) => available[section])) {
    throw new Error('Ce fichier ne contient aucun élément à importer.');
  }

  return {
    title: project.title,
    available,
    counts,
    characters: project.characters,
    places,
    acts: project.acts,
    chapters,
    events,
    notes,
  };
}

/** Variante texte (contenu d'un fichier .json). */
export function parseSectionImportText(text: string): SectionImportSource {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas un export Trame valide.');
  }
  return parseSectionImportPayload(parsed);
}

/**
 * Ajoute au projet les éléments cochés, sans toucher au reste. Les doublons
 * (même nom pour les fiches et les lieux, même titre pour les scènes, les
 * événements et les notes) sont ignorés. Les liens sont rattachés par nom aux
 * personnages, lieux et scènes du projet, y compris ceux importés en même temps.
 */
export function mergeSectionsIntoProject(
  project: Project,
  source: SectionImportSource,
  selection: SectionImportSelection,
  targetMapId?: string | null,
): { project: Project; result: SectionImportResult } {
  const now = Date.now();
  const result: SectionImportResult = { ...EMPTY_SECTION_IMPORT_RESULT };
  const characters = [...project.characters];
  const places = [...project.places];
  const acts = [...project.acts];
  const chapters = [...project.chapters];
  const events = [...project.events];
  const notes = [...project.notes];
  let maps = project.maps;
  const graph = { ...project.graph };
  let changed = false;

  const characterIdByName = new Map<string, string>();
  project.characters.forEach((character) => {
    const key = nameKey(character.name);
    if (key && !characterIdByName.has(key)) characterIdByName.set(key, character.id);
  });
  const placeIdByName = new Map<string, string>();
  project.places.forEach((place) => {
    const key = nameKey(place.name);
    if (key && !placeIdByName.has(key)) placeIdByName.set(key, place.id);
  });
  const usedCharacterIds = new Set(project.characters.map((character) => character.id));
  const usedPlaceIds = new Set(project.places.map((place) => place.id));

  /* ----- Personnages ----- */
  if (selection.characters) {
    source.characters.forEach((character) => {
      const key = nameKey(character.name);
      if (!key) return;
      if (characterIdByName.has(key)) {
        result.charactersSkipped += 1;
        return;
      }
      let id = uid('perso');
      while (usedCharacterIds.has(id)) id = uid('perso');
      usedCharacterIds.add(id);
      const imported: Character = {
        ...character,
        id,
        traits: [...character.traits],
        updatedAt: now,
      };
      characters.push(imported);
      characterIdByName.set(key, id);
      graph[id] = suggestNodePosition(Object.values(graph));
      result.charactersAdded += 1;
      changed = true;
      if (!result.firstCharacterId) result.firstCharacterId = id;
    });
  }

  /* ----- Lieux ----- */
  const pinsToAdd: string[] = [];
  if (selection.places) {
    source.places.forEach((place) => {
      const key = nameKey(place.name);
      if (!key) return;
      if (placeIdByName.has(key)) {
        result.placesSkipped += 1;
        return;
      }
      let id = uid('lieu');
      while (usedPlaceIds.has(id)) id = uid('lieu');
      usedPlaceIds.add(id);
      const characterIds = unique(place.link.characterNames.map((name) => characterIdByName.get(nameKey(name))));
      const { link: _link, ...placeData } = place;
      const imported: Place = {
        ...placeData,
        id,
        characterIds,
        updatedAt: now,
      };
      places.push(imported);
      placeIdByName.set(key, id);
      pinsToAdd.push(id);
      result.placesAdded += 1;
      changed = true;
      if (!result.firstPlaceId) result.firstPlaceId = id;
    });
  }

  /* ----- Trame narrative : actes et scènes ----- */
  const actIdByTitle = new Map<string, string>();
  acts.forEach((act) => {
    const key = nameKey(act.title);
    if (key && !actIdByTitle.has(key)) actIdByTitle.set(key, act.id);
  });
  const chapterIdByTitle = new Map<string, string>();
  chapters.forEach((chapter) => {
    const key = nameKey(chapter.title);
    if (key && !chapterIdByTitle.has(key)) chapterIdByTitle.set(key, chapter.id);
  });
  if (selection.story) {
    const usedActIds = new Set(acts.map((act) => act.id));
    const usedChapterIds = new Set(chapters.map((chapter) => chapter.id));
    const sourceActs = new Map(source.acts.map((act) => [act.id, act]));
    let nextOrder = chapters.reduce((max, chapter) => Math.max(max, chapter.order), 0) + 1;
    source.chapters.forEach((chapter) => {
      const key = nameKey(chapter.title);
      if (key && chapterIdByTitle.has(key)) {
        result.chaptersSkipped += 1;
        return;
      }
      const sourceAct = sourceActs.get(chapter.actId);
      let targetActId = '';
      if (sourceAct) {
        const actKey = nameKey(sourceAct.title);
        const existingActId = actKey ? actIdByTitle.get(actKey) : undefined;
        if (existingActId) {
          targetActId = existingActId;
        } else {
          let actId = uid('acte');
          while (usedActIds.has(actId)) actId = uid('acte');
          usedActIds.add(actId);
          acts.push({ id: actId, title: sourceAct.title, color: sourceAct.color });
          if (actKey) actIdByTitle.set(actKey, actId);
          targetActId = actId;
          result.actsAdded += 1;
        }
      } else {
        targetActId = acts[0]?.id ?? '';
        if (!targetActId) {
          const actId = uid('acte');
          acts.push({ id: actId, title: 'Acte I — Les débuts', color: '#C4512F' });
          targetActId = actId;
          result.actsAdded += 1;
        }
      }
      let id = uid('scene');
      while (usedChapterIds.has(id)) id = uid('scene');
      usedChapterIds.add(id);
      const povId = chapter.link.povName ? characterIdByName.get(nameKey(chapter.link.povName)) ?? '' : '';
      const characterIds = unique(
        chapter.link.characterNames.map((name) => characterIdByName.get(nameKey(name))),
      );
      const placeId = chapter.link.placeName ? placeIdByName.get(nameKey(chapter.link.placeName)) ?? '' : '';
      const { link: _link, ...chapterData } = chapter;
      const imported: Chapter = {
        ...chapterData,
        id,
        actId: targetActId,
        order: nextOrder,
        povId,
        characterIds,
        placeId,
        updatedAt: now,
      };
      nextOrder += 1;
      chapters.push(imported);
      if (key) chapterIdByTitle.set(key, id);
      result.chaptersAdded += 1;
      changed = true;
      if (!result.firstChapterId) result.firstChapterId = id;
    });
  }

  /* ----- Chronologie ----- */
  if (selection.timeline) {
    const usedEventIds = new Set(events.map((event) => event.id));
    const seenKeys = new Set(events.map((event) => nameKey(event.title)).filter(Boolean));
    let nextPosition = events.reduce((max, event) => Math.max(max, event.narrativePosition), 0) + 1;
    source.events.forEach((event) => {
      const key = nameKey(event.title);
      if (key && seenKeys.has(key)) {
        result.eventsSkipped += 1;
        return;
      }
      let id = uid('evt');
      while (usedEventIds.has(id)) id = uid('evt');
      usedEventIds.add(id);
      const chapterId = event.link.chapterTitle
        ? chapterIdByTitle.get(nameKey(event.link.chapterTitle)) ?? ''
        : '';
      const placeId = event.link.placeName ? placeIdByName.get(nameKey(event.link.placeName)) ?? '' : '';
      const characterIds = unique(
        event.link.characterNames.map((name) => characterIdByName.get(nameKey(name))),
      );
      const { link: _link, ...eventData } = event;
      events.push({
        ...eventData,
        id,
        chapterId,
        placeId,
        characterIds,
        narrativePosition: nextPosition,
        updatedAt: now,
      });
      nextPosition += 1;
      if (key) seenKeys.add(key);
      result.eventsAdded += 1;
      changed = true;
    });
  }

  /* ----- Carnet de notes ----- */
  if (selection.notes) {
    const usedNoteIds = new Set(notes.map((note) => note.id));
    const seenKeys = new Set(notes.map((note) => nameKey(note.title)).filter(Boolean));
    source.notes.forEach((note) => {
      const key = nameKey(note.title);
      if (key && seenKeys.has(key)) {
        result.notesSkipped += 1;
        return;
      }
      let id = uid('note');
      while (usedNoteIds.has(id)) id = uid('note');
      usedNoteIds.add(id);
      let linkedType: Note['linkedType'] = '';
      let linkedId = '';
      if (note.linkedType === 'character' && note.link.characterName) {
        const target = characterIdByName.get(nameKey(note.link.characterName));
        if (target) {
          linkedType = 'character';
          linkedId = target;
        }
      } else if (note.linkedType === 'chapter' && note.link.chapterTitle) {
        const target = chapterIdByTitle.get(nameKey(note.link.chapterTitle));
        if (target) {
          linkedType = 'chapter';
          linkedId = target;
        }
      }
      const { link: _link, ...noteData } = note;
      notes.push({
        ...noteData,
        id,
        linkedType,
        linkedId,
        updatedAt: now,
      });
      if (key) seenKeys.add(key);
      result.notesAdded += 1;
      changed = true;
    });
  }

  if (!changed) return { project, result };

  /* ----- Épingles des nouveaux lieux sur la carte ----- */
  if (pinsToAdd.length > 0) {
    if (maps.length === 0) maps = [createStoryMap({ name: 'Carte du récit' })];
    const targetId =
      (targetMapId && maps.some((map) => map.id === targetMapId) ? targetMapId : maps[0]?.id) ?? '';
    maps = maps.map((map) => {
      if (map.id !== targetId) return map;
      const pins = [...map.pins];
      pinsToAdd.forEach((placeId) => {
        if (pins.some((pin) => pin.placeId === placeId)) return;
        pins.push({ placeId, ...suggestMapPinPosition(pins) });
      });
      return { ...map, pins, updatedAt: now };
    });
  }

  return {
    project: {
      ...project,
      characters,
      places,
      acts,
      chapters,
      events,
      notes,
      graph,
      maps,
      updatedAt: now,
    },
    result,
  };
}
