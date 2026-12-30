/**
 * Vérifie l'import des fiches personnages et lieux uniquement, et leur présence
 * dans l'export JSON du projet global.
 * Lancement : node --test scripts/test-card-import.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_CARD_IMPORT_RESULT,
  mergeCardsIntoProject,
  parseCardImportPayload,
  parseCardImportText,
} from '../src/lib/cardImport.ts';
import {
  SCHEMA_VERSION,
  createExportPayload,
  parseImportPayload,
  sanitizeProject,
} from '../src/lib/migrations.ts';

const NOW = 1_700_000_000_000;

function baseProject(overrides = {}) {
  return sanitizeProject({
    id: 'projet-cible',
    schemaVersion: SCHEMA_VERSION,
    title: 'Projet global',
    genre: 'Fantasy',
    synopsis: 'Le projet qui reçoit les fiches.',
    coverTheme: 'nuit',
    coverImage: '',
    createdAt: NOW,
    updatedAt: NOW,
    acts: [{ id: 'a1', title: 'Acte I', color: '#C4512F' }],
    chapters: [
      {
        id: 'c1',
        actId: 'a1',
        order: 1,
        title: 'Scène existante',
        summary: '',
        status: 'idee',
        tension: 3,
        povId: 'perso-existant',
        characterIds: ['perso-existant'],
        location: '',
        placeId: '',
        image: '',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    characters: [
      {
        id: 'perso-existant',
        name: 'Élise Varenne',
        role: 'protagoniste',
        tagline: 'Archiviste',
        age: '32 ans',
        description: 'Déjà là.',
        motivation: '',
        secret: '',
        arc: '',
        traits: ['Observatrice'],
        image: '',
        color: '#B84A2B',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    places: [
      {
        id: 'lieu-existant',
        name: 'Le Phare',
        type: 'batiment',
        tagline: '',
        description: 'Déjà là.',
        ambiance: '',
        image: '',
        color: '#3B6488',
        characterIds: ['perso-existant'],
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    maps: [
      {
        id: 'carte-principale',
        name: 'Carte du récit',
        description: '',
        theme: 'cote',
        pins: [{ placeId: 'lieu-existant', x: 50, y: 50 }],
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'carte-secondaire',
        name: 'Le port',
        description: '',
        theme: 'ville',
        pins: [],
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    placeLinks: [],
    relations: [],
    events: [],
    notes: [{ id: 'note-1', title: 'Note à garder', content: 'Intacte.', category: 'idee', color: 'paper', pinned: false, linkedType: '', linkedId: '', createdAt: NOW, updatedAt: NOW }],
    graph: { 'perso-existant': { x: 500, y: 320 } },
    ...overrides,
  });
}

function exportFile(project) {
  return createExportPayload(project);
}

function sourceProject() {
  return parseImportPayload(
    exportFile({
      ...baseProject(),
      id: 'projet-source',
      title: 'Les Lanternes de Valmore',
      chapters: [
        {
          id: 'cs1',
          actId: 'a1',
          order: 1,
          title: 'Scène du fichier source',
          summary: 'Ne doit pas être importée.',
          status: 'brouillon',
          tension: 4,
          povId: 'src-nora',
          characterIds: ['src-nora'],
          location: '',
          placeId: '',
          image: '',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      characters: [
        {
          id: 'src-nora',
          name: 'Nora',
          role: 'protagoniste',
          tagline: 'Gardienne du phare',
          age: '29 ans',
          description: 'Revenue au village.',
          motivation: 'Comprendre la disparition.',
          secret: 'Elle sait où est la lanterne.',
          arc: 'De la fuite à l’acceptation.',
          traits: ['Têtue', 'Loyale'],
          image: 'data:image/webp;base64,AAAA',
          color: '#2E6658',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'src-eliott',
          name: 'Éliott',
          role: 'mentor',
          tagline: 'Vieux pêcheur',
          age: '70 ans',
          description: '',
          motivation: '',
          secret: '',
          arc: '',
          traits: [],
          image: '',
          color: '#96671D',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          // Même nom que dans le projet cible, à la casse près : doublon ignoré.
          id: 'src-elise',
          name: 'elise  varenne',
          role: 'secondaire',
          tagline: 'Autre version',
          age: '',
          description: '',
          motivation: '',
          secret: '',
          arc: '',
          traits: [],
          image: '',
          color: '#B84A2B',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      places: [
        {
          id: 'src-phare',
          name: 'Le phare des Brumes',
          type: 'batiment',
          tagline: 'Au bout de la jetée',
          description: 'Un phare isolé.',
          ambiance: 'Vent et embruns.',
          image: 'data:image/webp;base64,BBBB',
          color: '#B0562F',
          characterIds: ['src-nora', 'src-elise', 'src-eliott'],
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'src-port',
          name: 'Le port',
          type: 'ville',
          tagline: '',
          description: '',
          ambiance: '',
          image: '',
          color: '#3B6488',
          characterIds: ['src-nora'],
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          // Même nom que le lieu existant du projet cible : doublon ignoré.
          id: 'src-phare-existant',
          name: 'LE PHARE',
          type: 'nature',
          tagline: 'Doublon',
          description: 'Ne doit pas écraser la fiche existante.',
          ambiance: '',
          image: '',
          color: '#2E6B5C',
          characterIds: ['src-nora'],
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      maps: [
        {
          id: 'carte-source',
          name: 'Carte source',
          description: '',
          theme: 'cote',
          pins: [{ placeId: 'src-port', x: 10, y: 10 }],
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      placeLinks: [
        { id: 'lien-source', fromId: 'src-phare', toId: 'src-port', type: 'route', label: 'Chemin', createdAt: NOW },
      ],
      relations: [
        { id: 'rel-source', fromId: 'src-nora', toId: 'src-eliott', type: 'famille', label: '', strength: 2, createdAt: NOW },
      ],
      events: [
        {
          id: 'evt-source',
          title: 'Événement source',
          description: '',
          date: '2020-01-01',
          dateLabel: '',
          endDate: '',
          type: 'intrigue',
          location: '',
          placeId: '',
          chapterId: '',
          characterIds: ['src-nora'],
          narrativePosition: 1,
          image: '',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    }),
  ).project;
}

test('lit un export Trame et n’en extrait que les personnages et les lieux', () => {
  const source = parseCardImportPayload(exportFile(sourceProject()));
  assert.equal(source.title, 'Les Lanternes de Valmore');
  assert.deepEqual(
    source.characters.map((character) => character.name),
    ['Nora', 'Éliott', 'elise  varenne'],
  );
  assert.deepEqual(
    source.places.map((place) => place.name),
    ['Le phare des Brumes', 'Le port', 'LE PHARE'],
  );
  assert.equal('chapters' in source, false);
  assert.equal('relations' in source, false);
  assert.equal('events' in source, false);

  // Même résultat depuis le texte brut d'un fichier.
  const fromText = parseCardImportText(JSON.stringify(exportFile(sourceProject())));
  assert.equal(fromText.characters.length, 3);

  // Un export ancien (v1, sans lieux) passe par les migrations avant extraction.
  const oldEnvelope = {
    format: 'trame-project',
    version: 1,
    project: {
      title: 'Ancien export',
      acts: [],
      chapters: [{ id: 'c1', actId: '', order: 1, title: 'Départ', status: 'idee', location: 'Gare de Lyon', characterIds: ['p1'] }],
      characters: [{ id: 'p1', name: 'Nora', role: 'protagoniste' }],
      relations: [],
      events: [],
      notes: [],
    },
  };
  const migrated = parseCardImportPayload(oldEnvelope);
  assert.equal(migrated.characters.length, 1);
  assert.deepEqual(migrated.places.map((place) => place.name), ['Gare de Lyon']);
  assert.deepEqual(migrated.places[0].characterIds, ['p1']);
});

test('refuse les fichiers illisibles, les fichiers de lecture et les exports sans fiches', () => {
  assert.throws(() => parseCardImportText('{ pas du json'), /export Trame valide/);
  assert.throws(() => parseCardImportPayload({ hello: 'world' }), /projet Trame lisible/);
  assert.throws(
    () => parseCardImportPayload({ format: 'trame-reader', version: 2, project: baseProject() }),
    /fichier de lecture/,
  );
  const empty = sanitizeProject({
    title: 'Sans fiches',
    acts: [],
    chapters: [],
    characters: [],
    places: [],
    relations: [],
    events: [],
    notes: [],
  });
  assert.throws(() => parseCardImportPayload(exportFile(empty)), /aucune fiche de personnage ni de lieu/);
});

test('importe personnages et lieux dans le projet en ignorant les doublons par nom', () => {
  const project = baseProject();
  const source = parseCardImportPayload(exportFile(sourceProject()));
  const { project: merged, result } = mergeCardsIntoProject(
    project,
    source,
    { characters: true, places: true },
    'carte-principale',
  );

  // Comptes : Nora et Éliott ajoutés, Élise (même nom) ignorée ; 2 lieux ajoutés, Le Phare ignoré.
  assert.equal(result.charactersAdded, 2);
  assert.equal(result.charactersSkipped, 1);
  assert.equal(result.placesAdded, 2);
  assert.equal(result.placesSkipped, 1);
  assert.ok(result.firstCharacterId);
  assert.ok(result.firstPlaceId);

  // Les fiches existantes restent intactes.
  assert.equal(merged.characters.length, 3);
  const elise = merged.characters.find((character) => character.id === 'perso-existant');
  assert.equal(elise.name, 'Élise Varenne');
  assert.equal(elise.description, 'Déjà là.');
  assert.equal(merged.places.length, 3);
  const existingPlace = merged.places.find((place) => place.id === 'lieu-existant');
  assert.equal(existingPlace.name, 'Le Phare');
  assert.equal(existingPlace.description, 'Déjà là.');
  assert.deepEqual(existingPlace.characterIds, ['perso-existant']);

  // Les fiches importées gardent leur contenu et reçoivent un nouvel identifiant.
  const nora = merged.characters.find((character) => character.name === 'Nora');
  assert.ok(nora);
  assert.notEqual(nora.id, 'src-nora');
  assert.equal(result.firstCharacterId, nora.id);
  assert.equal(nora.tagline, 'Gardienne du phare');
  assert.equal(nora.secret, 'Elle sait où est la lanterne.');
  assert.deepEqual(nora.traits, ['Têtue', 'Loyale']);
  assert.equal(nora.image, 'data:image/webp;base64,AAAA');
  const eliott = merged.characters.find((character) => character.name === 'Éliott');
  assert.ok(eliott);
  assert.notEqual(eliott.id, nora.id);

  const phare = merged.places.find((place) => place.name === 'Le phare des Brumes');
  assert.ok(phare);
  assert.notEqual(phare.id, 'src-phare');
  assert.equal(result.firstPlaceId, phare.id);
  assert.equal(phare.type, 'batiment');
  assert.equal(phare.ambiance, 'Vent et embruns.');
  assert.equal(phare.image, 'data:image/webp;base64,BBBB');
  // Les liens lieu → personnage pointent vers les fiches du projet (Élise existante, Nora et Éliott importés).
  assert.deepEqual(new Set(phare.characterIds), new Set([nora.id, eliott.id, 'perso-existant']));
  assert.equal(phare.characterIds.includes('perso-existant'), true);
  const port = merged.places.find((place) => place.name === 'Le port');
  assert.ok(port);
  assert.deepEqual(port.characterIds, [nora.id]);

  // Chaque nouveau personnage a une place dans le graphe.
  assert.ok(merged.graph[nora.id]);
  assert.ok(merged.graph[eliott.id]);
  assert.deepEqual(merged.graph['perso-existant'], { x: 500, y: 320 });

  // Les lieux importés sont posés sur la carte demandée, pas sur l'autre.
  const main = merged.maps.find((map) => map.id === 'carte-principale');
  const secondary = merged.maps.find((map) => map.id === 'carte-secondaire');
  assert.equal(main.pins.length, 3);
  assert.equal(main.pins[0].placeId, 'lieu-existant');
  for (const pin of main.pins) {
    assert.ok(pin.x >= 4 && pin.x <= 96);
    assert.ok(pin.y >= 6 && pin.y <= 94);
  }
  assert.deepEqual(new Set(main.pins.slice(1).map((pin) => pin.placeId)), new Set([phare.id, port.id]));
  assert.equal(new Set(main.pins.map((pin) => `${pin.x}:${pin.y}`)).size, main.pins.length);
  assert.deepEqual(secondary.pins, []);

  // Le reste du projet n'est pas touché par l'import.
  assert.equal(merged.title, 'Projet global');
  assert.equal(merged.chapters.length, 1);
  assert.equal(merged.chapters[0].title, 'Scène existante');
  assert.deepEqual(merged.relations, []);
  assert.deepEqual(merged.events, []);
  assert.deepEqual(merged.placeLinks, []);
  assert.equal(merged.notes.length, 1);
  assert.equal(merged.notes[0].title, 'Note à garder');
  assert.equal(merged.maps.length, 2);

  // Le projet source n'a pas été modifié.
  assert.equal(project.characters.length, 1);
  assert.equal(project.places.length, 1);

  // Le résultat est un projet valide, stable après nettoyage.
  const cleaned = sanitizeProject(JSON.parse(JSON.stringify(merged)));
  assert.ok(cleaned);
  assert.equal(cleaned.characters.length, 3);
  assert.equal(cleaned.places.length, 3);
  assert.equal(cleaned.maps.find((map) => map.id === 'carte-principale').pins.length, 3);
});

test('les fiches importées sont comprises dans l’export JSON du projet global', () => {
  const project = baseProject();
  const source = parseCardImportPayload(exportFile(sourceProject()));
  const { project: merged } = mergeCardsIntoProject(project, source, { characters: true, places: true });

  // Export JSON du projet global, passé par un vrai fichier.
  const payload = createExportPayload(merged);
  assert.equal(payload.format, 'trame-project');
  assert.equal(payload.version, SCHEMA_VERSION);
  const reread = parseImportPayload(JSON.parse(JSON.stringify(payload)));
  assert.equal(reread.sourceVersion, SCHEMA_VERSION);
  assert.equal(reread.migratedFrom, null);
  assert.equal(reread.future, false);
  assert.deepEqual(
    reread.project.characters.map((character) => character.name).sort(),
    ['Nora', 'Élise Varenne', 'Éliott'].sort(),
  );
  assert.deepEqual(
    reread.project.places.map((place) => place.name).sort(),
    ['Le Phare', 'Le phare des Brumes', 'Le port'].sort(),
  );
  const phare = reread.project.places.find((place) => place.name === 'Le phare des Brumes');
  assert.equal(phare.image, 'data:image/webp;base64,BBBB');
  const nora = reread.project.characters.find((character) => character.name === 'Nora');
  assert.ok(phare.characterIds.includes(nora.id));
  const main = reread.project.maps.find((map) => map.id === 'carte-principale');
  assert.equal(main.pins.length, 3);
  assert.ok(main.pins.some((pin) => pin.placeId === phare.id));
  assert.equal(reread.project.chapters.length, 1);
  assert.equal(reread.project.chapters[0].title, 'Scène existante');
});

test('sélection partielle : personnages seuls ou lieux seuls', () => {
  const project = baseProject();
  const source = parseCardImportPayload(exportFile(sourceProject()));

  // Personnages uniquement : aucun lieu ni épingle ajoutés.
  const charsOnly = mergeCardsIntoProject(project, source, { characters: true, places: false });
  assert.equal(charsOnly.result.charactersAdded, 2);
  assert.equal(charsOnly.result.charactersSkipped, 1);
  assert.equal(charsOnly.result.placesAdded, 0);
  assert.equal(charsOnly.result.placesSkipped, 0);
  assert.equal(charsOnly.result.firstPlaceId, null);
  assert.equal(charsOnly.project.places.length, 1);
  assert.deepEqual(charsOnly.project.maps, project.maps);

  // Lieux uniquement : aucun personnage ajouté ; les liens ne gardent que le
  // personnage déjà présent par son nom (Élise), les autres sont retirés.
  const placesOnly = mergeCardsIntoProject(project, source, { characters: false, places: true });
  assert.equal(placesOnly.result.charactersAdded, 0);
  assert.equal(placesOnly.result.charactersSkipped, 0);
  assert.equal(placesOnly.result.placesAdded, 2);
  assert.equal(placesOnly.result.placesSkipped, 1);
  assert.equal(placesOnly.result.firstCharacterId, null);
  assert.equal(placesOnly.project.characters.length, 1);
  const phare = placesOnly.project.places.find((place) => place.name === 'Le phare des Brumes');
  assert.deepEqual(phare.characterIds, ['perso-existant']);
  const port = placesOnly.project.places.find((place) => place.name === 'Le port');
  assert.deepEqual(port.characterIds, []);

  // Rien de coché : projet inchangé.
  const none = mergeCardsIntoProject(project, source, { characters: false, places: false });
  assert.equal(none.project, project);
  assert.deepEqual(none.result, EMPTY_CARD_IMPORT_RESULT);

  // Tout est déjà présent : projet inchangé, doublons comptés.
  const allDuplicates = mergeCardsIntoProject(charsOnly.project, source, { characters: true, places: true });
  assert.equal(allDuplicates.result.charactersAdded, 0);
  assert.equal(allDuplicates.result.charactersSkipped, 3);
  assert.equal(allDuplicates.result.placesAdded, 2);
  assert.equal(allDuplicates.result.placesSkipped, 1);
  const again = mergeCardsIntoProject(allDuplicates.project, source, { characters: true, places: true });
  assert.equal(again.project, allDuplicates.project);
  assert.equal(again.result.charactersAdded, 0);
  assert.equal(again.result.placesAdded, 0);
  assert.equal(again.result.charactersSkipped, 3);
  assert.equal(again.result.placesSkipped, 3);
});

test('les lieux sans carte ciblée vont sur la première carte, ou sur une carte créée au besoin', () => {
  const project = baseProject();
  const source = parseCardImportPayload(exportFile(sourceProject()));
  // Carte demandée inconnue : repli sur la première carte.
  const unknownMap = mergeCardsIntoProject(project, source, { characters: false, places: true }, 'carte-disparue');
  const main = unknownMap.project.maps.find((map) => map.id === 'carte-principale');
  assert.equal(main.pins.length, 3);

  // Projet sans carte : une carte par défaut est créée pour accueillir les lieux.
  const noMaps = { ...project, maps: [] };
  const rebuilt = mergeCardsIntoProject(noMaps, source, { characters: false, places: true });
  assert.equal(rebuilt.result.placesAdded, 2);
  assert.equal(rebuilt.project.maps.length, 1);
  assert.equal(rebuilt.project.maps[0].name, 'Carte du récit');
  assert.equal(rebuilt.project.maps[0].pins.length, 2);
});
