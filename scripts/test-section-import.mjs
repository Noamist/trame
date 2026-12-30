/**
 * Vérifie l'export par éléments (trame, personnages, lieux, chronologie,
 * notes) et l'import correspondant dans un projet, liens compris.
 * Lancement : node --test scripts/test-section-import.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMPTY_SECTION_IMPORT_RESULT,
  mergeSectionsIntoProject,
  parseSectionImportPayload,
  parseSectionImportText,
} from '../src/lib/sectionImport.ts';
import {
  SCHEMA_VERSION,
  createExportPayload,
  createPartialExportPayload,
  parseImportPayload,
  sanitizeProject,
} from '../src/lib/migrations.ts';

const NOW = 1_700_000_000_000;
const IMAGE_A = 'data:image/png;base64,AAAA';
const IMAGE_B = 'data:image/png;base64,BBBB';

function makeProject(overrides = {}) {
  return sanitizeProject({
    id: 'projet',
    schemaVersion: SCHEMA_VERSION,
    title: 'Projet',
    genre: 'Fantasy',
    synopsis: 'Résumé.',
    coverTheme: 'nuit',
    coverImage: '',
    createdAt: NOW,
    updatedAt: NOW,
    acts: [],
    chapters: [],
    characters: [],
    places: [],
    maps: [],
    placeLinks: [],
    relations: [],
    events: [],
    notes: [],
    graph: {},
    ...overrides,
  });
}

function targetProject() {
  return makeProject({
    id: 'projet-cible',
    title: 'Projet global',
    synopsis: 'Le projet qui reçoit les éléments.',
    acts: [
      { id: 'a1', title: 'Acte I — Les débuts', color: '#C4512F' },
      { id: 'a2', title: 'Acte II — Les épreuves', color: '#2E6B5C' },
    ],
    chapters: [
      {
        id: 'c1', actId: 'a1', order: 1, title: 'Scène existante', summary: '', status: 'idee', tension: 3,
        povId: 'perso-existant', characterIds: ['perso-existant'], location: '', placeId: '', image: '',
        createdAt: NOW, updatedAt: NOW,
      },
    ],
    characters: [
      {
        id: 'perso-existant', name: 'Élise Varenne', role: 'protagoniste', tagline: 'Archiviste', age: '32 ans',
        description: 'Déjà là.', motivation: '', secret: '', arc: '', traits: ['Observatrice'], image: '',
        color: '#B84A2B', createdAt: NOW, updatedAt: NOW,
      },
    ],
    places: [
      {
        id: 'lieu-existant', name: 'LE PHARE', type: 'nature', tagline: '', description: 'Déjà là.', ambiance: '',
        image: '', color: '#3E6B5C', characterIds: ['perso-existant'], createdAt: NOW, updatedAt: NOW,
      },
    ],
    maps: [
      {
        id: 'carte-principale', name: 'Carte du récit', description: '', theme: 'cote',
        pins: [{ placeId: 'lieu-existant', x: 50, y: 50 }], createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'carte-secondaire', name: 'Le port', description: '', theme: 'ville', pins: [],
        createdAt: NOW, updatedAt: NOW,
      },
    ],
    events: [
      {
        id: 'evt-existant', title: 'Événement existant', description: '', date: '2019-05-01', dateLabel: '',
        endDate: '', type: 'intrigue', location: '', placeId: '', chapterId: 'c1', characterIds: [],
        narrativePosition: 1, image: '', createdAt: NOW, updatedAt: NOW,
      },
    ],
    notes: [
      {
        id: 'note-existante', title: 'Note existante', content: 'À garder.', category: 'idee', color: 'paper',
        pinned: false, linkedType: '', linkedId: '', createdAt: NOW, updatedAt: NOW,
      },
    ],
    graph: { 'perso-existant': { x: 500, y: 320 } },
  });
}

function sourceProject() {
  return makeProject({
    id: 'projet-source',
    title: 'Les Lanternes de Valmore',
    genre: 'Policier & mystère',
    acts: [
      { id: 'src-acte-1', title: 'Acte I — Les débuts', color: '#C4512F' },
      { id: 'src-acte-2', title: 'Acte hors série', color: '#6D4A7A' },
    ],
    chapters: [
      {
        id: 'src-ch-1', actId: 'src-acte-1', order: 1, title: 'Scène de la lanterne', summary: 'La lanterne s’allume.',
        status: 'brouillon', tension: 4, povId: 'src-nora', characterIds: ['src-nora', 'src-elise'],
        location: 'Le phare des Brumes', placeId: 'src-phare', image: IMAGE_A, createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-ch-2', actId: 'src-acte-2', order: 2, title: 'Scène du départ', summary: '',
        status: 'idee', tension: 2, povId: '', characterIds: ['src-eliott'], location: '',
        placeId: 'src-port', image: '', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-ch-3', actId: 'src-acte-2', order: 3, title: 'Scène existante', summary: 'Doublon de titre.',
        status: 'idee', tension: 3, povId: '', characterIds: [], location: '', placeId: '', image: '',
        createdAt: NOW, updatedAt: NOW,
      },
    ],
    characters: [
      {
        id: 'src-nora', name: 'Nora', role: 'protagoniste', tagline: 'Gardienne du phare', age: '29 ans',
        description: 'Revenue au village.', motivation: 'Comprendre la disparition.',
        secret: 'Elle sait où est la lanterne.', arc: 'De la fuite à l’acceptation.', traits: ['Têtue', 'Loyale'],
        image: IMAGE_B, color: '#2E6658', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-eliott', name: 'Éliott', role: 'mentor', tagline: 'Vieux pêcheur', age: '70 ans',
        description: '', motivation: '', secret: '', arc: '', traits: [], image: '', color: '#96671D',
        createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-elise', name: 'elise  varenne', role: 'secondaire', tagline: 'Doublon', age: '',
        description: 'Ne doit pas remplacer.', motivation: '', secret: '', arc: '', traits: [], image: '',
        color: '#B84A2B', createdAt: NOW, updatedAt: NOW,
      },
    ],
    places: [
      {
        id: 'src-phare', name: 'Le phare des Brumes', type: 'batiment', tagline: 'Au bout de la jetée',
        description: 'Un phare isolé.', ambiance: 'Vent et embruns.', image: IMAGE_B, color: '#B0562F',
        characterIds: ['src-nora', 'src-eliott', 'src-elise'], createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-port', name: 'Le port de Kerloc', type: 'ville', tagline: '', description: '', ambiance: '',
        image: '', color: '#3B6488', characterIds: ['src-nora'], createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-phare-doublon', name: 'Le Phare', type: 'autre', tagline: 'Doublon',
        description: 'Ne doit pas remplacer.', ambiance: '', image: '', color: '#776F62',
        characterIds: ['src-nora'], createdAt: NOW, updatedAt: NOW,
      },
    ],
    maps: [
      {
        id: 'carte-source', name: 'Carte source', description: '', theme: 'cote',
        pins: [{ placeId: 'src-port', x: 10, y: 10 }], createdAt: NOW, updatedAt: NOW,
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
        id: 'src-evt-1', title: 'La tempête', description: 'La mer se déchaîne.', date: '2020-11-02',
        dateLabel: 'Novembre 2020', endDate: '', type: 'intrigue', location: 'Le phare des Brumes',
        placeId: 'src-phare', chapterId: 'src-ch-1', characterIds: ['src-nora'], narrativePosition: 1,
        image: '', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-evt-2', title: 'Le départ', description: '', date: '2021-03-15', dateLabel: '', endDate: '',
        type: 'personnage', location: '', placeId: 'src-port', chapterId: 'src-ch-2', characterIds: ['src-eliott'],
        narrativePosition: 2, image: '', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-evt-3', title: 'Événement existant', description: 'Doublon de titre.', date: '2021-04-01',
        dateLabel: '', endDate: '', type: 'contexte', location: '', placeId: '', chapterId: '',
        characterIds: [], narrativePosition: 3, image: '', createdAt: NOW, updatedAt: NOW,
      },
    ],
    notes: [
      {
        id: 'src-note-1', title: 'Idée de phare', content: 'Une lumière qui clignote.', category: 'idee',
        color: 'butter', pinned: true, linkedType: 'character', linkedId: 'src-nora', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-note-2', title: 'Note de scène', content: 'À revoir.', category: 'intrigue', color: 'peach',
        pinned: false, linkedType: 'chapter', linkedId: 'src-ch-1', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-note-3', title: 'Note de la scène existante', content: '', category: 'autre', color: 'sky',
        pinned: false, linkedType: 'chapter', linkedId: 'src-ch-3', createdAt: NOW, updatedAt: NOW,
      },
      {
        id: 'src-note-4', title: 'Note existante', content: 'Doublon de titre.', category: 'idee', color: 'paper',
        pinned: false, linkedType: '', linkedId: '', createdAt: NOW, updatedAt: NOW,
      },
    ],
    graph: {
      'src-nora': { x: 200, y: 200 },
      'src-eliott': { x: 800, y: 200 },
      'src-elise': { x: 500, y: 500 },
    },
  });
}

function sourceExport(sections) {
  const full = sourceProject();
  return sections === undefined ? createExportPayload(full) : createPartialExportPayload(full, sections);
}

function roundTrip(payload) {
  return JSON.parse(JSON.stringify(payload));
}

const ALL = { story: true, characters: true, places: true, timeline: true, notes: true };
const NONE = { story: false, characters: false, places: false, timeline: false, notes: false };

/* -------------------------------------------------------------------------- */
/* Export                                                                     */
/* -------------------------------------------------------------------------- */

