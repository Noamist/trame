/**
 * Vérifie le partage en lecture seule : encodage/décodage du lien, nettoyage
 * des codes, verrouillage par catégorie, carte ou champ, et comptages.
 * Lancement : node --test scripts/test-reader.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCHEMA_VERSION, sanitizeProject } from '../src/lib/migrations.ts';
import {
  READER_FORMAT,
  READER_LINK_TARGET_LENGTH,
  READER_LINK_WARN_LENGTH,
  buildReaderUrl,
  createReaderAccess,
  createReaderPayload,
  decodeReaderPayload,
  describeUnlockedTargets,
  embeddedImageCount,
  embeddedImageSize,
  encodeReaderPayload,
  finalizeReaderConfig,
  fingerprintToken,
  generateReaderCode,
  hasLockedTargets,
  indexProject,
  isReaderFilePayload,
  normalizeReaderCode,
  parseReaderHash,
  parseReaderPayload,
  readerCounts,
  readerFileName,
  sanitizeReaderConfig,
  stripEmbeddedImages,
  targetKey,
} from '../src/lib/reader.ts';
import {
  READER_IMAGE_MIN_QUALITY,
  READER_IMAGE_PROFILES,
  READER_IMAGE_QUALITY,
  isRasterDataImage,
  mapProjectImages,
  optimizeReaderProject,
} from '../src/lib/readerImages.ts';
import {
  clearReaderDocument,
  hasStoredReaderDocument,
  loadReaderDocument,
  storeReaderDocument,
} from '../src/lib/readerDocument.ts';

const NOW = 1_700_000_000_000;

function makeProject(overrides = {}) {
  const project = sanitizeProject(
    {
      id: 'projet-test',
      schemaVersion: 2,
      title: 'Le Phare',
      genre: 'Policier & mystère',
      synopsis: 'Résumé public.',
      coverTheme: 'nuit',
      coverImage: 'data:image/webp;base64,AAAA',
      createdAt: NOW,
      updatedAt: NOW,
      acts: [{ id: 'a1', title: 'Acte I — La marée', color: '#C4512F' }],
      chapters: [
        {
          id: 'c1',
          actId: 'a1',
          order: 1,
          title: 'L’arrivée',
          summary: 'Élise arrive à Valmore.',
          status: 'termine',
          tension: 2,
          povId: 'p1',
          characterIds: ['p1', 'p2'],
          location: 'Gare de Valmore',
          placeId: 'l1',
          image: 'data:image/webp;base64,BBBB',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'c2',
          actId: 'a1',
          order: 2,
          title: 'La lanterne',
          summary: 'Une lumière apparaît dans le phare.',
          status: 'brouillon',
          tension: 4,
          povId: '',
          characterIds: ['p2'],
          location: 'Le Phare',
          placeId: 'l2',
          image: 'https://example.com/lanterne.jpg',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      characters: [
        {
          id: 'p1',
          name: 'Élise Varenne',
          role: 'protagoniste',
          tagline: 'Archiviste revenue au pays.',
          age: '32 ans',
          description: 'Revenue à Valmore pour les archives.',
          motivation: 'Comprendre le passé de son père.',
          secret: 'Elle est la fille du gardien.',
          arc: 'De la méfiance à la vérité.',
          traits: ['tenace', 'discrète'],
          image: 'data:image/webp;base64,CCCC',
          color: '#B84A2B',
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'p2',
          name: 'Tobias',
          role: 'secondaire',
          tagline: '',
          age: '',
          description: '',
          motivation: '',
          secret: 'Il a vu la lanterne.',
          arc: '',
          traits: [],
          image: '',
          color: '#2E6658',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      places: [
        {
          id: 'l1',
          name: 'Gare de Valmore',
          type: 'ville',
          tagline: 'Point d’arrivée',
          description: 'Une petite gare balayée par la pluie.',
          ambiance: 'Pluie fine et valises.',
          image: '',
          color: '#3B6488',
          x: 50,
          y: 50,
          characterIds: ['p1'],
          createdAt: NOW,
          updatedAt: NOW,
        },
        {
          id: 'l2',
          name: 'Le Phare',
          type: 'batiment',
          tagline: '',
          description: '',
          ambiance: '',
          image: 'data:image/webp;base64,DDDD',
          color: '#B0562F',
          x: 82,
          y: 28,
          characterIds: [],
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      relations: [
        {
          id: 'r1',
          fromId: 'p1',
          toId: 'p2',
          type: 'alliance',
          label: 'Ils enquêtent ensemble',
          strength: 2,
          createdAt: NOW,
        },
      ],
      events: [
        {
          id: 'e1',
          title: 'La lumière du phare',
          description: 'Une lanterne s’allume chaque nuit.',
          date: '1927-01-10',
          dateLabel: '',
          endDate: '',
          type: 'intrigue',
          location: 'Le Phare',
          placeId: 'l2',
          chapterId: 'c2',
          characterIds: ['p1'],
          narrativePosition: 1,
          image: '',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      notes: [
        {
          id: 'n1',
          title: 'Le mot de la fin',
          content: 'À tester à voix haute après le chapitre 9.',
          category: 'idee',
          color: 'butter',
          pinned: true,
          linkedType: 'chapter',
          linkedId: 'c2',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      graph: {},
      ...overrides,
    },
    2,
  );
  assert.ok(project, 'le projet de test doit être valide');
  return project;
}

function makeConfig() {
  return {
    codes: [
      { id: 'k1', value: 'PHARE-1927', label: 'Acte I' },
      { id: 'k2', value: 'Secret d’Élise', label: 'Secrets' },
    ],
    locks: [
      { target: { type: 'category', category: 'story' }, codeId: 'k1' },
      { target: { type: 'card', kind: 'character', id: 'p2' }, codeId: 'k1' },
      { target: { type: 'field', kind: 'project', id: 'project', field: 'synopsis' }, codeId: 'k2' },
      { target: { type: 'field', kind: 'character', id: 'p1', field: 'secret' }, codeId: 'k2' },
      { target: { type: 'field', kind: 'note', id: 'n1', field: 'content' }, codeId: 'k1' },
    ],
  };
}

test('normalisation des codes et génération lisible', () => {
  assert.equal(normalizeReaderCode('phare-1927'), 'PHARE1927');
  assert.equal(normalizeReaderCode('  Secret d’Élise '), 'SECRETDELISE');
  assert.equal(normalizeReaderCode('—'), '');
  const code = generateReaderCode(['K7M-4PQ']);
  assert.match(code, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
  assert.notEqual(normalizeReaderCode(code), normalizeReaderCode('K7M-4PQ'));
  // Plusieurs générations restent distinctes.
  const codes = [];
  for (let i = 0; i < 20; i += 1) {
    const next = generateReaderCode(codes);
    codes.push(next);
    assert.equal(new Set(codes.map(normalizeReaderCode)).size, codes.length);
  }
});

test('nettoyage de la configuration : doublons, cibles et codes inconnus', () => {
  const project = makeProject();
  const clean = sanitizeReaderConfig(project, {
    codes: [
      { id: 'a', value: ' PHARE-1 ', label: ' Premier ' },
      { id: 'b', value: 'phare 1', label: 'Doublon' }, // même code normalisé
      { id: 'c', value: '   ', label: 'Vide' },
      { id: 'd', value: 'SECRET', label: '' },
      { id: 'a', value: 'AUTRE', label: 'Identifiant réutilisé' },
    ],
    locks: [
      { target: { type: 'card', kind: 'character', id: 'p2' }, codeId: 'b' }, // doublon → remappé vers a
      { target: { type: 'card', kind: 'character', id: 'p2' }, codeId: 'd' }, // même contenu, autre code : conservé
      { target: { type: 'card', kind: 'character', id: 'p2' }, codeId: 'a' }, // même contenu + même code : écarté
      { target: { type: 'card', kind: 'character', id: 'inconnu' }, codeId: 'a' },
      { target: { type: 'field', kind: 'character', id: 'p1', field: 'inexistant' }, codeId: 'd' },
      { target: { type: 'category', category: 'notes' }, codeId: 'zzz' },
      { target: { type: 'card', kind: 'scene', id: 'c1' }, codeId: 'd', extra: true },
      'pas un verrou',
    ],
  });
  assert.equal(clean.codes.length, 2);
  assert.deepEqual(clean.codes[0], { id: 'a', value: 'PHARE-1', label: 'Premier' });
  assert.deepEqual(clean.codes[1], { id: 'd', value: 'SECRET', label: '' });
  assert.equal(clean.locks.length, 3);
  assert.equal(clean.locks[0].codeId, 'a'); // le doublon b pointe vers a
  assert.equal(clean.locks[1].codeId, 'd');
  assert.deepEqual(clean.locks[1].target, { type: 'card', kind: 'character', id: 'p2' });
  assert.equal(clean.locks[2].codeId, 'd');
  assert.deepEqual(clean.locks[2].target, { type: 'card', kind: 'scene', id: 'c1' });

  // Sans verrou associé, un code disparaît de la configuration finale.
  const final = finalizeReaderConfig(project, {
    codes: [{ id: 'x', value: 'INUTILE', label: '' }, { id: 'y', value: 'UTILE', label: '' }],
    locks: [{ target: { type: 'category', category: 'places' }, codeId: 'y' }],
  });
  assert.deepEqual(final.codes.map((code) => code.id), ['y']);

  // Configuration illisible : résultat vide, sans plantage.
  assert.deepEqual(sanitizeReaderConfig(project, null), { codes: [], locks: [] });
  assert.deepEqual(finalizeReaderConfig(project, { codes: [], locks: [] }), { codes: [], locks: [] });
});

test('le lien de lecture fait un aller-retour fidèle (compressé)', async () => {
  const project = makeProject();
  const config = makeConfig();
  const payload = createReaderPayload(project, config);
  assert.equal(payload.format, READER_FORMAT);
  assert.equal(payload.version, 2);
  assert.equal(payload.codes.length, 2);
  assert.equal(payload.locks.length, 5);

  const token = await encodeReaderPayload(payload);
  assert.match(token, /^1[zr][A-Za-z0-9_-]+$/);

  const url = buildReaderUrl(token, 'https://noamist.github.io/trame/');
  assert.ok(url.startsWith('https://noamist.github.io/trame/#lecture='));
  const hash = new URL(url).hash;
  assert.equal(parseReaderHash(hash), token);
  assert.equal(parseReaderHash('#autre'), null);
  assert.equal(parseReaderHash('#lecture='), '');

  const decoded = await decodeReaderPayload(token);
  assert.equal(decoded.project.title, 'Le Phare');
  assert.deepEqual(decoded.project, project);
  assert.deepEqual(decoded.codes, payload.codes);
  assert.deepEqual(decoded.locks, payload.locks);
  assert.equal(decoded.version, 2);
});

test('un jeton non compressé reste lisible et les liens abîmés sont refusés', async () => {
  const payload = createReaderPayload(makeProject(), makeConfig());
  const rawToken = `1r${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')}`;
  const decoded = await decodeReaderPayload(rawToken);
  assert.equal(decoded.project.title, 'Le Phare');

  await assert.rejects(() => decodeReaderPayload(''), /incomplet ou abîmé/);
  await assert.rejects(() => decodeReaderPayload('2zAAAA'), /incomplet ou abîmé/);
  await assert.rejects(() => decodeReaderPayload('1z@@@'), /incomplet ou abîmé/);
  await assert.rejects(() => decodeReaderPayload('1zAAAA'), /incomplet ou abîmé/);
  await assert.rejects(() => decodeReaderPayload('1z'), /incomplet ou abîmé/);

  assert.throws(() => parseReaderPayload(null), /projet Trame lisible/);
  assert.throws(() => parseReaderPayload({ format: 'autre', project: {} }), /projet Trame lisible/);
  assert.throws(() => parseReaderPayload({ format: READER_FORMAT, version: 1, project: { title: '  ' } }), /projet Trame lisible/);

  // Une version future du format reste lisible avec les champs connus.
  const future = parseReaderPayload({ ...payload, version: 99, champFutur: true });
  assert.equal(future.version, 99);
  assert.equal(future.project.title, 'Le Phare');

  // Les verrous orphelins d'un lien bricolé sont écartés.
  const cleaned = parseReaderPayload({
    ...payload,
    locks: [
      { target: { type: 'card', kind: 'scene', id: 'absent' }, codeId: 'k1' },
      { target: { type: 'category', category: 'notes' }, codeId: 'inconnu' },
      { target: { type: 'card', kind: 'scene', id: 'c1' }, codeId: 'k1' },
    ],
  });
  assert.equal(cleaned.codes.length, 1);
  assert.equal(cleaned.codes[0].id, 'k1');
  assert.equal(cleaned.locks.length, 1);
  assert.equal(targetKey(cleaned.locks[0].target), 'card:scene:c1');
});

test('verrouillage par catégorie, carte et champ, puis déverrouillage progressif', () => {
  const payload = createReaderPayload(makeProject(), makeConfig());
  const index = indexProject(payload.project);

  // Rien n'est débloqué.
  const locked = createReaderAccess(payload.locks, []);
  assert.equal(locked.isCategoryLocked('story'), true);
  assert.equal(locked.isCategoryLocked('characters'), false);
  assert.equal(locked.isCardLocked('scene', 'c1'), true); // via la catégorie
  assert.equal(locked.isFieldLocked('scene', 'c1', 'summary'), true); // via la catégorie
  assert.equal(locked.isCardLocked('character', 'p2'), true);
  assert.equal(locked.isCardLocked('character', 'p1'), false);
  assert.equal(locked.isFieldLocked('character', 'p1', 'secret'), true);
  assert.equal(locked.isFieldLocked('character', 'p1', 'description'), false);
  assert.equal(locked.isFieldLocked('project', 'project', 'synopsis'), true);
  assert.equal(locked.isFieldLocked('note', 'n1', 'content'), true);
  assert.equal(locked.isCardLocked('note', 'n1'), false);

  assert.deepEqual(readerCounts(index, locked), {
    scene: { visible: 0, total: 2, locked: 2 },
    character: { visible: 1, total: 2, locked: 1 },
    place: { visible: 2, total: 2, locked: 0 },
    event: { visible: 1, total: 1, locked: 0 },
    note: { visible: 1, total: 1, locked: 0 },
  });

  // Code k1 : la trame narrative, Tobias et le contenu de la note.
  const afterK1 = createReaderAccess(payload.locks, ['k1']);
  assert.equal(afterK1.isCategoryLocked('story'), false);
  assert.equal(afterK1.isCardLocked('scene', 'c1'), false);
  assert.equal(afterK1.isCardLocked('character', 'p2'), false);
  assert.equal(afterK1.isFieldLocked('note', 'n1', 'content'), false);
  assert.equal(afterK1.isFieldLocked('character', 'p1', 'secret'), true);
  assert.equal(afterK1.isFieldLocked('project', 'project', 'synopsis'), true);
  assert.deepEqual(readerCounts(index, afterK1).scene, { visible: 2, total: 2, locked: 0 });
  assert.deepEqual(readerCounts(index, afterK1).character, { visible: 2, total: 2, locked: 0 });

  // Code k2 : le synopsis et le secret d'Élise.
  const all = createReaderAccess(payload.locks, ['k1', 'k2']);
  assert.equal(all.isFieldLocked('character', 'p1', 'secret'), false);
  assert.equal(all.isFieldLocked('project', 'project', 'synopsis'), false);

  // Un verrou de catégorie masque tout ce qu'elle contient, même sans verrou direct.
  const categoryOnly = createReaderAccess(
    [{ target: { type: 'category', category: 'characters' }, codeId: 'k1' }],
    [],
  );
  assert.equal(categoryOnly.isCardLocked('character', 'p1'), true);
  assert.equal(categoryOnly.isFieldLocked('character', 'p1', 'description'), true);
  assert.equal(categoryOnly.isFieldLocked('character', 'p1', 'secret'), true);
  assert.equal(categoryOnly.isCardLocked('place', 'l1'), false);

  // Un verrou de champ ne cache ni la carte ni les autres champs.
  const fieldOnly = createReaderAccess(
    [{ target: { type: 'field', kind: 'character', id: 'p1', field: 'secret' }, codeId: 'k1' }],
    [],
  );
  assert.equal(fieldOnly.isCardLocked('character', 'p1'), false);
  assert.equal(fieldOnly.isFieldLocked('character', 'p1', 'secret'), true);
  assert.equal(fieldOnly.isFieldLocked('character', 'p1', 'arc'), false);
});

test('plusieurs codes pour un même contenu : le premier code trouvé suffit', async () => {
  const project = makeProject();
  const payload = createReaderPayload(project, {
    codes: [
      { id: 'k1', value: 'PHARE-1927', label: 'Acte I' },
      { id: 'k2', value: 'SECRET-ELISE', label: 'Majeur' },
      { id: 'k3', value: 'BONUS', label: 'Bonus' },
    ],
    locks: [
      // Scène 01 : k1 ou k2.
      { target: { type: 'card', kind: 'scene', id: 'c1' }, codeId: 'k1' },
      { target: { type: 'card', kind: 'scene', id: 'c1' }, codeId: 'k2' },
      // Secret d'Élise : k1, k2 ou k3.
      { target: { type: 'field', kind: 'character', id: 'p1', field: 'secret' }, codeId: 'k1' },
      { target: { type: 'field', kind: 'character', id: 'p1', field: 'secret' }, codeId: 'k2' },
      { target: { type: 'field', kind: 'character', id: 'p1', field: 'secret' }, codeId: 'k3' },
      // Synopsis : k3 seulement.
      { target: { type: 'field', kind: 'project', id: 'project', field: 'synopsis' }, codeId: 'k3' },
    ],
  });
  assert.equal(payload.version, 2);
  assert.equal(payload.locks.length, 6);

  // Le lien conserve les verrous multiples à l'identique.
  const decoded = await decodeReaderPayload(await encodeReaderPayload(payload));
  assert.deepEqual(decoded.codes, payload.codes);
  assert.deepEqual(decoded.locks, payload.locks);

  const before = createReaderAccess(payload.locks, []);
  assert.equal(before.isCardLocked('scene', 'c1'), true);
  assert.equal(before.isFieldLocked('character', 'p1', 'secret'), true);
  assert.equal(before.isFieldLocked('project', 'project', 'synopsis'), true);
  assert.equal(hasLockedTargets(payload.locks, before), true);
  assert.deepEqual(describeUnlockedTargets(payload, 'k1'), ['Scène 01 · L’arrivée', 'Élise Varenne · Secret']);

  // k1 ouvre la scène et le secret, pas le synopsis.
  const afterK1 = createReaderAccess(payload.locks, ['k1']);
  assert.equal(afterK1.isCardLocked('scene', 'c1'), false);
  assert.equal(afterK1.isFieldLocked('character', 'p1', 'secret'), false);
  assert.equal(afterK1.isFieldLocked('project', 'project', 'synopsis'), true);
  assert.equal(hasLockedTargets(payload.locks, afterK1), true);

  // k2 (code majeur) ouvre les mêmes contenus que k1 ; k3 ouvre le secret et le synopsis.
  const afterK2 = createReaderAccess(payload.locks, ['k2']);
  assert.equal(afterK2.isCardLocked('scene', 'c1'), false);
  assert.equal(afterK2.isFieldLocked('character', 'p1', 'secret'), false);
  assert.equal(afterK2.isFieldLocked('project', 'project', 'synopsis'), true);
  const afterK3 = createReaderAccess(payload.locks, ['k3']);
  assert.equal(afterK3.isCardLocked('scene', 'c1'), true);
  assert.equal(afterK3.isFieldLocked('character', 'p1', 'secret'), false);
  assert.equal(afterK3.isFieldLocked('project', 'project', 'synopsis'), false);
  assert.deepEqual(describeUnlockedTargets(payload, 'k3'), ['Élise Varenne · Secret', 'Synopsis du projet']);

  // Un contenu déjà révélé par un autre code n'est plus annoncé comme nouveau.
  assert.deepEqual(describeUnlockedTargets(payload, 'k2', ['k1']), []);

  // k1 + k3 ouvrent tous les contenus : k2 n'est pas trouvé, mais plus rien n'est verrouillé.
  const withoutK2 = createReaderAccess(payload.locks, ['k1', 'k3']);
  assert.equal(hasLockedTargets(payload.locks, withoutK2), false);
  const all = createReaderAccess(payload.locks, ['k1', 'k2', 'k3']);
  assert.equal(hasLockedTargets(payload.locks, all), false);

  // Un verrou parent encore fermé n'est pas annoncé comme débloqué par le code d'un enfant.
  const nested = createReaderPayload(project, {
    codes: [
      { id: 'parent', value: 'PARENT', label: 'Section' },
      { id: 'enfant', value: 'ENFANT', label: 'Fiche' },
    ],
    locks: [
      { target: { type: 'category', category: 'characters' }, codeId: 'parent' },
      { target: { type: 'card', kind: 'character', id: 'p1' }, codeId: 'enfant' },
      { target: { type: 'card', kind: 'character', id: 'p1' }, codeId: 'parent' },
    ],
  });
  assert.deepEqual(describeUnlockedTargets(nested, 'enfant'), []);
  const nestedParent = createReaderAccess(nested.locks, ['parent']);
  assert.equal(nestedParent.isCardLocked('character', 'p1'), false);
  const nestedChild = createReaderAccess(nested.locks, ['enfant']);
  assert.equal(nestedChild.isCardLocked('character', 'p1'), true);
  assert.deepEqual(describeUnlockedTargets(nested, 'parent'), ['Les personnages', 'Personnage · Élise Varenne']);

  // Un ancien colis (version 1, un seul code par contenu) reste lisible.
  const legacy = parseReaderPayload({
    format: READER_FORMAT,
    version: 1,
    project,
    codes: [{ id: 'k1', value: 'PHARE-1927', label: 'Acte I' }],
    locks: [{ target: { type: 'category', category: 'story' }, codeId: 'k1' }],
  });
  assert.equal(legacy.version, 1);
  assert.equal(legacy.locks.length, 1);
  assert.equal(hasLockedTargets(legacy.locks, createReaderAccess(legacy.locks, [])), true);
  assert.equal(hasLockedTargets(legacy.locks, createReaderAccess(legacy.locks, ['k1'])), false);
});

test('description lisible des contenus débloqués et empreinte du lien', () => {
  const payload = createReaderPayload(makeProject(), makeConfig());
  assert.deepEqual(describeUnlockedTargets(payload, 'k1'), [
    'La trame narrative',
    'Personnage · Tobias',
    'Le mot de la fin · Contenu',
  ]);
  assert.deepEqual(describeUnlockedTargets(payload, 'k2'), [
    'Synopsis du projet',
    'Élise Varenne · Secret',
  ]);
  assert.deepEqual(describeUnlockedTargets(payload, 'inconnu'), []);

  assert.equal(targetKey({ type: 'category', category: 'story' }), 'cat:story');
  assert.equal(targetKey({ type: 'field', kind: 'project', id: 'project', field: 'synopsis' }), 'field:project:project:synopsis');

  const a = fingerprintToken('1zabcdef');
  assert.equal(a, fingerprintToken('1zabcdef'));
  assert.notEqual(a, fingerprintToken('1zabcdeg'));
  assert.match(a, /^[0-9a-f]{8}-[0-9a-z]+$/);
});

test('les images importées peuvent être retirées du lien, pas les images distantes', () => {
  const project = makeProject();
  const expected = project.coverImage.length + project.chapters[0].image.length + project.characters[0].image.length + project.places[1].image.length;
  assert.equal(embeddedImageSize(project), expected);
  assert.ok(expected > 0);

  const stripped = stripEmbeddedImages(project);
  assert.equal(stripped.coverImage, '');
  assert.equal(stripped.chapters[0].image, '');
  assert.equal(stripped.chapters[1].image, 'https://example.com/lanterne.jpg');
  assert.equal(stripped.characters[0].image, '');
  assert.equal(stripped.places[1].image, '');
  assert.equal(embeddedImageSize(stripped), 0);
  // Les identifiants et les liens entre fiches sont conservés : les verrous restent valides.
  assert.equal(stripped.chapters[0].placeId, 'l1');
  const payload = createReaderPayload(stripped, makeConfig());
  assert.equal(payload.locks.length, 5);
  assert.equal(payload.project.title, project.title);
});

test('les images importées sont incluses dans le lien de lecture par défaut', async () => {
  const project = makeProject();
  const payload = createReaderPayload(project, makeConfig());
  // Le colis garde les images telles quelles (data URLs) : couverture, scène, personnage, lieu.
  assert.equal(payload.project.coverImage, project.coverImage);
  assert.equal(payload.project.chapters[0].image, project.chapters[0].image);
  assert.equal(payload.project.characters[0].image, project.characters[0].image);
  assert.equal(payload.project.places[1].image, project.places[1].image);

  const token = await encodeReaderPayload(payload);
  const decoded = await decodeReaderPayload(token);
  assert.equal(decoded.project.coverImage, project.coverImage);
  assert.equal(decoded.project.chapters[0].image, project.chapters[0].image);
  assert.equal(decoded.project.characters[0].image, project.characters[0].image);
  assert.equal(decoded.project.places[1].image, project.places[1].image);
  // Les images distantes restent aussi incluses et les verrous restent valides.
  assert.equal(decoded.project.chapters[1].image, 'https://example.com/lanterne.jpg');
  assert.equal(decoded.locks.length, 5);
});

test('le fichier de lecture conserve tout le projet, images d’origine comprises', () => {
  const project = makeProject();
  const config = makeConfig();
  const payload = createReaderPayload(project, config);
  // Le fichier est le même colis que le lien, en JSON lisible, sans recompression des images.
  const text = JSON.stringify(payload);
  const parsedFile = JSON.parse(text);
  assert.equal(isReaderFilePayload(parsedFile), true);
  assert.equal(isReaderFilePayload({ format: 'trame-project', version: SCHEMA_VERSION, project }), false);
  assert.equal(isReaderFilePayload({ project }), false);
  assert.equal(isReaderFilePayload(project), false);
  assert.equal(isReaderFilePayload(null), false);
  assert.equal(isReaderFilePayload(undefined), false);

  const decoded = parseReaderPayload(parsedFile);
  assert.deepEqual(decoded.project, project);
  // Les images sont gardées telles quelles (aucune version allégée).
  assert.equal(decoded.project.coverImage, project.coverImage);
  assert.equal(decoded.project.chapters[0].image, project.chapters[0].image);
  assert.equal(decoded.project.characters[0].image, project.characters[0].image);
  assert.equal(decoded.project.places[1].image, project.places[1].image);
  assert.equal(decoded.project.chapters[1].image, 'https://example.com/lanterne.jpg');
  assert.deepEqual(decoded.codes, payload.codes);
  assert.deepEqual(decoded.locks, payload.locks);

  // Empreinte du fichier : stable pour un même fichier, propre à chaque contenu.
  assert.equal(fingerprintToken(text), fingerprintToken(JSON.stringify(payload)));
  assert.notEqual(fingerprintToken(text), fingerprintToken(text.replace('Le Phare', 'Le Port')));

  // Nom du fichier et comptage des images importées.
  assert.equal(readerFileName('Les Lanternes de Valmore'), 'trame-lecture-les-lanternes-de-valmore.json');
  assert.equal(embeddedImageCount(project), 4);
  assert.equal(embeddedImageCount(stripEmbeddedImages(project)), 0);

  // Un fichier de lecture abîmé reste refusé avec un message clair.
  assert.throws(
    () => parseReaderPayload({ format: READER_FORMAT, version: 1, project: { title: '  ' } }),
    /projet Trame lisible/,
  );
});

test('les images du lien sont allégées selon leur usage (profils et transformation)', async () => {
  assert.equal(isRasterDataImage('data:image/jpeg;base64,AAAA'), true);
  assert.equal(isRasterDataImage('data:image/png;base64,AAAA'), true);
  assert.equal(isRasterDataImage('data:image/webp;base64,AAAA'), true);
  assert.equal(isRasterDataImage('data:image/avif;base64,AAAA'), true);
  assert.equal(isRasterDataImage('data:image/svg+xml;base64,AAAA'), false);
  assert.equal(isRasterDataImage('data:image/gif;base64,AAAA'), false);
  assert.equal(isRasterDataImage('https://example.com/a.jpg'), false);
  assert.equal(isRasterDataImage(''), false);

  // Avatars plus petits que les fiches ; aucune dimension minimale au-dessus de la maximale.
  assert.ok(READER_IMAGE_PROFILES.character.max <= 256);
  for (const profile of Object.values(READER_IMAGE_PROFILES)) {
    assert.ok(profile.min > 0 && profile.min <= profile.max);
  }
  assert.ok(READER_IMAGE_QUALITY > READER_IMAGE_MIN_QUALITY);
  assert.ok(READER_LINK_TARGET_LENGTH <= READER_LINK_WARN_LENGTH);
  assert.ok(READER_LINK_WARN_LENGTH <= 65_536, 'la cible tient sous la limite d’une messagerie courante');

  const project = makeProject();
  project.events[0].image = 'data:image/jpeg;base64,EEEE';
  const seen = [];
  const mapped = mapProjectImages(project, (role, value) => {
    if (value) seen.push(role);
    return value ? `${value}!${role}` : value;
  });
  assert.equal(mapped.coverImage, `${project.coverImage}!cover`);
  assert.equal(mapped.chapters[0].image, `${project.chapters[0].image}!chapter`);
  assert.equal(mapped.chapters[1].image, 'https://example.com/lanterne.jpg!chapter');
  assert.equal(mapped.characters[0].image, `${project.characters[0].image}!character`);
  assert.equal(mapped.places[1].image, `${project.places[1].image}!place`);
  assert.equal(mapped.events[0].image, 'data:image/jpeg;base64,EEEE!event');
  assert.deepEqual(seen, ['cover', 'chapter', 'chapter', 'character', 'place', 'event']);
  // Le reste du projet n'est pas modifié.
  assert.equal(mapped.title, project.title);
  assert.deepEqual(mapped.maps, project.maps);
  assert.deepEqual(mapped.placeLinks, project.placeLinks);

  // Sans navigateur (test Node), l'optimisation renvoie le projet tel quel.
  const result = await optimizeReaderProject(project, { budget: 10 });
  assert.equal(result.project, project);
  assert.equal(result.optimized, false);
  assert.equal(result.count, 5);
  assert.equal(result.originalSize, result.sharedSize);
});

test('sans navigateur, le fichier de lecture conservé est simplement absent', async () => {
  assert.equal(hasStoredReaderDocument(), false);
  assert.equal(await loadReaderDocument(), null);
  const payload = createReaderPayload(makeProject(), makeConfig());
  await assert.rejects(
    () => storeReaderDocument({ payload, fingerprint: 'empreinte-test' }),
    /READER_STORAGE_UNAVAILABLE/,
  );
  await clearReaderDocument();
  assert.equal(hasStoredReaderDocument(), false);
});

test('un ancien lien de lecture (projet v2, lieux en x/y) s’ouvre avec la carte par défaut', () => {
  const project = makeProject();
  const oldProject = {
    ...project,
    schemaVersion: 2,
    places: project.places.map((place, index) => ({
      ...place,
      x: index === 0 ? 22 : 76,
      y: index === 0 ? 31 : 64,
    })),
  };
  delete oldProject.maps;
  delete oldProject.placeLinks;
  const parsed = parseReaderPayload({
    format: READER_FORMAT,
    version: 1,
    project: oldProject,
    codes: [],
    locks: [],
  });
  assert.equal(parsed.project.schemaVersion, SCHEMA_VERSION);
  assert.equal(parsed.project.maps.length, 1);
  assert.equal(parsed.project.maps[0].name, 'Carte du récit');
  assert.equal(parsed.project.maps[0].theme, 'cote');
  assert.deepEqual(parsed.project.maps[0].pins, [
    { placeId: 'l1', x: 22, y: 31 },
    { placeId: 'l2', x: 76, y: 64 },
  ]);
  assert.deepEqual(parsed.project.placeLinks, []);
  assert.equal('x' in parsed.project.places[0], false);
  assert.equal(parsed.project.places.length, 2);
  // Les titres et verrous restent valides après migration.
  assert.equal(parsed.project.places[1].name, 'Le Phare');
});
