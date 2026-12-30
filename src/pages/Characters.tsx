import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Check,
  ChevronRight,
  LayoutGrid,
  Link2,
  Lock,
  Network,
  Pencil,
  Plus,
  Quote,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  Character,
  GraphPoint,
  Relation,
  RelationType,
  Role,
} from '../types';
import {
  CHARACTER_COLORS,
  RELATION_TYPES,
  ROLES,
  STRENGTH_LABELS,
} from '../lib/constants';
import { useApp } from '../store';
import { SectionImportModal } from '../components/SectionImportModal';
import {
  autoLayoutPositions,
  clamp,
  cx,
  getInitials,
  plural,
  suggestNodePosition,
  truncate,
  uid,
} from '../lib/utils';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  Field,
  ImagePicker,
  Modal,
  RoleBadge,
  ViewToggle,
} from '../components/ui';

/* ------------------------------------------------------------------ */
/* Character modal                                                     */
/* ------------------------------------------------------------------ */

function CharacterModal({
  character,
  onClose,
  onSaved,
  onDeleted,
}: {
  character: Character | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'character-form';
  const [name, setName] = useState(character?.name ?? '');
  const [role, setRole] = useState<Role>(character?.role ?? 'secondaire');
  const [tagline, setTagline] = useState(character?.tagline ?? '');
  const [age, setAge] = useState(character?.age ?? '');
  const [description, setDescription] = useState(character?.description ?? '');
  const [motivation, setMotivation] = useState(character?.motivation ?? '');
  const [secret, setSecret] = useState(character?.secret ?? '');
  const [arc, setArc] = useState(character?.arc ?? '');
  const [traits, setTraits] = useState((character?.traits ?? []).join(', '));
  const [image, setImage] = useState(character?.image ?? '');
  const [color, setColor] = useState(
    character?.color ?? CHARACTER_COLORS[(activeProject?.characters.length ?? 0) % CHARACTER_COLORS.length],
  );
  const [nameError, setNameError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError('Donnez un nom à ce personnage.');
      return;
    }
    const now = Date.now();
    const data = {
      name: name.trim(),
      role,
      tagline: tagline.trim(),
      age: age.trim(),
      description: description.trim(),
      motivation: motivation.trim(),
      secret: secret.trim(),
      arc: arc.trim(),
      traits: Array.from(
        new Set(
          traits
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        ),
      ).slice(0, 8),
      image,
      color,
      updatedAt: now,
    };
    if (character) {
      updateProject((project) => ({
        ...project,
        characters: project.characters.map((item) =>
          item.id === character.id ? { ...item, ...data } : item,
        ),
      }));
      notify('Personnage mis à jour.');
      onSaved(character.id);
    } else {
      const id = uid('perso');
      const newCharacter: Character = {
        ...data,
        id,
        createdAt: now,
      };
      updateProject((project) => {
        const spot = suggestNodePosition(Object.values(project.graph));
        return {
          ...project,
          characters: [...project.characters, newCharacter],
          graph: { ...project.graph, [id]: spot },
        };
      });
      notify(`${data.name} rejoint votre distribution.`);
      onSaved(id);
    }
    onClose();
  }

  function handleDelete() {
    if (!character) return;
    updateProject((project) => {
      const graph = { ...project.graph };
      delete graph[character.id];
      return {
        ...project,
        characters: project.characters.filter((item) => item.id !== character.id),
        relations: project.relations.filter(
          (relation) => relation.fromId !== character.id && relation.toId !== character.id,
        ),
        chapters: project.chapters.map((chapter) => ({
          ...chapter,
          povId: chapter.povId === character.id ? '' : chapter.povId,
          characterIds: chapter.characterIds.filter((id) => id !== character.id),
        })),
        events: project.events.map((event) => ({
          ...event,
          characterIds: event.characterIds.filter((id) => id !== character.id),
        })),
        notes: project.notes.map((note) =>
          note.linkedType === 'character' && note.linkedId === character.id
            ? { ...note, linkedType: '', linkedId: '' }
            : note,
        ),
        places: project.places.map((place) => ({
          ...place,
          characterIds: place.characterIds.filter((id) => id !== character.id),
        })),
        graph,
      };
    });
    notify('Personnage supprimé.');
    onDeleted();
    onClose();
  }

  return (
    <>
      <Modal
        title={character ? 'Modifier le personnage' : 'Nouveau personnage'}
        subtitle={
          character
            ? 'Affinez son portrait, ses motivations et ce qu’il cache.'
            : 'Donnez-lui un nom, un désir, une faille. Le reste viendra en écrivant.'
        }
        icon={<Users size={19} />}
        onClose={onClose}
        size="lg"
        footer={
          <>
            {character && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {character ? 'Enregistrer la fiche' : 'Créer le personnage'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="character-photo-field">
            <span className="field-label">Portrait</span>
            <div className="character-photo-row">
              <div
                className="character-photo-preview"
                style={{ background: image ? undefined : `linear-gradient(140deg, ${color}, ${color}bb)` }}
              >
                {image ? <img src={image} alt="" /> : getInitials(name || 'Nouveau personnage')}
              </div>
              <div className="character-photo-picker">
                <ImagePicker value={image} onChange={setImage} compact maxSize={900} />
                <p className="field-hint">
                  Sans image, les initiales et la couleur d’identité servent d’avatar.
                </p>
              </div>
            </div>
          </div>

          <div className="form-row">
            <Field label="Nom du personnage" required error={nameError}>
              <input
                className={cx('input input-lg', nameError && 'has-error')}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError) setNameError('');
                }}
                placeholder="Ex. Élise Varenne"
                maxLength={70}
                data-autofocus
              />
            </Field>
            <Field label="Rôle dans l’histoire" className="field-narrow">
              <select className="select" value={role} onChange={(event) => setRole(event.target.value as Role)}>
                {(Object.keys(ROLES) as Role[]).map((key) => (
                  <option key={key} value={key}>
                    {ROLES[key].label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="field-hint role-hint">{ROLES[role].description}</p>

          <div className="form-row">
            <Field label="Accroche" hint="Une phrase qui résume son personnage.">
              <input
                className="input"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                placeholder="Ex. Archiviste, revenue malgré elle"
                maxLength={90}
              />
            </Field>
            <Field label="Âge" className="field-narrow">
              <input
                className="input"
                value={age}
                onChange={(event) => setAge(event.target.value)}
                placeholder="Ex. 32 ans"
                maxLength={24}
              />
            </Field>
          </div>

          <Field label="Description">
            <textarea
              className="textarea"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Son caractère, sa manière d’être, ce que les autres pensent de lui…"
              maxLength={700}
            />
          </Field>

          <div className="form-row">
            <Field label="Motivation" hint="Ce qu’il veut, et pourquoi.">
              <textarea
                className="textarea"
                rows={3}
                value={motivation}
                onChange={(event) => setMotivation(event.target.value)}
                placeholder="Son désir profond ou son objectif…"
                maxLength={400}
              />
            </Field>
            <Field label="Secret" hint="Ce qu’il cache aux autres.">
              <textarea
                className="textarea"
                rows={3}
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                placeholder="Une vérité, une faute, un non-dit…"
                maxLength={400}
              />
            </Field>
          </div>

          <Field label="Arc de transformation" hint="Comment évolue-t-il entre le début et la fin ?">
            <textarea
              className="textarea"
              rows={2}
              value={arc}
              onChange={(event) => setArc(event.target.value)}
              placeholder="Ex. De l’archiviste distante à celle qui rouvre son propre récit."
              maxLength={400}
            />
          </Field>

          <div className="form-row">
            <Field label="Traits de caractère" hint="Séparés par des virgules, huit au maximum.">
              <input
                className="input"
                value={traits}
                onChange={(event) => setTraits(event.target.value)}
                placeholder="Observatrice, têtue, fidèle"
                maxLength={180}
              />
            </Field>
            <Field label="Couleur d’identité">
              <div className="color-picker">
                {CHARACTER_COLORS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={cx('color-swatch', color === item && 'active')}
                    style={{ background: item }}
                    onClick={() => setColor(item)}
                    aria-label={`Couleur ${item}`}
                    aria-pressed={color === item}
                  >
                    {color === item && <Check size={13} />}
                  </button>
                ))}
              </div>
            </Field>
          </div>
        </form>
      </Modal>

      {character && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer ce personnage ?"
          message={
            <>
              <p>
                <strong>{character.name}</strong> sera retiré de votre distribution, ainsi que ses liens avec les
                autres personnages.
              </p>
              <p className="confirm-hint">Les scènes, événements et notes qui le mentionnent restent intacts.</p>
            </>
          }
          confirmLabel="Supprimer le personnage"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Relation modal                                                      */
/* ------------------------------------------------------------------ */

function RelationModal({
  relation,
  presetFrom,
  onClose,
}: {
  relation: Relation | null;
  presetFrom?: string;
  onClose: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'relation-form';
  const characters = activeProject?.characters ?? [];
  const initialFrom = relation?.fromId ?? (presetFrom && characters.some((c) => c.id === presetFrom) ? presetFrom : characters[0]?.id) ?? '';
  const initialTo =
    relation?.toId ?? characters.find((character) => character.id !== initialFrom)?.id ?? '';
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);
  const [type, setType] = useState<RelationType>(relation?.type ?? 'alliance');
  const [label, setLabel] = useState(relation?.label ?? '');
  const [strength, setStrength] = useState<1 | 2 | 3>(relation?.strength ?? 2);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  const fromChar = characters.find((character) => character.id === fromId);
  const toChar = characters.find((character) => character.id === toId);
  const meta = RELATION_TYPES[type];
  const previewLabel = label.trim() || meta.label;

  function handleFromChange(value: string) {
    setFromId(value);
    if (value === toId) {
      const alternative = characters.find((character) => character.id !== value);
      setToId(alternative?.id ?? '');
    }
    setError('');
  }

  function handleToChange(value: string) {
    setToId(value);
    if (value === fromId) {
      const alternative = characters.find((character) => character.id !== value);
      setFromId(alternative?.id ?? '');
    }
    setError('');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!fromId || !toId) {
      setError('Choisissez deux personnages.');
      return;
    }
    if (fromId === toId) {
      setError('Choisissez deux personnages différents.');
      return;
    }
    const data = {
      fromId,
      toId,
      type,
      label: label.trim(),
      strength,
    };
    if (relation) {
      updateProject((project) => ({
        ...project,
        relations: project.relations.map((item) =>
          item.id === relation.id ? { ...item, ...data } : item,
        ),
      }));
      notify('Lien mis à jour.');
    } else {
      const id = uid('lien');
      updateProject((project) => ({
        ...project,
        relations: [
          ...project.relations,
          { ...data, id, createdAt: Date.now() },
        ],
      }));
      notify('Nouveau lien tissé entre les personnages.');
    }
    onClose();
  }

  function handleDelete() {
    if (!relation) return;
    updateProject((project) => ({
      ...project,
      relations: project.relations.filter((item) => item.id !== relation.id),
    }));
    notify('Lien supprimé.');
    onClose();
  }

  return (
    <>
      <Modal
        title={relation ? 'Modifier le lien' : 'Nouer un lien'}
        subtitle={
          relation
            ? 'Ajustez la nature et le poids de cette relation.'
            : 'Dites comment ces deux personnages se tiennent l’un l’autre.'
        }
        icon={<Link2 size={19} />}
        onClose={onClose}
        size="md"
        footer={
          <>
            {relation && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Link2 size={16} /> {relation ? 'Enregistrer le lien' : 'Créer le lien'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="form-row">
            <Field label="Personnage A">
              <select className="select" value={fromId} onChange={(event) => handleFromChange(event.target.value)}>
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Personnage B">
              <select className="select" value={toId} onChange={(event) => handleToChange(event.target.value)}>
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {fromChar && toChar && fromChar.id !== toChar.id && (
            <div className="relation-preview" style={{ background: meta.bg }}>
              <span className="relation-preview-person">
                <Avatar character={fromChar} size={38} />
                <strong>{fromChar.name}</strong>
              </span>
              <span className="relation-preview-line">
                <i style={{ background: meta.color }} />
                <em style={{ color: meta.color }}>{truncate(previewLabel, 24)}</em>
                <i style={{ background: meta.color }} />
              </span>
              <span className="relation-preview-person">
                <Avatar character={toChar} size={38} />
                <strong>{toChar.name}</strong>
              </span>
            </div>
          )}

          <Field label="Nature du lien">
            <div className="relation-type-grid">
              {(Object.keys(RELATION_TYPES) as RelationType[]).map((key) => {
                const item = RELATION_TYPES[key];
                const active = type === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('relation-type-option', active && 'active')}
                    style={active ? { borderColor: item.color, background: item.bg, color: item.color } : undefined}
                    onClick={() => setType(key)}
                    aria-pressed={active}
                  >
                    <i style={{ background: item.color }} />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <p className="field-hint relation-type-hint">{meta.description}</p>
          </Field>

          <Field label="Étiquette du lien" hint="Facultatif. Laissez vide pour afficher le type de lien sur le graphe.">
            <input
              className="input"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="Ex. Confiance fragile, amitié d’enfance, vieille dette…"
              maxLength={40}
            />
          </Field>

          <Field label="Intensité du lien">
            <div className="strength-picker">
              {([1, 2, 3] as const).map((level) => {
                const active = strength === level;
                return (
                  <button
                    key={level}
                    type="button"
                    className={cx('strength-option', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setStrength(level)}
                    aria-pressed={active}
                  >
                    <span className="strength-dots">
                      {[1, 2, 3].map((dot) => (
                        <i
                          key={dot}
                          style={{ background: dot <= level ? (active ? meta.color : '#8B8375') : '#DDD5C7' }}
                        />
                      ))}
                    </span>
                    {STRENGTH_LABELS[level]}
                  </button>
                );
              })}
            </div>
          </Field>

          {error && <p className="form-error">{error}</p>}
        </form>
      </Modal>

      {relation && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer ce lien ?"
          message={
            <p>
              Le lien <strong>« {relation.label || RELATION_TYPES[relation.type].label} »</strong> disparaîtra du graphe.
              Les deux personnages restent dans votre distribution.
            </p>
          }
          confirmLabel="Supprimer le lien"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Graph helpers                                                       */
/* ------------------------------------------------------------------ */

interface EdgeLayout {
  relation: Relation;
  path: string;
  labelX: number;
  labelY: number;
  labelWidth: number;
  labelText: string;
  color: string;
  width: number;
  dash?: string;
}

function buildEdges(
  relations: Relation[],
  positions: Record<string, GraphPoint>,
  characters: Character[],
): EdgeLayout[] {
  const pairs = new Map<string, Relation[]>();
  relations.forEach((relation) => {
    if (relation.fromId === relation.toId) return;
    if (!positions[relation.fromId] || !positions[relation.toId]) return;
    const key = [relation.fromId, relation.toId].sort().join('|');
    const list = pairs.get(key) ?? [];
    list.push(relation);
    pairs.set(key, list);
  });
  interface Rect {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }

  // Zones occupées par les cartes (cercle + nom + accroche) pour éviter les chevauchements.
  const nodeZones: Rect[] = [];
  characters.forEach((character) => {
    const point = positions[character.id];
    if (!point) return;
    nodeZones.push({ x1: point.x - 60, y1: point.y - 60, x2: point.x + 60, y2: point.y + 60 });
    nodeZones.push({ x1: point.x - 98, y1: point.y + 48, x2: point.x + 98, y2: point.y + 102 });
  });
  const overlapArea = (a: Rect, b: Rect) =>
    Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) *
    Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));

  const groupInfo = new Map<string, { index: number; count: number }>();
  pairs.forEach((group) => {
    group.forEach((relation, index) => {
      groupInfo.set(relation.id, { index, count: group.length });
    });
  });

  const placedLabels: Rect[] = [];
  const edges: EdgeLayout[] = [];
  const labelHeight = 25;
  const candidates = [0.5, 0.42, 0.58, 0.35, 0.65, 0.29, 0.71];

  relations.forEach((relation) => {
    const info = groupInfo.get(relation.id);
    if (!info) return;
    const [idA, idB] = [relation.fromId, relation.toId].sort();
    const a = positions[idA];
    const b = positions[idB];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const trim = Math.min(54, len * 0.36);
    const sx = a.x + ux * trim;
    const sy = a.y + uy * trim;
    const ex = b.x - ux * trim;
    const ey = b.y - uy * trim;
    const offset = (info.index - (info.count - 1) / 2) * 48;
    const nx = -uy;
    const ny = ux;
    const cx = (sx + ex) / 2 + nx * offset;
    const cy = (sy + ey) / 2 + ny * offset;
    const meta = RELATION_TYPES[relation.type];
    const labelText = truncate(relation.label.trim() || meta.label, 22);
    const labelWidth = Math.max(54, labelText.length * 6.3 + 24);

    // On choisit le point de la courbe où l'étiquette gêne le moins.
    let best = { x: ex, y: ey, score: Number.POSITIVE_INFINITY };
    candidates.forEach((t) => {
      const lx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex;
      const ly = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
      const rect: Rect = {
        x1: lx - labelWidth / 2 - 5,
        y1: ly - labelHeight / 2 - 5,
        x2: lx + labelWidth / 2 + 5,
        y2: ly + labelHeight / 2 + 5,
      };
      let score = Math.abs(t - 0.5) * 12;
      nodeZones.forEach((zone) => {
        score += overlapArea(rect, zone) * 1.4;
      });
      placedLabels.forEach((other) => {
        score += overlapArea(rect, other) * 3.2;
      });
      if (rect.x1 < 6 || rect.x2 > 994) score += 900;
      if (rect.y1 < 12 || rect.y2 > 634) score += 900;
      if (score < best.score) best = { x: lx, y: ly, score };
    });
    placedLabels.push({
      x1: best.x - labelWidth / 2,
      y1: best.y - labelHeight / 2,
      x2: best.x + labelWidth / 2,
      y2: best.y + labelHeight / 2,
    });

    const dash =
      relation.type === 'mystere'
        ? '7 6'
        : relation.type === 'rivalite'
          ? '2 5'
          : relation.type === 'conflit'
            ? '11 4'
            : undefined;
    edges.push({
      relation,
      path: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      labelX: best.x,
      labelY: best.y,
      labelWidth,
      labelText,
      color: meta.color,
      width: 1.5 + relation.strength * 0.65,
      dash,
    });
  });
  return edges;
}

/* ------------------------------------------------------------------ */
/* Characters page                                                     */
/* ------------------------------------------------------------------ */

export function CharactersPage() {
  const { activeProject, updateProject, notify, pendingCreate, consumeCreate, openShare } = useApp();
  const characters = activeProject?.characters ?? [];
  const relations = activeProject?.relations ?? [];

  const [view, setView] = useState<'graph' | 'gallery'>('graph');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRelationId, setSelectedRelationId] = useState<string | null>(null);
  const [charModal, setCharModal] = useState<{ character: Character | null } | null>(null);
  const [cardImportOpen, setCardImportOpen] = useState(false);
  const [relationModal, setRelationModal] = useState<{ relation: Relation | null; presetFrom?: string } | null>(null);
  const [confirmRelDelete, setConfirmRelDelete] = useState<Relation | null>(null);
  const [search, setSearch] = useState('');
  const [positions, setPositions] = useState<Record<string, GraphPoint>>(() => ({
    ...(activeProject?.graph ?? {}),
  }));
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const dragRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    pointerId: number;
    latest: GraphPoint;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Synchronise les positions du graphe avec le projet.
  useEffect(() => {
    const defaults = autoLayoutPositions(characters.length);
    setPositions((previous) => {
      const next: Record<string, GraphPoint> = {};
      characters.forEach((character, index) => {
        next[character.id] =
          activeProject?.graph[character.id] ?? previous[character.id] ?? defaults[index] ?? { x: 500, y: 320 };
      });
      return next;
    });
  }, [characters, activeProject?.graph, activeProject]);

  // Garde une sélection cohérente.
  useEffect(() => {
    if (selectedRelationId && relations.some((relation) => relation.id === selectedRelationId)) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedRelationId) setSelectedRelationId(null);
    if (selectedId && characters.some((character) => character.id === selectedId)) return;
    setSelectedId(characters[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characters, relations]);

  function openRelation(presetFrom?: string) {
    if (characters.length < 2) {
      notify('Ajoutez au moins deux personnages pour créer un lien.', 'info');
      setCharModal({ character: null });
      return;
    }
    setRelationModal({ relation: null, presetFrom });
  }

  useEffect(() => {
    if (!pendingCreate) return;
    if (pendingCreate === 'character') {
      setCharModal({ character: null });
      consumeCreate();
    } else if (pendingCreate === 'relation') {
      consumeCreate();
      openRelation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCreate]);

  if (!activeProject) return null;

  const selectedChar = characters.find((character) => character.id === selectedId) ?? null;
  const selectedRelation = relations.find((relation) => relation.id === selectedRelationId) ?? null;
  const edges = buildEdges(relations, positions, characters);

  const filteredCharacters = characters.filter((character) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [character.name, character.tagline, character.description, character.motivation, character.role, ...character.traits]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  function clientToSvg(clientX: number, clientY: number): GraphPoint {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const transformed = point.matrixTransform(matrix.inverse());
    return { x: transformed.x, y: transformed.y };
  }

  function handleNodePointerDown(event: ReactPointerEvent<SVGGElement>, character: Character) {
    if (event.button !== 0) return;
    event.stopPropagation();
    suppressClickRef.current = false;
    const position = positions[character.id] ?? { x: 500, y: 320 };
    const pointer = clientToSvg(event.clientX, event.clientY);
    dragRef.current = {
      id: character.id,
      offsetX: position.x - pointer.x,
      offsetY: position.y - pointer.y,
      moved: false,
      pointerId: event.pointerId,
      latest: position,
    };
    setDraggingId(character.id);
    try {
      svgRef.current?.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture may be unavailable in some browsers.
    }
  }

  function handleSvgPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const pointer = clientToSvg(event.clientX, event.clientY);
    const x = clamp(pointer.x + drag.offsetX, 74, 926);
    const y = clamp(pointer.y + drag.offsetY, 74, 536);
    const previous = positionsRef.current[drag.id] ?? drag.latest;
    if (!drag.moved && Math.hypot(previous.x - x, previous.y - y) < 4) return;
    drag.moved = true;
    suppressClickRef.current = true;
    const next = { x: Math.round(x), y: Math.round(y) };
    drag.latest = next;
    setPositions((prev) => ({ ...prev, [drag.id]: next }));
  }

  function finishDrag(event?: ReactPointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDraggingId(null);
    if (event) {
      try {
        svgRef.current?.releasePointerCapture(drag.pointerId);
      } catch {
        // Ignore capture release errors.
      }
    }
    if (drag.moved) {
      const finalPosition = drag.latest;
      updateProject((project) => ({
        ...project,
        graph: { ...project.graph, [drag.id]: finalPosition },
      }));
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 90);
    }
  }

  function handleNodeClick(character: Character) {
    if (suppressClickRef.current) return;
    setSelectedId(character.id);
    setSelectedRelationId(null);
  }

  function resetLayout() {
    const slots = autoLayoutPositions(characters.length);
    const next: Record<string, GraphPoint> = {};
    characters.forEach((character, index) => {
      next[character.id] = slots[index] ?? { x: 500, y: 320 };
    });
    setPositions(next);
    updateProject((project) => ({ ...project, graph: next }));
    notify('Disposition du graphe réinitialisée.', 'info');
  }

  function selectCharacter(id: string) {
    setSelectedId(id);
    setSelectedRelationId(null);
  }

  function handleCharDeleted() {
    setSelectedId(null);
    setSelectedRelationId(null);
  }

  function handleRelationDeleted() {
    updateProject((project) => ({
      ...project,
      relations: project.relations.filter((item) => item.id !== confirmRelDelete?.id),
    }));
    notify('Lien supprimé.');
    setConfirmRelDelete(null);
    setSelectedRelationId(null);
  }

  return (
    <div className="characters-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Personnages</span>
          <h1>Votre distribution</h1>
          <p>Donnez vie à vos personnages, puis tissez les liens qui les unissent ou les opposent.</p>
        </div>
        <div className="page-actions">
          {characters.length > 0 && (
            <ViewToggle
              ariaLabel="Mode d’affichage des personnages"
              value={view}
              onChange={setView}
              options={[
                { value: 'graph', label: 'Graphe', icon: Network },
                { value: 'gallery', label: 'Cartes', icon: LayoutGrid },
              ]}
            />
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setCardImportOpen(true)}
            title="Importer des éléments depuis un export Trame"
          >
            <Upload size={16} /> Importer
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => openRelation()}>
            <Link2 size={16} /> Nouveau lien
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setCharModal({ character: null })}>
            <Plus size={17} /> Nouveau personnage
          </button>
        </div>
      </header>

      {characters.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Users}
            title="Votre distribution prend vie ici"
            text="Créez votre premier personnage : un nom, une accroche, un désir. Ajoutez ensuite d’autres visages et reliez-les pour voir se dessiner le réseau de votre roman."
            action={
              <>
                <button type="button" className="btn btn-primary" onClick={() => setCharModal({ character: null })}>
                  <Plus size={16} /> Créer mon premier personnage
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setCardImportOpen(true)}>
                  <Upload size={16} /> Importer
                </button>
              </>
            }
          />
        </div>
      ) : view === 'graph' ? (
        <div className="graph-layout">
          <section className="panel graph-panel">
            <div className="graph-head">
              <div className="graph-legend">
                {(Object.keys(RELATION_TYPES) as RelationType[])
                  .filter((key) => relations.some((relation) => relation.type === key))
                  .map((key) => (
                    <span key={key}>
                      <i style={{ background: RELATION_TYPES[key].color }} />
                      {RELATION_TYPES[key].label}
                    </span>
                  ))}
                {relations.length === 0 && <span className="graph-legend-empty">Aucun lien pour l’instant</span>}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetLayout}>
                <RotateCcw size={14} /> Réorganiser
              </button>
            </div>

            <div className="graph-canvas">
              <svg
                ref={svgRef}
                className="graph-svg"
                viewBox="0 0 1000 640"
                role="img"
                aria-label="Graphe des relations entre personnages"
                onPointerMove={handleSvgPointerMove}
                onPointerUp={(event) => finishDrag(event)}
                onPointerCancel={(event) => finishDrag(event)}
              >
                <defs>
                  <pattern id="graph-dots" width="26" height="26" patternUnits="userSpaceOnUse">
                    <circle cx="1.5" cy="1.5" r="1.1" fill="#DAD1C1" />
                  </pattern>
                  {characters
                    .filter((character) => character.image)
                    .map((character) => (
                      <clipPath key={character.id} id={`gclip-${character.id}`}>
                        <circle cx="0" cy="0" r="46" />
                      </clipPath>
                    ))}
                </defs>

                <rect
                  width="1000"
                  height="640"
                  fill="#FBF8F1"
                  onClick={() => {
                    setSelectedId(null);
                    setSelectedRelationId(null);
                  }}
                />
                <rect width="1000" height="640" fill="url(#graph-dots)" opacity="0.65" pointerEvents="none" />
                <circle cx="140" cy="120" r="170" fill="#E7A17F" opacity="0.07" pointerEvents="none" />
                <circle cx="860" cy="540" r="200" fill="#5B9A86" opacity="0.07" pointerEvents="none" />

                {/* Liens */}
                {edges.map((edge) => {
                  const { relation } = edge;
                  const isSelected = selectedRelationId === relation.id;
                  const isConnected = Boolean(
                    selectedId && (relation.fromId === selectedId || relation.toId === selectedId),
                  );
                  const dimmed = selectedRelationId
                    ? !isSelected
                    : selectedId
                      ? !isConnected
                      : false;
                  return (
                    <g
                      key={relation.id}
                      className={cx('graph-edge', isSelected && 'selected')}
                      opacity={dimmed ? 0.28 : 0.95}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedRelationId(relation.id);
                        setSelectedId(null);
                      }}
                    >
                      <path
                        d={edge.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="18"
                        pointerEvents="stroke"
                        style={{ cursor: 'pointer' }}
                      />
                      <path
                        d={edge.path}
                        fill="none"
                        stroke={edge.color}
                        strokeWidth={isSelected || isConnected ? edge.width + 0.7 : edge.width}
                        strokeLinecap="round"
                        strokeDasharray={edge.dash}
                        pointerEvents="none"
                      />
                      <g pointerEvents="all" style={{ cursor: 'pointer' }}>
                        <rect
                          x={edge.labelX - edge.labelWidth / 2}
                          y={edge.labelY - 12.5}
                          width={edge.labelWidth}
                          height={25}
                          rx={12.5}
                          fill={isSelected ? edge.color : '#FFFDF8'}
                          stroke={edge.color}
                          strokeWidth={1.2}
                          strokeOpacity={isSelected ? 1 : 0.45}
                        />
                        <text
                          x={edge.labelX}
                          y={edge.labelY + 4.2}
                          textAnchor="middle"
                          className="edge-label"
                          fill={isSelected ? '#FFFFFF' : edge.color}
                          pointerEvents="none"
                        >
                          {edge.labelText}
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* Personnages */}
                {characters.map((character) => {
                  const position = positions[character.id] ?? { x: 500, y: 320 };
                  const roleMeta = ROLES[character.role];
                  const isSelected = selectedId === character.id;
                  const isEndpoint =
                    selectedRelation &&
                    (selectedRelation.fromId === character.id || selectedRelation.toId === character.id);
                  const isDragging = draggingId === character.id;
                  const dimmed = Boolean(selectedRelationId && !isEndpoint);
                  return (
                    <g
                      key={character.id}
                      transform={`translate(${position.x}, ${position.y})`}
                      className={cx('graph-node', isSelected && 'selected', isDragging && 'dragging')}
                      opacity={dimmed ? 0.5 : 1}
                      onPointerDown={(event) => handleNodePointerDown(event, character)}
                      onClick={() => handleNodeClick(character)}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        setCharModal({ character });
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          selectCharacter(character.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`${character.name}, ${roleMeta.label}. Glissez pour déplacer, Entrée pour sélectionner.`}
                    >
                      {(isSelected || isEndpoint) && (
                        <circle
                          r="58"
                          fill="none"
                          stroke={roleMeta.color}
                          strokeWidth="1.6"
                          strokeDasharray="3 6"
                          opacity="0.85"
                        />
                      )}
                      <circle r="52" fill={roleMeta.color} opacity="0.08" />
                      <circle r="48.5" fill="#FFFDF8" stroke={roleMeta.color} strokeWidth="3" />
                      {character.image ? (
                        <>
                          <image
                            href={character.image}
                            x="-46"
                            y="-46"
                            width="92"
                            height="92"
                            preserveAspectRatio="xMidYMid slice"
                            clipPath={`url(#gclip-${character.id})`}
                          />
                          <circle r="46" fill="none" stroke="rgba(20,20,15,0.08)" strokeWidth="1.5" />
                        </>
                      ) : (
                        <>
                          <circle r="46" fill={character.color} />
                          <circle r="42" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
                          <text y="11" textAnchor="middle" className="node-initials" fill="#FFF9EF">
                            {getInitials(character.name)}
                          </text>
                        </>
                      )}
                      <circle cx="36" cy="34" r="8.5" fill="#FFFDF8" />
                      <circle cx="36" cy="34" r="5.5" fill={roleMeta.color} />
                      <text y="73" textAnchor="middle" className="node-name">
                        {truncate(character.name, 22)}
                      </text>
                      <text y="91" textAnchor="middle" className="node-role" fill={roleMeta.color}>
                        {truncate(character.tagline || roleMeta.label, 25).toUpperCase()}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="graph-hint">
              <span>
                <i className="hint-grip" /> Glissez une carte pour la déplacer
              </span>
              <span>
                <i className="hint-dot" /> Cliquez pour explorer
              </span>
              <span>
                <i className="hint-double" /> Double-cliquez pour modifier
              </span>
            </div>
          </section>

          {selectedRelation ? (
            (() => {
              const from = characters.find((character) => character.id === selectedRelation.fromId);
              const to = characters.find((character) => character.id === selectedRelation.toId);
              const meta = RELATION_TYPES[selectedRelation.type];
              return (
                <aside className="panel inspector relation-inspector">
                  <div className="relation-insp-hero" style={{ background: meta.bg }}>
                    <span className="relation-type-badge" style={{ color: meta.color }}>
                      <i style={{ background: meta.color }} /> {meta.label}
                    </span>
                    <div className="relation-endpoints">
                      <button type="button" className="relation-endpoint" onClick={() => from && selectCharacter(from.id)}>
                        {from && <Avatar character={from} size={56} />}
                        <strong>{from?.name ?? 'Inconnu'}</strong>
                      </button>
                      <span className="relation-link-glyph" style={{ color: meta.color }}>
                        <Link2 size={20} />
                        <em>{selectedRelation.strength}</em>
                      </span>
                      <button type="button" className="relation-endpoint" onClick={() => to && selectCharacter(to.id)}>
                        {to && <Avatar character={to} size={56} />}
                        <strong>{to?.name ?? 'Inconnu'}</strong>
                      </button>
                    </div>
                  </div>
                  <div className="inspector-body">
                    <span className="section-kicker">Lien entre personnages</span>
                    <h2>{selectedRelation.label || meta.label}</h2>
                    <p className="inspector-tagline">{meta.description}</p>
                    <div className="inspector-block">
                      <span className="block-label">Intensité du lien</span>
                      <div className="strength-display">
                        {[1, 2, 3].map((level) => (
                          <i
                            key={level}
                            className={level <= selectedRelation.strength ? 'on' : ''}
                            style={level <= selectedRelation.strength ? { background: meta.color } : undefined}
                          />
                        ))}
                        <span>{STRENGTH_LABELS[selectedRelation.strength]}</span>
                      </div>
                    </div>
                    <div className="inspector-actions column">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setRelationModal({ relation: selectedRelation })}
                      >
                        <Pencil size={14} /> Modifier ce lien
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-sm"
                        onClick={() => setConfirmRelDelete(selectedRelation)}
                      >
                        <Trash2 size={14} /> Supprimer le lien
                      </button>
                    </div>
                  </div>
                </aside>
              );
            })()
          ) : selectedChar ? (
            (() => {
              const charRelations = relations.filter(
                (relation) => relation.fromId === selectedChar.id || relation.toId === selectedChar.id,
              );
              return (
                <aside className="panel inspector">
                  <div className="inspector-hero">
                    {selectedChar.image ? (
                      <img src={selectedChar.image} alt={`Portrait de ${selectedChar.name}`} />
                    ) : (
                      <div
                        className="inspector-monogram"
                        style={{
                          background: `linear-gradient(140deg, ${selectedChar.color} 0%, #1E2A26 145%)`,
                        }}
                      >
                        {getInitials(selectedChar.name)}
                      </div>
                    )}
                    <span className="inspector-role">
                      <RoleBadge role={selectedChar.role} />
                    </span>
                  </div>
                  <div className="inspector-body">
                    <span className="section-kicker">Fiche personnage</span>
                    <h2>{selectedChar.name}</h2>
                    <p className="inspector-tagline">
                      {selectedChar.tagline || ROLES[selectedChar.role].description}
                    </p>
                    {(selectedChar.age || selectedChar.traits.length > 0) && (
                      <div className="trait-row">
                        {selectedChar.age && <span className="fact-chip">{selectedChar.age}</span>}
                        {selectedChar.traits.map((trait) => (
                          <span key={trait} className="trait-chip">
                            {trait}
                          </span>
                        ))}
                      </div>
                    )}
                    {selectedChar.description && <p className="inspector-desc">{selectedChar.description}</p>}

                    {selectedChar.motivation && (
                      <div className="inspector-block motivation">
                        <span className="block-label">
                          <Quote size={12} /> Motivation
                        </span>
                        <p>{selectedChar.motivation}</p>
                      </div>
                    )}
                    {selectedChar.secret && (
                      <div className="inspector-block secret">
                        <span className="block-label">
                          <Lock size={12} /> Secret
                        </span>
                        <p>{selectedChar.secret}</p>
                      </div>
                    )}
                    {selectedChar.arc && (
                      <div className="inspector-block arc">
                        <span className="block-label">Arc de transformation</span>
                        <p>{selectedChar.arc}</p>
                      </div>
                    )}

                    <div className="inspector-relations">
                      <span className="block-label">Relations · {charRelations.length}</span>
                      {charRelations.length === 0 ? (
                        <p className="inline-empty">Aucun lien pour l’instant. Reliez ce personnage aux autres.</p>
                      ) : (
                        <div className="relation-list">
                          {charRelations.map((relation) => {
                            const otherId =
                              relation.fromId === selectedChar.id ? relation.toId : relation.fromId;
                            const other = characters.find((character) => character.id === otherId);
                            const meta = RELATION_TYPES[relation.type];
                            return (
                              <button
                                key={relation.id}
                                type="button"
                                className="relation-item"
                                onClick={() => {
                                  setSelectedRelationId(relation.id);
                                  setSelectedId(null);
                                }}
                              >
                                <span className="relation-dot" style={{ background: meta.color }} />
                                <span className="relation-item-text">
                                  <strong>{other?.name ?? 'Inconnu'}</strong>
                                  <small style={{ color: meta.color }}>
                                    {relation.label || meta.label} · {meta.label}
                                  </small>
                                </span>
                                <ChevronRight size={15} />
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        className="btn btn-soft btn-sm relation-add-btn"
                        onClick={() => openRelation(selectedChar.id)}
                      >
                        <Plus size={14} /> Nouveau lien
                      </button>
                    </div>

                    <div className="inspector-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setCharModal({ character: selectedChar })}
                      >
                        <Pencil size={14} /> Modifier la fiche
                      </button>
                    </div>
                  </div>
                </aside>
              );
            })()
          ) : (
            <aside className="panel inspector inspector-empty">
              <span className="empty-icon">
                <Network size={24} />
              </span>
              <h3>Explorez votre distribution</h3>
              <p>
                Cliquez sur une carte du graphe pour afficher sa fiche complète, ou choisissez un personnage ci-dessous.
              </p>
              <div className="inspector-quick-list">
                {characters.map((character) => (
                  <button key={character.id} type="button" onClick={() => selectCharacter(character.id)}>
                    <Avatar character={character} size={32} />
                    <span>
                      <strong>{character.name}</strong>
                      <small>{ROLES[character.role].label}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            </aside>
          )}
        </div>
      ) : (
        <>
          <div className="gallery-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un nom, un rôle, un trait…"
                aria-label="Rechercher un personnage"
              />
            </div>
            <span className="gallery-count">
              {filteredCharacters.length === characters.length
                ? `${characters.length} personnage${characters.length > 1 ? 's' : ''} · ${relations.length} lien${relations.length > 1 ? 's' : ''}`
                : `${filteredCharacters.length} résultat${filteredCharacters.length > 1 ? 's' : ''} sur ${characters.length}`}
            </span>
          </div>

          <div className="char-grid">
            {filteredCharacters.map((character) => {
              const charRelations = relations.filter(
                (relation) => relation.fromId === character.id || relation.toId === character.id,
              );
              return (
                <article key={character.id} className="char-card">
                  <div
                    className="char-card-media"
                    style={
                      character.image
                        ? undefined
                        : {
                            background: `linear-gradient(145deg, ${character.color}1F 0%, ${character.color}55 100%)`,
                          }
                    }
                  >
                    {character.image ? (
                      <img src={character.image} alt={`Portrait de ${character.name}`} loading="lazy" />
                    ) : (
                      <span className="char-monogram" style={{ color: character.color }}>
                        {getInitials(character.name)}
                      </span>
                    )}
                    <span className="char-role">
                      <RoleBadge role={character.role} />
                    </span>
                    <button
                      type="button"
                      className="icon-btn char-edit"
                      onClick={() => setCharModal({ character })}
                      aria-label={`Modifier ${character.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                  <div className="char-card-body">
                    <h3>{character.name}</h3>
                    <p className="char-card-tagline">
                      {character.tagline || ROLES[character.role].description}
                    </p>
                    {character.description && <p className="char-card-desc">{character.description}</p>}

                    {charRelations.length > 0 && (
                      <div className="char-card-relations">
                        {charRelations.slice(0, 3).map((relation) => {
                          const otherId = relation.fromId === character.id ? relation.toId : relation.fromId;
                          const other = characters.find((item) => item.id === otherId);
                          const meta = RELATION_TYPES[relation.type];
                          return (
                            <span key={relation.id} className="char-rel-chip">
                              <i style={{ background: meta.color }} />
                              {truncate(relation.label || meta.label, 18)}
                              {other ? ` · ${other.name.split(' ')[0]}` : ''}
                            </span>
                          );
                        })}
                        {charRelations.length > 3 && (
                          <span className="char-rel-more">+{charRelations.length - 3}</span>
                        )}
                      </div>
                    )}

                    {character.motivation && (
                      <div className="char-card-quote">
                        <Quote size={13} />
                        <p>{character.motivation}</p>
                      </div>
                    )}

                    {character.traits.length > 0 && (
                      <div className="trait-row">
                        {character.traits.map((trait) => (
                          <span key={trait} className="trait-chip">
                            {trait}
                          </span>
                        ))}
                      </div>
                    )}

                    <footer className="char-card-foot">
                      <span>
                        {character.age ? `${character.age} · ` : ''}
                        {plural(charRelations.length, 'lien')}
                      </span>
                      <span className="card-foot-tools">
                        <button
                          type="button"
                          className="icon-btn icon-btn-xs card-share-btn"
                          onClick={() => openShare({ type: 'card', kind: 'character', id: character.id })}
                          aria-label={`Partager ${character.name} en image`}
                          title="Partager cette fiche en image"
                        >
                          <Share2 size={14} />
                        </button>
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => setCharModal({ character })}
                        >
                          <Pencil size={13} /> Modifier
                        </button>
                      </span>
                    </footer>
                  </div>
                </article>
              );
            })}

            <button type="button" className="char-add-card" onClick={() => setCharModal({ character: null })}>
              <span className="char-add-icon">
                <Plus size={22} />
              </span>
              <strong>Ajouter un personnage</strong>
              <small>Un nouveau visage pour votre histoire</small>
            </button>
          </div>

          {filteredCharacters.length === 0 && (
            <div className="panel gallery-empty">
              <EmptyState
                compact
                icon={Search}
                title="Aucun personnage trouvé"
                text="Essayez un autre nom, un rôle ou un trait de caractère."
                action={
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>
                    Effacer la recherche
                  </button>
                }
              />
            </div>
          )}
        </>
      )}

      {charModal && (
        <CharacterModal
          character={charModal.character}
          onClose={() => setCharModal(null)}
          onSaved={(id) => {
            setSelectedId(id);
            setSelectedRelationId(null);
          }}
          onDeleted={handleCharDeleted}
        />
      )}

      {relationModal && (
        <RelationModal
          relation={relationModal.relation}
          presetFrom={relationModal.presetFrom}
          onClose={() => setRelationModal(null)}
        />
      )}

      {cardImportOpen && (
        <SectionImportModal
          initialKind="characters"
          onClose={() => setCardImportOpen(false)}
          onImported={(result) => {
            if (result.firstCharacterId) {
              setSelectedId(result.firstCharacterId);
              setSelectedRelationId(null);
            }
          }}
        />
      )}

      <ConfirmDialog
        open={confirmRelDelete !== null}
        title="Supprimer ce lien ?"
        message={
          confirmRelDelete ? (
            <p>
              Le lien{' '}
              <strong>« {confirmRelDelete.label || RELATION_TYPES[confirmRelDelete.type].label} »</strong> disparaîtra du
              graphe. Les deux personnages restent dans votre distribution.
            </p>
          ) : null
        }
        confirmLabel="Supprimer le lien"
        onClose={() => setConfirmRelDelete(null)}
        onConfirm={handleRelationDeleted}
      />
    </div>
  );
}