test('export par éléments : chaque fichier ne contient que les sections cochées', () => {
  const project = sourceProject();

  // Toutes les sections : export complet, identique à l'export classique.
  const full = createPartialExportPayload(project, ['story', 'characters', 'places', 'timeline', 'notes']);
  const classic = createExportPayload(project);
  assert.deepEqual(full.project, classic.project);
  assert.equal('sections' in full, false);
  assert.equal('refs' in full, false);
  assert.equal(full.format, 'trame-project');
  assert.equal(full.version, SCHEMA_VERSION);

  // Personnages + lieux seulement.
  const cards = createPartialExportPayload(project, ['places', 'characters', 'characters']);
  assert.deepEqual(cards.sections, ['characters', 'places']);
  assert.equal(cards.project.title, 'Les Lanternes de Valmore');
  assert.deepEqual(cards.project.characters.map((c) => c.name), ['Nora', 'Éliott', 'elise  varenne']);
  assert.deepEqual(cards.project.places.map((p) => p.name), ['Le phare des Brumes', 'Le port de Kerloc', 'Le Phare']);
  assert.equal(cards.project.characters[0].image, IMAGE_B);
  assert.equal(cards.project.places[0].image, IMAGE_B);
  assert.deepEqual(cards.project.acts, []);
  assert.deepEqual(cards.project.chapters, []);
  assert.deepEqual(cards.project.relations, []);
  assert.deepEqual(cards.project.maps, []);
  assert.deepEqual(cards.project.placeLinks, []);
  assert.deepEqual(cards.project.events, []);
  assert.deepEqual(cards.project.notes, []);
  assert.deepEqual(cards.project.graph, {});
  // Références pour rattacher les liens par nom.
  assert.equal(cards.refs.characters['src-nora'], 'Nora');
  assert.equal(cards.refs.places['src-phare'], 'Le phare des Brumes');
  assert.equal(cards.refs.chapters['src-ch-1'], 'Scène de la lanterne');

  // Trame seulement : les scènes gardent leurs liens bruts vers les refs.
  const story = createPartialExportPayload(project, ['story']);
  assert.deepEqual(story.sections, ['story']);
  assert.equal(story.project.acts.length, 2);
  assert.equal(story.project.chapters.length, 3);
  assert.deepEqual(story.project.chapters[0].characterIds, ['src-nora', 'src-elise']);
  assert.equal(story.project.chapters[0].placeId, 'src-phare');
  assert.equal(story.project.chapters[0].povId, 'src-nora');
  assert.deepEqual(story.project.characters, []);
  assert.deepEqual(story.project.places, []);
  assert.equal(story.refs.characters['src-nora'], 'Nora');
  assert.equal(story.refs.places['src-phare'], 'Le phare des Brumes');

  // Chronologie et notes seules.
  const timeline = createPartialExportPayload(project, ['timeline']);
  assert.deepEqual(timeline.sections, ['timeline']);
  assert.equal(timeline.project.events.length, 3);
  assert.equal(timeline.project.events[0].chapterId, 'src-ch-1');
  assert.deepEqual(timeline.project.chapters, []);
  const notes = createPartialExportPayload(project, ['notes']);
  assert.deepEqual(notes.sections, ['notes']);
  assert.equal(notes.project.notes.length, 4);
  assert.equal(notes.project.notes[0].linkedId, 'src-nora');

  // Rien à exporter ou sections inconnues.
  assert.throws(() => createPartialExportPayload(project, []), /au moins un élément/);
  assert.throws(() => createPartialExportPayload(project, ['inconnue']), /au moins un élément/);
});

