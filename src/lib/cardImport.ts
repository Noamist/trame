import type { Character, Place, Project } from '../types.ts';
import { parseImportPayload } from './migrations.ts';
import {
  createStoryMap,
  normalizePlaceName,
  suggestMapPinPosition,
  suggestNodePosition,
  uid,
} from './utils.ts';

/** Fiches extractibles d'un export Trame : seuls les personnages et les lieux sont repris. */
export interface CardImportSource {
  title: string;
  characters: Character[];
  places: Place[];
}

export interface CardImportSelection {
  characters: boolean;
  places: boolean;
}

export interface CardImportResult {
  charactersAdded: number;
  charactersSkipped: number;
  placesAdded: number;
  placesSkipped: number;
  firstCharacterId: string | null;
  firstPlaceId: string | null;
}

export const EMPTY_CARD_IMPORT_RESULT: CardImportResult = {
  charactersAdded: 0,
  charactersSkipped: 0,
  placesAdded: 0,
  placesSkipped: 0,
  firstCharacterId: null,
  firstPlaceId: null,
};

function cardNameKey(name: string): string {
  return normalizePlaceName(name);
}

/**
 * Lit un export Trame (toutes versions, brut ou avec en-tête) et n'en garde que
 * les fiches personnages et lieux, déjà normalisées par les migrations.
 */
export function parseCardImportPayload(parsed: unknown): CardImportSource {
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    (parsed as Record<string, unknown>).format === 'trame-reader'
  ) {
    throw new Error(
      'Ce fichier est un fichier de lecture. Importez plutôt l’export du projet pour reprendre ses fiches.',
    );
  }
  const outcome = parseImportPayload(parsed);
  const project = outcome.project;
  if (project.characters.length === 0 && project.places.length === 0) {
    throw new Error('Ce fichier ne contient aucune fiche de personnage ni de lieu à importer.');
  }
  return {
    title: project.title,
    characters: project.characters,
    places: project.places,
  };
}

/** Variante texte (contenu d'un fichier .json). */
export function parseCardImportText(text: string): CardImportSource {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n’est pas un export Trame valide.');
  }
  return parseCardImportPayload(parsed);
}

/**
 * Ajoute au projet les fiches cochées, sans toucher au reste (scènes, événements,
 * notes, liens, autres cartes). Les fiches portant déjà le même nom sont
 * ignorées. Les liens lieu → personnage sont réajustés vers les personnages du
 * projet, et chaque nouveau lieu est posé sur la carte ciblée.
 */
export function mergeCardsIntoProject(
  project: Project,
  source: CardImportSource,
  selection: CardImportSelection,
  targetMapId?: string | null,
): { project: Project; result: CardImportResult } {
  const now = Date.now();
  const result: CardImportResult = { ...EMPTY_CARD_IMPORT_RESULT };
  const characters = [...project.characters];
  const places = [...project.places];
  const graph = { ...project.graph };

  const existingCharacterByName = new Map<string, string>();
  project.characters.forEach((character) => {
    const key = cardNameKey(character.name);
    if (key && !existingCharacterByName.has(key)) existingCharacterByName.set(key, character.id);
  });
  const existingPlaceNames = new Set<string>();
  project.places.forEach((place) => {
    const key = cardNameKey(place.name);
    if (key) existingPlaceNames.add(key);
  });
  const usedCharacterIds = new Set(project.characters.map((character) => character.id));
  const usedPlaceIds = new Set(project.places.map((place) => place.id));

  // Identifiant source → identifiant du projet. Un personnage déjà présent par
  // son nom est réutilisé pour rattacher les lieux importés.
  const sourceCharacterToTarget = new Map<string, string>();
  source.characters.forEach((character) => {
    const existingId = existingCharacterByName.get(cardNameKey(character.name));
    if (existingId && !sourceCharacterToTarget.has(character.id)) {
      sourceCharacterToTarget.set(character.id, existingId);
    }
  });

  if (selection.characters) {
    source.characters.forEach((character) => {
      const key = cardNameKey(character.name);
      if (!key) return;
      const existingId = existingCharacterByName.get(key);
      if (existingId) {
        result.charactersSkipped += 1;
        if (!sourceCharacterToTarget.has(character.id)) {
          sourceCharacterToTarget.set(character.id, existingId);
        }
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
      existingCharacterByName.set(key, id);
      sourceCharacterToTarget.set(character.id, id);
      graph[id] = suggestNodePosition(Object.values(graph));
      result.charactersAdded += 1;
      if (!result.firstCharacterId) result.firstCharacterId = id;
    });
  }

  const pinsToAdd: string[] = [];
  if (selection.places) {
    source.places.forEach((place) => {
      const key = cardNameKey(place.name);
      if (!key) return;
      if (existingPlaceNames.has(key)) {
        result.placesSkipped += 1;
        return;
      }
      let id = uid('lieu');
      while (usedPlaceIds.has(id)) id = uid('lieu');
      usedPlaceIds.add(id);
      const characterIds = Array.from(
        new Set(
          place.characterIds
            .map((sourceId) => sourceCharacterToTarget.get(sourceId))
            .filter((value): value is string => Boolean(value)),
        ),
      );
      const imported: Place = {
        ...place,
        id,
        characterIds,
        updatedAt: now,
      };
      places.push(imported);
      existingPlaceNames.add(key);
      pinsToAdd.push(id);
      result.placesAdded += 1;
      if (!result.firstPlaceId) result.firstPlaceId = id;
    });
  }

  if (result.charactersAdded === 0 && result.placesAdded === 0) {
    return { project, result };
  }

  let maps = project.maps;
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
      graph,
      maps,
      updatedAt: now,
    },
    result,
  };
}
