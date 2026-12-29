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
  // Les lieux sont posés sur une carte par défaut, avec des positions valides et bornées.
  assert.equal(outcome.project.maps.length, 1);
  assert.equal(outcome.project.maps[0].theme, 'cote');
  assert.equal(outcome.project.maps[0].pins.length, outcome.project.places.length);
  assert.deepEqual(outcome.project.placeLinks, []);
  for (const pin of outcome.project.maps[0].pins) {
    assert.ok(pin.x >= 4 && pin.x <= 96);
    assert.ok(pin.y >= 6 && pin.y <= 94);
    assert.equal(outcome.project.places.some((place) => place.id === pin.placeId), true);
  }
  for (const place of outcome.project.places) {
    assert.equal('x' in place, false);
    assert.equal('y' in place, false);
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
      first.places[0],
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
        characterIds: ['p1'],
      },
    ],
    maps: [
      {
        id: 'carte-recit',
        name: 'Carte du récit',
        description: '',
        theme: 'cote',
        pins: [
          { placeId: 'lieu-phare', x: 81.25, y: 62.5 },
          { placeId: first.places[0].id, x: 20, y: 70 },
        ],
        createdAt: first.maps[0].createdAt,
        updatedAt: first.maps[0].updatedAt,
      },
      {
        id: 'carte-port',
        name: 'Le port',
        description: 'Vue rapprochée du port.',
        theme: 'ville',
        pins: [{ placeId: 'lieu-phare', x: 44, y: 30 }],
        createdAt: first.maps[0].createdAt,
        updatedAt: first.maps[0].updatedAt,
      },
    ],
    placeLinks: [
      {
        id: 'liend-1',
        fromId: 'lieu-phare',
        toId: first.places[0].id,
        type: 'route',
        label: 'Chemin des douaniers',
        createdAt: NOW,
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
      maps: [
        {
          id: 'carte-future',
          name: '  Carte future  ',
          theme: 'inconnu',
          pins: [
            { placeId: 'l1', x: 500, y: -40 },
            { placeId: 'l1', x: 10, y: 10 },
            { placeId: 'absent', x: 20, y: 20 },
            { placeId: 'l2', x: 'abc', y: 50 },
          ],
        },
        { id: 'carte-future', name: '   ', pins: [] },
      ],
      placeLinks: [
        { id: 'k1', fromId: 'l1', toId: 'l2', type: 'route', label: '  Route  ', champFutur: 1 },
        { id: 'k2', fromId: 'l2', toId: 'l1', type: 'route' },
        { id: 'k3', fromId: 'l1', toId: 'l1', type: 'route' },
        { id: 'k4', fromId: 'l1', toId: 'absent', type: 'route' },
        { id: 'k5', fromId: 'l2', toId: 'absent', type: 'inconnu' },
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
  assert.deepEqual(outcome.project.places[0].characterIds, ['p1']);
  assert.equal(outcome.project.chapters[0].placeId, 'l1');
  assert.equal(outcome.project.places[1].name, 'Lieu sans nom');
  // Les cartes futures sont normalisées (thème, épingles bornées, doublons, id unique).
  assert.equal(outcome.project.maps.length, 2);
  assert.equal(outcome.project.maps[0].name, 'Carte future');
  assert.equal(outcome.project.maps[0].theme, 'cote');
  assert.deepEqual(
    outcome.project.maps[0].pins.map((pin) => pin.placeId),
    ['l1', 'l2'],
  );
  assert.equal(outcome.project.maps[0].pins[0].x, 96);
  assert.equal(outcome.project.maps[0].pins[0].y, 6);
  assert.ok(outcome.project.maps[0].pins[1].x >= 4 && outcome.project.maps[0].pins[1].x <= 96);
  assert.equal(outcome.project.maps[1].name, 'Carte sans nom');
  assert.notEqual(outcome.project.maps[1].id, 'carte-future');
  // Un seul lien valide par paire de lieux.
  assert.equal(outcome.project.placeLinks.length, 1);
  assert.equal(outcome.project.placeLinks[0].label, 'Route');
  assert.equal(outcome.project.placeLinks[0].type, 'route');
  // Un export re-créé repart proprement dans la version courante.
  const reexport = createExportPayload(outcome.project);
  assert.equal(reexport.version, SCHEMA_VERSION);
  assert.equal(reexport.project.schemaVersion, SCHEMA_VERSION);
});

test('les liens cassés et données invalides sont nettoyés', () => {
  const project = sanitizeProject(
    oldProject({
      schemaVersion: SCHEMA_VERSION,
      places: [
        { id: 'l1', name: 'Lieu', type: 'ville', characterIds: ['p1', 'inconnu'] },
        { id: 'l2', name: 'Autre lieu', type: 'autre' },
      ],
      maps: [
        {
          id: 'carte-ok',
          name: '   ',
          theme: 'zzz',
          pins: [
            { placeId: 'l1', x: 50, y: 50 },
            { placeId: 'l1', x: 20, y: 20 },
            { placeId: 'inconnu', x: 30, y: 30 },
            { placeId: 'l2', x: 999, y: -5 },
          ],
        },
      ],
      placeLinks: [
        { fromId: 'l1', toId: 'l2', type: 'zzz', label: '  ' },
        { fromId: 'l2', toId: 'l1', type: 'route' },
        { fromId: 'l1', toId: 'l1', type: 'route' },
        { fromId: 'l1', toId: 'inconnu', type: 'route' },
      ],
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
  // Cartes : nom et thème par défaut, épingles bornées et sans doublon.
  assert.equal(project.maps.length, 1);
  assert.equal(project.maps[0].name, 'Carte sans nom');
  assert.equal(project.maps[0].theme, 'cote');
  assert.deepEqual(project.maps[0].pins, [
    { placeId: 'l1', x: 50, y: 50 },
    { placeId: 'l2', x: 96, y: 6 },
  ]);
  assert.equal(project.placeLinks.length, 1);
  assert.equal(project.placeLinks[0].type, 'autre');
  assert.equal(project.placeLinks[0].label, '');
  assert.ok(project.placeLinks[0].id);

  // Sans carte exploitable, une carte par défaut est reconstituée avec tous les lieux.
  const rebuilt = sanitizeProject(
    oldProject({
      schemaVersion: SCHEMA_VERSION,
      places: [{ id: 'l1', name: 'Lieu', type: 'ville', x: 30, y: 40 }],
      maps: [],
      placeLinks: [],
    }),
  );
  assert.ok(rebuilt);
  assert.equal(rebuilt.maps.length, 1);
  assert.equal(rebuilt.maps[0].name, 'Carte du récit');
  assert.deepEqual(rebuilt.maps[0].pins, [{ placeId: 'l1', x: 30, y: 40 }]);
});

test('une sauvegarde locale v2 (lieux en x/y, sans cartes) est migrée sans perte', () => {
  const v2project = {
    ...oldProject({ schemaVersion: 2 }),
    places: [
      { id: 'lieu-gare', name: 'Gare', type: 'batiment', x: 15, y: 34, characterIds: ['p1'], createdAt: NOW, updatedAt: NOW },
      { id: 'lieu-phare', name: 'Phare', type: 'batiment', x: 84, y: 58, characterIds: [], createdAt: NOW, updatedAt: NOW },
      { id: 'lieu-sans-coord', name: 'Sans coordonnées', type: 'autre', characterIds: [], createdAt: NOW, updatedAt: NOW },
    ],
    chapters: oldProject().chapters.map((chapter) => ({ ...chapter, placeId: '' })),
    events: oldProject().events.map((event) => ({ ...event, placeId: '' })),
  };
  // 1. Sauvegarde locale « trame.workspace.v1 » écrite par la version 1.3.0.
  const restored = restoreWorkspace({ version: 2, projects: [v2project], activeProjectId: 'projet-v1' });
  assert.ok(restored);
  const project = restored.projects[0];
  assert.equal(project.schemaVersion, SCHEMA_VERSION);
  assert.equal(project.title, 'Ancien projet');
  assert.equal(project.places.length, 3);
  assert.equal('x' in project.places[0], false);
  assert.equal('y' in project.places[0], false);
  assert.equal(project.maps.length, 1);
  assert.equal(project.maps[0].name, 'Carte du récit');
  assert.equal(project.maps[0].theme, 'cote');
  assert.deepEqual(project.maps[0].pins.slice(0, 2), [
    { placeId: 'lieu-gare', x: 15, y: 34 },
    { placeId: 'lieu-phare', x: 84, y: 58 },
  ]);
  const third = project.maps[0].pins[2];
  assert.equal(third.placeId, 'lieu-sans-coord');
  assert.ok(third.x >= 4 && third.x <= 96 && third.y >= 6 && third.y <= 94);
  assert.deepEqual(project.placeLinks, []);
  // La réécriture reste stable (aucune perte au rechargement suivant).
  const saved = serializeWorkspace(restored.projects, restored.activeProjectId);
  assert.equal(saved.version, 3);
  assert.deepEqual(restoreWorkspace(JSON.parse(JSON.stringify(saved))), restored);

  // 2. Export de fichier v1.3.0 (version 2) : mêmes positions, schéma 3.
  const outcome = parseImportPayload({
    format: 'trame-project',
    version: 2,
    appVersion: '1.3.0',
    exportedAt: '2026-01-01T00:00:00.000Z',
    project: v2project,
  });
  assert.equal(outcome.sourceVersion, 2);
  assert.equal(outcome.migratedFrom, 2);
  assert.equal(outcome.project.maps[0].pins.length, 3);
  assert.deepEqual(outcome.project.maps[0].pins[0], { placeId: 'lieu-gare', x: 15, y: 34 });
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
  assert.equal(restored.projects[0].maps.length, 1);
  assert.equal(restored.projects[0].maps[0].pins.length, 2);
  assert.deepEqual(restored.projects[0].placeLinks, []);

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