/* -------------------------------------------------------------------------- */
/* Lecture des exports                                                        */
/* -------------------------------------------------------------------------- */

test('lit les exports complets et partiels, avec les liens résolus par nom', () => {
  // Export complet : toutes les sections qui ont du contenu sont proposées.
  const full = parseSectionImportPayload(roundTrip(sourceExport()));
  assert.equal(full.title, 'Les Lanternes de Valmore');
  assert.deepEqual(full.available, { story: true, characters: true, places: true, timeline: true, notes: true });
  assert.deepEqual(full.counts, { story: 3, characters: 3, places: 3, timeline: 3, notes: 4 });
  assert.equal(full.chapters[0].link.povName, 'Nora');
  assert.deepEqual(full.chapters[0].link.characterNames, ['Nora', 'elise  varenne']);
  assert.equal(full.chapters[0].link.placeName, 'Le phare des Brumes');
  assert.equal(full.places[0].link.characterNames.length, 3);
  assert.deepEqual(full.events[0].link, { characterNames: ['Nora'], placeName: 'Le phare des Brumes', chapterTitle: 'Scène de la lanterne' });
  assert.deepEqual(full.notes[0].link, { characterName: 'Nora', chapterTitle: '' });
  assert.deepEqual(full.notes[1].link, { characterName: '', chapterTitle: 'Scène de la lanterne' });

  // Export partiel « personnages + lieux » : seules ces sections sont proposées.
  const cards = parseSectionImportPayload(roundTrip(sourceExport(['characters', 'places'])));
  assert.deepEqual(cards.available, { story: false, characters: true, places: true, timeline: false, notes: false });
  assert.equal(cards.chapters.length, 0);
  assert.deepEqual(cards.places[0].link.characterNames, ['Nora', 'Éliott', 'elise  varenne']);

  // Export partiel « trame » : les liens vers les personnages et lieux absents
  // sont retrouvés grâce aux refs.
  const story = parseSectionImportPayload(roundTrip(sourceExport(['story'])));
  assert.deepEqual(story.available, { story: true, characters: false, places: false, timeline: false, notes: false });
  assert.equal(story.characters.length, 0);
  assert.equal(story.places.length, 0);
  assert.deepEqual(story.acts.map((a) => a.title), ['Acte I — Les débuts', 'Acte hors série']);
  assert.equal(story.chapters[0].link.povName, 'Nora');
  assert.deepEqual(story.chapters[0].link.characterNames, ['Nora', 'elise  varenne']);
  assert.equal(story.chapters[0].link.placeName, 'Le phare des Brumes');
  assert.equal(story.chapters[1].link.placeName, 'Le port de Kerloc');

  // Export partiel « chronologie » seule : chapitre, lieu et personnages par nom.
  const timeline = parseSectionImportPayload(roundTrip(sourceExport(['timeline'])));
  assert.deepEqual(timeline.available, { story: false, characters: false, places: false, timeline: true, notes: false });
  assert.deepEqual(timeline.events[0].link, { characterNames: ['Nora'], placeName: 'Le phare des Brumes', chapterTitle: 'Scène de la lanterne' });
  assert.equal(timeline.events[1].link.chapterTitle, 'Scène du départ');

  // Export partiel « notes » seule.
  const notes = parseSectionImportPayload(roundTrip(sourceExport(['notes'])));
  assert.deepEqual(notes.available, { story: false, characters: false, places: false, timeline: false, notes: true });
  assert.deepEqual(notes.notes[0].link, { characterName: 'Nora', chapterTitle: '' });
  assert.deepEqual(notes.notes[1].link, { characterName: '', chapterTitle: 'Scène de la lanterne' });

  // Variante texte.
  const fromText = parseSectionImportText(JSON.stringify(sourceExport(['characters'])));
  assert.equal(fromText.characters.length, 3);

  // Ancien export v1 (sans lieux) : migrations puis extraction.
  const oldEnvelope = {
    format: 'trame-project',
    version: 1,
    project: {
      title: 'Ancien export',
      acts: [],
      chapters: [
        { id: 'c1', actId: '', order: 1, title: 'Départ', status: 'idee', location: 'Gare de Lyon', characterIds: ['p1'] },
      ],
      characters: [{ id: 'p1', name: 'Nora', role: 'protagoniste' }],
      relations: [],
      events: [],
      notes: [],
    },
  };
  const migrated = parseSectionImportPayload(oldEnvelope);
  assert.equal(migrated.characters.length, 1);
  assert.deepEqual(migrated.places.map((place) => place.name), ['Gare de Lyon']);
  assert.deepEqual(migrated.places[0].link.characterNames, ['Nora']);
  assert.equal(migrated.chapters[0].link.placeName, 'Gare de Lyon');
});

