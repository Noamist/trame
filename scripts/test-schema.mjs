/**
 * Vérifie la compatibilité des exports, imports et sauvegardes entre versions.
 * Lancement : node --test scripts/test-schema.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_VERSION,
  SCHEMA_VERSION,
  createExportPayload,
  parseImportPayload,
  restoreWorkspace,
  sanitizeProject,
  serializeWorkspace,
} from '../src/lib/migrations.ts';

const NOW = 1_700_000_000_000;

function oldProject(overrides = {}) {
  return {
    id: 'projet-v1',
    title: 'Ancien projet',
    genre: 'Fantasy',
    synopsis: 'Écrit avec la première version.',
    coverTheme: 'prune',
    coverImage: '',
    createdAt: NOW,
    updatedAt: NOW,
    acts: [{ id: 'a1', title: 'Acte I — Début', color: '#C4512F' }],
    chapters: [
      {
        id: 'c1',
        actId: 'a1',
        order: 1,
        title: 'Le départ',
        summary: '',
        status: 'brouillon',
        tension: 3,
        povId: 'p1',
        characterIds: ['p1'],
        location: 'Gare de Lyon',
        image: '',
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'c2',
        actId: 'a1',
        order: 2,
        title: 'Le retour',
        summary: '',
        status: 'idee',
        tension: 4,
        povId: '',
        characterIds: [],
        location: 'gare de lyon',
        image: '',
        createdAt: NOW,
        updatedAt: NOW,
      },
      {
        id: 'c3',
        actId: 'a1',
        order: 3,
        title: 'La forêt',
        summary: '',
        status: 'idee',
        tension: 2,
        povId: '',
        characterIds: [],
        location: 'Bois des Murmures',
        image: '',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    characters: [
      {
        id: 'p1',
        name: 'Nora',
        role: 'protagoniste',
        tagline: '',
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
    relations: [],
    events: [
      {
        id: 'e1',
        title: 'L’incendie',
        description: '',
        date: '1999-05-01',
        dateLabel: '',
        endDate: '',
        type: 'intrigue',
        location: 'Bois des Murmures',
        chapterId: 'c3',
        characterIds: ['p1'],
        narrativePosition: 1,
        image: '',
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    notes: [],
    graph: { p1: { x: 500, y: 320 } },
    ...overrides,
  };
}

test('un export v1 (sans lieux) s’importe et crée les fiches lieux', () => {
  const file = { format: 'trame-project', version: 1, exportedAt: '2026-01-01T00:00:00.000Z', project: oldProject() };
  const outcome = parseImportPayload(file);
  assert.equal(outcome.sourceVersion, 1);
  assert.equal(outcome.migratedFrom, 1);
  assert.equal(outcome.future, false);
  assert.equal(outcome.project.schemaVersion, SCHEMA_VERSION);

  // Les lieux sont déduits des textes libres, sans doublon de casse.
  const names = outcome.project.places.map((place) => place.name).sort();
  assert.deepEqual(names, ['Bois des Murmures', 'Gare de Lyon']);
  const gare = outcome.project.places.find((place) => place.name === 'Gare de Lyon');
  assert.ok(gare);
  assert.equal(outcome.project.chapters.find((c) => c.id === 'c1').placeId, gare.id);
  assert.equal(outcome.project.chapters.find((c) => c.id === 'c2').placeId, gare.id);
  const bois = outcome.project.places.find((place) => place.name === 'Bois des Murmures');
  assert.equal(outcome.project.chapters.find((c) => c.id === 'c3').placeId, bois.id);
  assert.equal(outcome.project.events[0].placeId, bois.id);
  assert.deepEqual(bois.characterIds, ['p1']);
  // Les positions sont valides et bornées.
  for (const place of outcome.project.places) {
    assert.ok(place.x >= 4 && place.x <= 96);
    assert.ok(place.y >= 6 && place.y <= 94);
  }
});

test('les anciens exports sans en-tête et les projets bruts restent lisibles', () => {
  const bare = parseImportPayload(oldProject());
  assert.equal(bare.sourceVersion, 1);
  assert.equal(bare.project.title, 'Ancien projet');
  assert.equal(bare.project.places.length, 2);

  const legacyEnvelope = parseImportPayload({ project: oldProject({ places: [] }), version: 1 });
  assert.equal(legacyEnvelope.project.title, 'Ancien projet');
});

test('un export de la version courante fait un aller-retour fidèle', () => {
  const first = parseImportPayload(oldProject()).project;
  const withPlace = {
    ...first,
    places: [
      {
        ...first.places[0],
        id: 'lieu-phare',
        name: 'Le Phare',
        type: 'batiment',
        tagline: 'Au bout de la jetée',
        description: 'Un phare isolé.',
        ambiance: 'Vent et embruns.',
        image: 'data:image/webp;base64,AAAA',
        color: '#3F6285',
        x: 81.25,
        y: 62.5,
        characterIds: ['p1'],
      },
    ],
    chapters: first.chapters.map((chapter, index) => ({ ...chapter, placeId: index === 0 ? 'lieu-phare' : '' })),
    events: first.events.map((event) => ({ ...event, placeId: '' })),
  };
  const payload = createExportPayload(withPlace);
  assert.equal(payload.format, 'trame-project');
  assert.equal(payload.version, SCHEMA_VERSION);
  assert.equal(payload.appVersion, APP_VERSION);
  // Passage par JSON comme un vrai fichier.
  const outcome = parseImportPayload(JSON.parse(JSON.stringify(payload)));
  assert.equal(outcome.sourceVersion, SCHEMA_VERSION);
  assert.equal(outcome.migratedFrom, null);
  assert.equal(outcome.future, false);
  assert.deepEqual(outcome.project, { ...withPlace, schemaVersion: SCHEMA_VERSION });
});

test('un export d’une version plus récente est adapté sans planter', () => {
  const future = {
    format: 'trame-project',
    version: 99,
    project: oldProject({
      schemaVersion: 99,
      places: [
        { id: 'l1', name: 'Nouveau lieu', type: 'type-inconnu', x: 500, y: -40, characterIds: ['p1', 'disparu'], nouveauchamp: true },
        { id: 'l2', name: '  ', x: 'abc' },
      ],
      chapters: oldProject().chapters.map((chapter) => ({ ...chapter, placeId: 'l1', couleurFuture: '#000' })),
      evenementsFuturs: [{ id: 'x' }],
    }),
  };
  const outcome = parseImportPayload(future);
  assert.equal(outcome.future, true);
  assert.equal(outcome.sourceVersion, 99);
  assert.equal(outcome.migratedFrom, null);
  assert.equal(outcome.project.places[0].type, 'autre');
  assert.equal(outcome.project.places[0].x, 96);
  assert.equal(outcome.project.places[0].y, 6);
  assert.deepEqual(outcome.project.places[0].characterIds, ['p1']);
  assert.equal(outcome.project.chapters[0].placeId, 'l1');
  assert.equal(outcome.project.places[1].name, 'Lieu sans nom');
  assert.equal(outcome.project.places[1].x >= 4 && outcome.project.places[1].x <= 96, true);
  // Un export re-créé repart proprement dans la version courante.
  const reexport = createExportPayload(outcome.project);
  assert.equal(reexport.version, SCHEMA_VERSION);
  assert.equal(reexport.project.schemaVersion, SCHEMA_VERSION);
});

test('les liens cassés et données invalides sont nettoyés', () => {
  const project = sanitizeProject(
    oldProject({
      schemaVersion: SCHEMA_VERSION,
      places: [{ id: 'l1', name: 'Lieu', type: 'ville', x: 50, y: 50, characterIds: ['p1', 'inconnu'] }],
      chapters: oldProject().chapters.map((chapter) => ({ ...chapter, placeId: 'lieu-inexistant' })),
      events: [{ ...oldProject().events[0], placeId: 'l1', characterIds: ['inconnu'] }],
      relations: [{ id: 'r1', fromId: 'p1', toId: 'absent', type: 'alliance', label: '', strength: 9, createdAt: NOW }],
      notes: [{ id: 'n1', title: 'Note', linkedType: 'character', linkedId: 'absent', category: 'zzz', color: 'zzz' }],
    }),
  );
  assert.ok(project);
  assert.equal(project.chapters[0].placeId, '');
  assert.equal(project.events[0].placeId, 'l1');
  assert.deepEqual(project.places[0].characterIds, ['p1']);
  assert.equal(project.relations.length, 0);
  assert.equal(project.notes[0].linkedType, '');
  assert.equal(project.notes[0].category, 'idee');
  assert.equal(project.notes[0].color, 'paper');
});

test('un fichier illisible ou sans titre est refusé avec un message clair', () => {
  assert.throws(() => parseImportPayload(null), /projet Trame lisible/);
  assert.throws(() => parseImportPayload({ format: 'trame-project', version: 2, project: {} }), /projet Trame lisible/);
  assert.throws(() => parseImportPayload({ hello: 'world' }), /projet Trame lisible/);
  assert.equal(sanitizeProject({ title: '   ' }), null);
});

test('le stockage local v1 est restauré et réécrit en version courante', () => {
  const stored = { version: 1, projects: [oldProject()], activeProjectId: 'projet-v1' };
  const restored = restoreWorkspace(stored);
  assert.ok(restored);
  assert.equal(restored.activeProjectId, 'projet-v1');
  assert.equal(restored.projects[0].places.length, 2);
  assert.equal(restored.projects[0].schemaVersion, SCHEMA_VERSION);

  const saved = serializeWorkspace(restored.projects, restored.activeProjectId);
  assert.equal(saved.version, SCHEMA_VERSION);
  const again = restoreWorkspace(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(again, restored);

  // Stockage vide, projet sans titre, ou structure inconnue.
  const empty = restoreWorkspace({ version: 2, projects: [{ title: '' }], activeProjectId: null });
  assert.deepEqual(empty, { projects: [], activeProjectId: null });
  assert.equal(restoreWorkspace({ nimporte: 'quoi' }), null);
  assert.equal(restoreWorkspace(null), null);
});