test('refuse les fichiers illisibles, les fichiers de lecture et les exports sans éléments', () => {
  assert.throws(() => parseSectionImportText('{ pas du json'), /export Trame valide/);
  assert.throws(() => parseSectionImportPayload({ hello: 'world' }), /projet Trame lisible/);
  assert.throws(
    () => parseSectionImportPayload({ format: 'trame-reader', version: 2, project: targetProject() }),
    /fichier de lecture/,
  );
  const empty = makeProject({ title: 'Sans contenu', acts: [], chapters: [] });
  assert.throws(() => parseSectionImportPayload(roundTrip(createExportPayload(empty))), /aucun élément à importer/);
  const emptyPartial = createPartialExportPayload(sourceProject(), ['characters']);
  const emptied = roundTrip(emptyPartial);
  emptied.project.characters = [];
  assert.throws(() => parseSectionImportPayload(emptied), /aucun élément à importer/);
});

/* -------------------------------------------------------------------------- */
/* Import des fiches (personnages et lieux)                                   */
/* -------------------------------------------------------------------------- */

test('importe personnages et lieux, ignore les doublons par nom et relie les lieux', () => {
  const project = targetProject();
  const source = parseSectionImportPayload(roundTrip(sourceExport()));
  const { project: merged, result } = mergeSectionsIntoProject(
    project,
    source,
    { ...NONE, characters: true, places: true },
    'carte-principale',
  );

  assert.equal(result.charactersAdded, 2);
  assert.equal(result.charactersSkipped, 1);
  assert.equal(result.placesAdded, 2);
  assert.equal(result.placesSkipped, 1);
  assert.equal(result.chaptersAdded, 0);
  assert.equal(result.eventsAdded, 0);
  assert.equal(result.notesAdded, 0);
  assert.ok(result.firstCharacterId);
  assert.ok(result.firstPlaceId);
  assert.equal(result.firstChapterId, null);

  // Fiches existantes intactes.
  const elise = merged.characters.find((c) => c.id === 'perso-existant');
  assert.equal(elise.name, 'Élise Varenne');
  assert.equal(elise.description, 'Déjà là.');
  assert.equal(merged.characters.length, 3);
  const existingPlace = merged.places.find((p) => p.id === 'lieu-existant');
  assert.equal(existingPlace.name, 'LE PHARE');
  assert.equal(existingPlace.description, 'Déjà là.');
  assert.deepEqual(existingPlace.characterIds, ['perso-existant']);
  assert.equal(merged.places.length, 3);

  // Fiches importées : nouvel identifiant, contenu et image conservés.
  const nora = merged.characters.find((c) => c.name === 'Nora');
  const eliott = merged.characters.find((c) => c.name === 'Éliott');
  assert.ok(nora && eliott);
  assert.notEqual(nora.id, 'src-nora');
  assert.equal(result.firstCharacterId, nora.id);
  assert.equal(nora.image, IMAGE_B);
  assert.equal(nora.secret, 'Elle sait où est la lanterne.');
  assert.deepEqual(nora.traits, ['Têtue', 'Loyale']);
  assert.ok(merged.graph[nora.id]);
  assert.ok(merged.graph[eliott.id]);

  const phare = merged.places.find((p) => p.name === 'Le phare des Brumes');
  const port = merged.places.find((p) => p.name === 'Le port de Kerloc');
  assert.ok(phare && port);
  assert.notEqual(phare.id, 'src-phare');
  assert.equal(result.firstPlaceId, phare.id);
  assert.equal(phare.image, IMAGE_B);
  assert.equal(phare.ambiance, 'Vent et embruns.');
  // Le personnage déjà présent par son nom (Élise) est relié, comme les nouveaux.
  assert.deepEqual(new Set(phare.characterIds), new Set([nora.id, eliott.id, 'perso-existant']));
  assert.deepEqual(port.characterIds, [nora.id]);

  // Épingles sur la carte demandée uniquement.
  const main = merged.maps.find((m) => m.id === 'carte-principale');
  const secondary = merged.maps.find((m) => m.id === 'carte-secondaire');
  assert.equal(main.pins.length, 3);
  assert.deepEqual(new Set(main.pins.slice(1).map((p) => p.placeId)), new Set([phare.id, port.id]));
  for (const pin of main.pins) {
    assert.ok(pin.x >= 4 && pin.x <= 96 && pin.y >= 6 && pin.y <= 94);
  }
  assert.equal(new Set(main.pins.map((p) => `${p.x}:${p.y}`)).size, 3);
  assert.deepEqual(secondary.pins, []);

  // Le reste du projet n'a pas bougé.
  assert.equal(merged.chapters.length, 1);
  assert.equal(merged.chapters[0].title, 'Scène existante');
  assert.equal(merged.acts.length, 2);
  assert.equal(merged.events.length, 1);
  assert.equal(merged.notes.length, 1);
  assert.deepEqual(merged.relations, []);
  assert.deepEqual(merged.placeLinks, []);
  // Projet source intact.
  assert.equal(project.characters.length, 1);
  // Nettoyage stable.
  const cleaned = sanitizeProject(roundTrip(merged));
  assert.equal(cleaned.characters.length, 3);
  assert.equal(cleaned.places.length, 3);
  assert.equal(cleaned.maps.find((m) => m.id === 'carte-principale').pins.length, 3);
});

test('export partiel « personnages + lieux » puis import : même résultat, export global complet', () => {
  const project = targetProject();
  const partialFile = roundTrip(sourceExport(['characters', 'places']));
  const source = parseSectionImportPayload(partialFile);
  assert.equal(source.available.story, false);
  const { project: merged, result } = mergeSectionsIntoProject(
    project,
    source,
    { ...NONE, characters: true, places: true },
    'carte-principale',
  );
  assert.equal(result.charactersAdded, 2);
  assert.equal(result.placesAdded, 2);

  // L'export JSON du projet global contient les fiches importées, sans le reste du fichier source.
  const payload = roundTrip(createExportPayload(merged));
  const reread = parseImportPayload(payload);
  assert.equal(reread.sourceVersion, SCHEMA_VERSION);
  assert.deepEqual(
    reread.project.characters.map((c) => c.name).sort(),
    ['Nora', 'Éliott', 'Élise Varenne'].sort(),
  );
  assert.deepEqual(
    reread.project.places.map((p) => p.name).sort(),
    ['LE PHARE', 'Le phare des Brumes', 'Le port de Kerloc'].sort(),
  );
  const phare = reread.project.places.find((p) => p.name === 'Le phare des Brumes');
  const nora = reread.project.characters.find((c) => c.name === 'Nora');
  assert.ok(phare.characterIds.includes(nora.id));
  assert.ok(reread.project.maps.find((m) => m.id === 'carte-principale').pins.some((p) => p.placeId === phare.id));
  assert.equal(reread.project.chapters.length, 1);
  assert.equal(reread.project.acts.length, 2);
  assert.equal(reread.project.events.length, 1);
  assert.equal(reread.project.notes.length, 1);

  // Fichier partiel de fiches chargé dans un nouveau projet complet (import classique) : valide.
  const asFullProject = parseImportPayload(partialFile);
  assert.equal(asFullProject.project.characters.length, 3);
  assert.equal(asFullProject.project.places.length, 3);
  assert.equal(asFullProject.project.chapters.length, 0);
});

/* -------------------------------------------------------------------------- */
/* Import de la trame narrative                                               */
/* -------------------------------------------------------------------------- */

test('importe la trame narrative depuis un export partiel « trame » : actes, scènes et liens par nom', () => {
  // Projet cible qui possède déjà un personnage et un lieu du même nom.
  const project = makeProject({
    id: 'projet-trame',
    title: 'Roman en cours',
    acts: [
      { id: 'a1', title: 'Acte I — Les débuts', color: '#C4512F' },
      { id: 'a2', title: 'Acte II — Les épreuves', color: '#2E6B5C' },
    ],
    characters: [
      {
        id: 'perso-nora', name: 'Nora', role: 'protagoniste', tagline: '', age: '', description: '', motivation: '',
        secret: '', arc: '', traits: [], image: '', color: '#2E6658', createdAt: NOW, updatedAt: NOW,
      },
    ],
    places: [
      {
        id: 'lieu-phare', name: 'Le phare des Brumes', type: 'batiment', tagline: '', description: '', ambiance: '',
        image: '', color: '#B0562F', characterIds: [], createdAt: NOW, updatedAt: NOW,
      },
    ],
    chapters: [
      {
        id: 'scene-existante', actId: 'a1', order: 1, title: 'Scène existante', summary: '', status: 'termine',
        tension: 5, povId: 'perso-nora', characterIds: ['perso-nora'], location: '', placeId: '', image: '',
        createdAt: NOW, updatedAt: NOW,
      },
    ],
    maps: [{ id: 'carte-1', name: 'Carte du récit', description: '', theme: 'cote', pins: [], createdAt: NOW, updatedAt: NOW }],
    graph: { 'perso-nora': { x: 500, y: 320 } },
  });

  const sourceFile = roundTrip(sourceExport(['story']));
  const source = parseSectionImportPayload(sourceFile);
  assert.equal(source.available.story, true);
  assert.equal(source.available.characters, false);
  assert.equal(source.available.places, false);

  const { project: merged, result } = mergeSectionsIntoProject(project, source, { ...NONE, story: true });

  assert.equal(result.charactersAdded, 0);
  assert.equal(result.placesAdded, 0);
  assert.equal(result.chaptersAdded, 2);
  assert.equal(result.chaptersSkipped, 1);
  assert.equal(result.actsAdded, 1);
  assert.ok(result.firstChapterId);
  assert.equal(result.firstCharacterId, null);
  assert.equal(result.firstPlaceId, null);

  // Actes : « Acte I — Les débuts » est réutilisé, « Acte hors série » est ajouté.
  assert.equal(merged.acts.length, 3);
  assert.deepEqual(merged.acts.map((a) => a.title), ['Acte I — Les débuts', 'Acte II — Les épreuves', 'Acte hors série']);
  assert.equal(merged.acts[2].color, '#6D4A7A');

  // Scènes : 2 ajoutées après la scène existante, la scène en double est ignorée.
  assert.equal(merged.chapters.length, 3);
  const existing = merged.chapters.find((c) => c.id === 'scene-existante');
  assert.equal(existing.order, 1);
  assert.equal(existing.status, 'termine');
  const lanterne = merged.chapters.find((c) => c.title === 'Scène de la lanterne');
  const depart = merged.chapters.find((c) => c.title === 'Scène du départ');
  assert.ok(lanterne && depart);
  assert.equal(lanterne.actId, 'a1');
  assert.equal(depart.actId, merged.acts[2].id);
  assert.deepEqual(merged.chapters.map((c) => c.order), [1, 2, 3]);
  assert.equal(merged.chapters[1].title, 'Scène de la lanterne');
  assert.equal(merged.chapters[2].title, 'Scène du départ');
  assert.equal(lanterne.status, 'brouillon');
  assert.equal(lanterne.tension, 4);
  assert.equal(lanterne.summary, 'La lanterne s’allume.');
  assert.equal(lanterne.image, IMAGE_A);
  assert.equal(lanterne.location, 'Le phare des Brumes');
  // Liens par nom : Nora (existant), Élise (absente), lieu Le phare des Brumes (existant).
  assert.equal(lanterne.povId, 'perso-nora');
  assert.deepEqual(lanterne.characterIds, ['perso-nora']);
  assert.equal(lanterne.placeId, 'lieu-phare');
  // Deuxième scène : Éliott n'existe pas dans le projet, le lieu non plus.
  assert.equal(depart.povId, '');
  assert.deepEqual(depart.characterIds, []);
  assert.equal(depart.placeId, '');

  // Ni fiches ni autres sections ne sont importées.
  assert.equal(merged.characters.length, 1);
  assert.equal(merged.places.length, 1);
  assert.equal(merged.events.length, 0);
  assert.equal(merged.notes.length, 0);

  // Réimport du même fichier : seules les nouveautés comptent, la scène existante est un doublon.
  const again = mergeSectionsIntoProject(project, source, { ...NONE, story: true });
  assert.equal(again.result.chaptersAdded, 2);
  assert.equal(again.result.chaptersSkipped, 1);
  const third = mergeSectionsIntoProject(merged, source, { ...NONE, story: true });
  assert.equal(third.result.chaptersAdded, 0);
  assert.equal(third.result.chaptersSkipped, 3);
  assert.equal(third.result.actsAdded, 0);
  assert.equal(third.project, merged);
});

/* -------------------------------------------------------------------------- */
/* Import complet (toutes sections d'un export complet)                       */
/* -------------------------------------------------------------------------- */

test('importe toutes les sections d’un export complet et rattache tous les liens', () => {
  const project = targetProject();
  const source = parseSectionImportPayload(roundTrip(sourceExport()));
  const { project: merged, result } = mergeSectionsIntoProject(
    project,
    source,
    ALL,
    'carte-secondaire',
  );

  assert.equal(result.charactersAdded, 2);
  assert.equal(result.charactersSkipped, 1);
  assert.equal(result.placesAdded, 2);
  assert.equal(result.placesSkipped, 1);
  assert.equal(result.chaptersAdded, 2);
  assert.equal(result.chaptersSkipped, 1);
  assert.equal(result.actsAdded, 1);
  assert.equal(result.eventsAdded, 2);
  assert.equal(result.eventsSkipped, 1);
  assert.equal(result.notesAdded, 3);
  assert.equal(result.notesSkipped, 1);

  const nora = merged.characters.find((c) => c.name === 'Nora');
  const eliott = merged.characters.find((c) => c.name === 'Éliott');
  const phare = merged.places.find((p) => p.name === 'Le phare des Brumes');
  const port = merged.places.find((p) => p.name === 'Le port de Kerloc');
  assert.ok(nora && eliott && phare && port);

  // Trame : actes réutilisés par titre, nouvelle scène liée aux fiches importées.
  const lanterne = merged.chapters.find((c) => c.title === 'Scène de la lanterne');
  const depart = merged.chapters.find((c) => c.title === 'Scène du départ');
  assert.ok(lanterne && depart);
  assert.equal(lanterne.actId, 'a1');
  assert.equal(depart.actId, merged.acts.find((a) => a.title === 'Acte hors série').id);
  assert.equal(lanterne.povId, nora.id);
  assert.deepEqual(new Set(lanterne.characterIds), new Set([nora.id, 'perso-existant']));
  assert.equal(lanterne.placeId, phare.id);
  assert.equal(lanterne.image, IMAGE_A);
  assert.deepEqual(depart.characterIds, [eliott.id]);
  assert.equal(depart.placeId, port.id);
  assert.deepEqual(merged.chapters.map((c) => c.title), ['Scène existante', 'Scène de la lanterne', 'Scène du départ']);

  // Chronologie : ajoutée après l'événement existant, chapitre/lieu/personnages reliés par nom.
  assert.equal(merged.events.length, 3);
  const tempete = merged.events.find((e) => e.title === 'La tempête');
  const departEvt = merged.events.find((e) => e.title === 'Le départ');
  assert.ok(tempete && departEvt);
  const existingEvt = merged.events.find((e) => e.id === 'evt-existant');
  assert.equal(existingEvt.narrativePosition, 1);
  assert.ok(tempete.narrativePosition > 1 && departEvt.narrativePosition > tempete.narrativePosition);
  assert.equal(tempete.chapterId, lanterne.id);
  assert.equal(tempete.placeId, phare.id);
  assert.deepEqual(tempete.characterIds, [nora.id]);
  assert.equal(departEvt.chapterId, depart.id);
  assert.equal(departEvt.placeId, port.id);
  assert.deepEqual(departEvt.characterIds, [eliott.id]);
  assert.equal(tempete.dateLabel, 'Novembre 2020');

  // Notes : liens vers personnage / scène retrouvés par nom, doublon ignoré.
  const notePhare = merged.notes.find((n) => n.title === 'Idée de phare');
  const noteScene = merged.notes.find((n) => n.title === 'Note de scène');
  const noteExistante = merged.notes.find((n) => n.title === 'Note de la scène existante');
  assert.ok(notePhare && noteScene && noteExistante);
  assert.equal(notePhare.linkedType, 'character');
  assert.equal(notePhare.linkedId, nora.id);
  assert.equal(notePhare.pinned, true);
  assert.equal(notePhare.color, 'butter');
  assert.equal(noteScene.linkedType, 'chapter');
  assert.equal(noteScene.linkedId, lanterne.id);
  assert.equal(noteExistante.linkedType, 'chapter');
  assert.equal(noteExistante.linkedId, 'c1');
  assert.equal(merged.notes.length, 4);

  // Les lieux importés vont sur la carte demandée.
  const secondary = merged.maps.find((m) => m.id === 'carte-secondaire');
  assert.deepEqual(new Set(secondary.pins.map((p) => p.placeId)), new Set([phare.id, port.id]));
  assert.equal(merged.maps.find((m) => m.id === 'carte-principale').pins.length, 1);

  // Les relations entre personnages restent hors import (seulement dans le projet existant).
  assert.deepEqual(merged.relations, []);

  // Projet source intact.
  assert.equal(project.chapters.length, 1);
  assert.equal(project.events.length, 1);
  assert.equal(project.notes.length, 1);

  // Le projet fusionné reste valide et complet : nettoyage sans perte, export fidèle.
  const cleaned = sanitizeProject(roundTrip(merged));
  assert.ok(cleaned);
  assert.equal(cleaned.chapters.length, 3);
  assert.equal(cleaned.events.length, 3);
  assert.equal(cleaned.notes.length, 4);
  assert.equal(cleaned.characters.length, 3);
  assert.equal(cleaned.places.length, 3);
  assert.equal(cleaned.acts.length, 3);
  const notePhareCleaned = cleaned.notes.find((n) => n.title === 'Idée de phare');
  assert.equal(notePhareCleaned.linkedId, nora.id);
  const exportBack = parseImportPayload(roundTrip(createExportPayload(merged))).project;
  assert.equal(exportBack.chapters.length, 3);
  assert.equal(exportBack.events.length, 3);
  assert.equal(exportBack.notes.length, 4);
  assert.equal(exportBack.relations.length, 0);

  // Deuxième import du même fichier : tout est déjà là, rien ne change.
  const again = mergeSectionsIntoProject(merged, source, ALL);
  assert.equal(again.project, merged);
  assert.equal(again.result.charactersAdded, 0);
  assert.equal(again.result.placesAdded, 0);
  assert.equal(again.result.chaptersAdded, 0);
  assert.equal(again.result.eventsAdded, 0);
  assert.equal(again.result.notesAdded, 0);
  assert.equal(again.result.charactersSkipped, 3);
  assert.equal(again.result.placesSkipped, 3);
  assert.equal(again.result.chaptersSkipped, 3);
  assert.equal(again.result.eventsSkipped, 3);
  assert.equal(again.result.notesSkipped, 4);
  assert.equal(again.result.actsAdded, 0);
});

test('importe chronologie et notes seules, avec liens existants ou retirés', () => {
  const project = targetProject();
  const source = parseSectionImportPayload(roundTrip(sourceExport(['timeline', 'notes'])));

  // Chronologie + notes cochées, fiches et trame non cochées.
  const { project: merged, result } = mergeSectionsIntoProject(project, source, {
    ...NONE,
    timeline: true,
    notes: true,
  });
  assert.equal(result.charactersAdded, 0);
  assert.equal(result.placesAdded, 0);
  assert.equal(result.chaptersAdded, 0);
  assert.equal(result.eventsAdded, 2);
  assert.equal(result.eventsSkipped, 1);
  assert.equal(result.notesAdded, 3);
  assert.equal(result.notesSkipped, 1);
  // Le chapitre de la tempête n'existe pas dans le projet : le lien est retiré.
  const tempete = merged.events.find((e) => e.title === 'La tempête');
  assert.equal(tempete.chapterId, '');
  assert.equal(tempete.placeId, '');
  assert.deepEqual(tempete.characterIds, []);
  assert.ok(tempete.narrativePosition > 1);
  // Les notes ne trouvent ni Nora ni la scène : leurs liens sont retirés, le reste est conservé.
  const notePhare = merged.notes.find((n) => n.title === 'Idée de phare');
  assert.equal(notePhare.linkedType, '');
  assert.equal(notePhare.linkedId, '');
  assert.equal(notePhare.pinned, true);
  assert.equal(notePhare.content, 'Une lumière qui clignote.');
  const noteScene = merged.notes.find((n) => n.title === 'Note de scène');
  assert.equal(noteScene.linkedType, '');
  assert.equal(noteScene.linkedId, '');
  assert.equal(merged.chapters.length, 1);
  assert.equal(merged.characters.length, 1);
  assert.equal(merged.places.length, 1);

  // Tout décoché : projet inchangé, résultat vide.
  const none = mergeSectionsIntoProject(project, source, NONE);
  assert.equal(none.project, project);
  assert.deepEqual(none.result, EMPTY_SECTION_IMPORT_RESULT);
});

test('les lieux sans carte ciblée vont sur la première carte, ou sur une carte créée au besoin', () => {
  const project = targetProject();
  const source = parseSectionImportPayload(roundTrip(sourceExport(['places'])));
  const unknownMap = mergeSectionsIntoProject(
    project,
    source,
    { ...NONE, places: true },
    'carte-disparue',
  );
  assert.equal(unknownMap.project.maps.find((m) => m.id === 'carte-principale').pins.length, 3);

  const noMaps = { ...project, maps: [] };
  const rebuilt = mergeSectionsIntoProject(noMaps, source, { ...NONE, places: true });
  assert.equal(rebuilt.result.placesAdded, 2);
  assert.equal(rebuilt.project.maps.length, 1);
  assert.equal(rebuilt.project.maps[0].name, 'Carte du récit');
  assert.equal(rebuilt.project.maps[0].pins.length, 2);
});
