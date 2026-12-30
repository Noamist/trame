import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  Clapperboard,
  Compass,
  DoorOpen,
  Landmark,
  LayoutGrid,
  Link2,
  Map as MapIcon,
  MapPin,
  Pencil,
  Plus,
  Quote,
  Search,
  Share2,
  Trash2,
  Trees,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  Character,
  MapTheme,
  Place,
  PlaceLink,
  PlaceLinkType,
  PlacePin,
  PlaceType,
  Project,
  StoryMap,
} from '../types';
import {
  EVENT_TYPES,
  MAP_THEMES,
  MAP_THEME_ORDER,
  PLACE_COLORS,
  PLACE_LINK_TYPES,
  PLACE_LINK_TYPE_ORDER,
  PLACE_TYPES,
  PLACE_TYPE_ORDER,
  STATUSES,
} from '../lib/constants';
import { useApp } from '../store';
import { SectionImportModal } from '../components/SectionImportModal';
import {
  clamp,
  cx,
  formatShortEventDate,
  normalizePlaceName,
  placeLinkCurve,
  plural,
  sortedChapters,
  suggestMapPinPosition,
  uid,
} from '../lib/utils';
import {
  Avatar,
  CharacterChips,
  ConfirmDialog,
  EmptyState,
  Field,
  ImagePicker,
  Modal,
  ViewToggle,
} from '../components/ui';
import { PlaceArt } from '../components/PlaceArt';
import { MapBackdrop, MapCompass } from '../components/MapBackdrop';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

interface PlacePosition {
  x: number;
  y: number;
}

const EMPTY_PLACES: Place[] = [];
const EMPTY_CHARACTERS: Character[] = [];
const EMPTY_MAPS: StoryMap[] = [];
const EMPTY_PINS: PlacePin[] = [];
const EMPTY_LINKS: PlaceLink[] = [];

const PLACE_ICONS: Record<PlaceType, typeof MapPin> = {
  ville: Building2,
  batiment: Landmark,
  nature: Trees,
  interieur: DoorOpen,
  autre: Compass,
};

const FILTER_ORDER: PlaceType[] = PLACE_TYPE_ORDER;

/** Pointillés du trait de chaque type de lien sur la carte. */
const LINK_DASH: Record<PlaceLinkType, string | undefined> = {
  route: undefined,
  proximite: '0.5 6',
  passage: '7 5',
  frontiere: '10 4 2 4',
  autre: '2 4',
};

/** Retire un lieu du projet : fiches, cartes (épingles) et liens entre lieux. */
function removePlaceFromProject(project: Project, placeId: string): Project {
  return {
    ...project,
    places: project.places.filter((item) => item.id !== placeId),
    maps: project.maps.map((map) =>
      map.pins.some((pin) => pin.placeId === placeId)
        ? { ...map, pins: map.pins.filter((pin) => pin.placeId !== placeId) }
        : map,
    ),
    placeLinks: project.placeLinks.filter((link) => link.fromId !== placeId && link.toId !== placeId),
    chapters: project.chapters.map((chapter) =>
      chapter.placeId === placeId ? { ...chapter, placeId: '' } : chapter,
    ),
    events: project.events.map((event) => (event.placeId === placeId ? { ...event, placeId: '' } : event)),
  };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function PlaceTypeBadge({ type }: { type: PlaceType }) {
  const meta = PLACE_TYPES[type];
  const Icon = PLACE_ICONS[type];
  return (
    <span className="place-type-badge" style={{ color: meta.color, background: meta.bg }}>
      <Icon size={12} strokeWidth={2} />
      {meta.label}
    </span>
  );
}

/** Petit échantillon de trait pour un type de lien entre lieux. */
function LinkSample({ type }: { type: PlaceLinkType }) {
  return (
    <i
      className={cx('place-link-swatch', `type-${type}`)}
      style={{ color: PLACE_LINK_TYPES[type].color }}
      aria-hidden="true"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Modale de lieu                                                              */
/* -------------------------------------------------------------------------- */

function PlaceModal({
  place,
  onClose,
  onSaved,
}: {
  place: Place | null;
  onClose: () => void;
  onSaved: (id: string, created: boolean) => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'place-form';

  const [name, setName] = useState(place?.name ?? '');
  const [type, setType] = useState<PlaceType>(place?.type ?? 'ville');
  const [tagline, setTagline] = useState(place?.tagline ?? '');
  const [description, setDescription] = useState(place?.description ?? '');
  const [ambiance, setAmbiance] = useState(place?.ambiance ?? '');
  const [image, setImage] = useState(place?.image ?? '');
  const [color, setColor] = useState(
    place?.color ?? PLACE_COLORS[(activeProject?.places.length ?? 0) % PLACE_COLORS.length],
  );
  const [characterIds, setCharacterIds] = useState<string[]>(place?.characterIds ?? []);
  const [chapterIds, setChapterIds] = useState<string[]>(() =>
    (activeProject?.chapters ?? [])
      .filter((chapter) => Boolean(place) && chapter.placeId === place?.id)
      .map((chapter) => chapter.id),
  );
  const [eventIds, setEventIds] = useState<string[]>(() =>
    (activeProject?.events ?? [])
      .filter((event) => Boolean(place) && event.placeId === place?.id)
      .map((event) => event.id),
  );
  const [nameError, setNameError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  const chapters = sortedChapters(activeProject.chapters);
  const events = [...activeProject.events].sort(
    (a, b) => a.narrativePosition - b.narrativePosition || a.date.localeCompare(b.date),
  );

  function toggleCharacter(id: string) {
    setCharacterIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleChapter(id: string) {
    setChapterIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleEvent(id: string) {
    setEventIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError('Donnez un nom à ce lieu.');
      return;
    }
    if (!activeProject) return;
    const cleanName = name.trim();
    const oldName = place?.name ?? '';
    const id = place?.id ?? uid('lieu');
    const now = Date.now();
    const validCharacterIds = characterIds.filter((cid) =>
      activeProject.characters.some((character) => character.id === cid),
    );
    const data: Place = {
      id,
      name: cleanName,
      type,
      tagline: tagline.trim(),
      description: description.trim(),
      ambiance: ambiance.trim(),
      image,
      color,
      characterIds: validCharacterIds,
      createdAt: place?.createdAt ?? now,
      updatedAt: now,
    };

    const selectedChapters = new Set(chapterIds);
    const selectedEvents = new Set(eventIds);
    const nameKey = normalizePlaceName(cleanName);
    const oldKey = oldName ? normalizePlaceName(oldName) : '';
    // On aligne le texte « lieu » quand il suit le nom de la fiche (ou quand il est vide).
    const shouldSyncLocation = (item: { placeId: string; location: string }) => {
      const locationKey = normalizePlaceName(item.location);
      return item.placeId !== id || !locationKey || (Boolean(oldKey) && locationKey === oldKey);
    };

    updateProject((project) => ({
      ...project,
      places: place
        ? project.places.map((item) => (item.id === id ? data : item))
        : [...project.places, data],
      chapters: project.chapters.map((chapter) => {
        const checked = selectedChapters.has(chapter.id);
        if (checked) {
          return {
            ...chapter,
            placeId: id,
            location: shouldSyncLocation(chapter) ? cleanName : chapter.location,
          };
        }
        if (chapter.placeId === id) {
          return { ...chapter, placeId: '' };
        }
        if (!chapter.placeId && nameKey && normalizePlaceName(chapter.location) === nameKey) {
          return { ...chapter, placeId: id };
        }
        return chapter;
      }),
      events: project.events.map((item) => {
        const checked = selectedEvents.has(item.id);
        if (checked) {
          return {
            ...item,
            placeId: id,
            location: shouldSyncLocation(item) ? cleanName : item.location,
          };
        }
        if (item.placeId === id) {
          return { ...item, placeId: '' };
        }
        if (!item.placeId && nameKey && normalizePlaceName(item.location) === nameKey) {
          return { ...item, placeId: id };
        }
        return item;
      }),
    }));

    notify(
      place
        ? 'Lieu mis à jour.'
        : 'Lieu ajouté à votre histoire et posé sur la carte active.',
    );
    onSaved(id, !place);
    onClose();
  }

  function handleDelete() {
    if (!place) return;
    const placeId = place.id;
    updateProject((project) => removePlaceFromProject(project, placeId));
    notify('Lieu supprimé.');
    onClose();
  }

  return (
    <>
      <Modal
        title={place ? 'Modifier le lieu' : 'Nouveau lieu'}
        subtitle={
          place
            ? 'Ajustez son ambiance, son image et les scènes qui s’y déroulent.'
            : 'Posez le décor : un nom, une atmosphère, et les éléments du récit qui s’y rattachent.'
        }
        icon={<MapPin size={19} />}
        onClose={onClose}
        size="lg"
        footer={
          <>
            {place && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {place ? 'Enregistrer le lieu' : 'Ajouter le lieu'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="Nom du lieu" required error={nameError}>
            <input
              className={cx('input input-lg', nameError && 'has-error')}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (nameError) setNameError('');
              }}
              placeholder="Ex. Phare de Valmore"
              maxLength={90}
              data-autofocus
            />
          </Field>

          <Field label="Type de lieu">
            <div className="place-type-grid" role="group" aria-label="Type de lieu">
              {PLACE_TYPE_ORDER.map((key) => {
                const meta = PLACE_TYPES[key];
                const Icon = PLACE_ICONS[key];
                const active = type === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('place-type-option', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setType(key)}
                    aria-pressed={active}
                  >
                    <Icon size={17} strokeWidth={1.9} />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="place-type-hint">{PLACE_TYPES[type].description}</p>
          </Field>

          <div className="form-row">
            <Field label="Accroche" hint="Une phrase courte qui résume l’atmosphère du lieu.">
              <input
                className="input"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                placeholder="Ex. Le quai où tout recommence"
                maxLength={100}
              />
            </Field>
            <Field label="Couleur d’identité">
              <div className="color-picker">
                {PLACE_COLORS.map((item) => (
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

          <div className="form-row">
            <Field label="Description">
              <textarea
                className="textarea"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="À quoi ressemble ce lieu ? Qui le fréquente ? Qu’y trouve-t-on ?"
                maxLength={600}
              />
            </Field>
            <Field label="Ambiance" hint="Sons, odeurs, lumière : ce que l’on ressent sur place.">
              <textarea
                className="textarea"
                rows={3}
                value={ambiance}
                onChange={(event) => setAmbiance(event.target.value)}
                placeholder="Ex. Odeur de papier moisi, lumière jaune des lampes…"
                maxLength={400}
              />
            </Field>
          </div>

          <Field
            label="Image du lieu"
            hint="Facultatif. Sans image, une illustration est dessinée automatiquement selon le type de lieu."
          >
            <ImagePicker value={image} onChange={setImage} compact maxSize={1200} />
          </Field>

          <Field label="Personnages présents" hint="Qui habite, travaille ou revient dans ce lieu ?">
            <CharacterChips
              characters={activeProject.characters}
              selected={characterIds}
              onToggle={toggleCharacter}
              emptyText="Créez d’abord des personnages pour les rattacher à ce lieu."
            />
          </Field>

          <div className="place-link-columns">
            <Field label="Scènes qui se déroulent ici" hint={`Cochées : ${chapterIds.length} sur ${chapters.length}`}>
              {chapters.length === 0 ? (
                <p className="inline-empty">Aucune scène dans ce projet pour l’instant.</p>
              ) : (
                <div className="place-check-list" role="group" aria-label="Scènes qui se déroulent ici">
                  {chapters.map((chapter) => {
                    const active = chapterIds.includes(chapter.id);
                    const meta = STATUSES[chapter.status];
                    return (
                      <button
                        key={chapter.id}
                        type="button"
                        className={cx('place-check-item', active && 'active')}
                        onClick={() => toggleChapter(chapter.id)}
                        aria-pressed={active}
                      >
                        <span className="place-check-box">
                          {active && <Check size={11} strokeWidth={3.2} />}
                        </span>
                        <span className="place-check-num" style={{ color: meta.color }}>
                          {String(chapter.order).padStart(2, '0')}
                        </span>
                        <span className="place-check-title">{chapter.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>

            <Field
              label="Événements qui se déroulent ici"
              hint={`Cochés : ${eventIds.length} sur ${events.length}`}
            >
              {events.length === 0 ? (
                <p className="inline-empty">Aucun événement dans ce projet pour l’instant.</p>
              ) : (
                <div className="place-check-list" role="group" aria-label="Événements qui se déroulent ici">
                  {events.map((item) => {
                    const active = eventIds.includes(item.id);
                    const meta = EVENT_TYPES[item.type];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={cx('place-check-item', active && 'active')}
                        onClick={() => toggleEvent(item.id)}
                        aria-pressed={active}
                      >
                        <span className="place-check-box">
                          {active && <Check size={11} strokeWidth={3.2} />}
                        </span>
                        <span className="place-check-dot" style={{ background: meta.color }} />
                        <span className="place-check-date">{formatShortEventDate(item)}</span>
                        <span className="place-check-title">{item.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
          </div>
        </form>
      </Modal>

      {place && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer ce lieu ?"
          message={
            <>
              <p>
                <strong>« {place.name} »</strong> sera retiré de vos cartes et de vos fiches.
              </p>
              <p className="confirm-hint">
                Les scènes et les événements qui s’y déroulent restent intacts : ils perdent simplement leur lien avec
                ce lieu. Les liens entre lieux qui partent de ce lieu sont aussi retirés.
              </p>
            </>
          }
          confirmLabel="Supprimer le lieu"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Modale de carte                                                             */
/* -------------------------------------------------------------------------- */

function MapModal({
  map,
  canDelete,
  onClose,
  onSaved,
  onDeleted,
}: {
  map: StoryMap | null;
  canDelete: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'map-form';
  const [name, setName] = useState(map?.name ?? '');
  const [description, setDescription] = useState(map?.description ?? '');
  const [theme, setTheme] = useState<MapTheme>(map?.theme ?? 'cote');
  const [nameError, setNameError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setNameError('Donnez un nom à cette carte.');
      return;
    }
    if (!activeProject) return;
    const now = Date.now();
    if (map) {
      updateProject((project) => ({
        ...project,
        maps: project.maps.map((item) =>
          item.id === map.id
            ? { ...item, name: name.trim(), description: description.trim(), theme, updatedAt: now }
            : item,
        ),
      }));
      notify('Carte mise à jour.');
      onSaved(map.id);
    } else {
      const next: StoryMap = {
        id: uid('carte'),
        name: name.trim(),
        description: description.trim(),
        theme,
        pins: [],
        createdAt: now,
        updatedAt: now,
      };
      updateProject((project) => ({ ...project, maps: [...project.maps, next] }));
      notify('Nouvelle carte créée.');
      onSaved(next.id);
    }
    onClose();
  }

  function handleDelete() {
    if (!map || !canDelete) return;
    updateProject((project) => ({ ...project, maps: project.maps.filter((item) => item.id !== map.id) }));
    notify('Carte supprimée.');
    onDeleted();
    onClose();
  }

  return (
    <>
      <Modal
        title={map ? 'Modifier la carte' : 'Nouvelle carte'}
        subtitle={
          map
            ? 'Changez son nom, son ambiance ou sa description.'
            : 'Créez une carte pour un autre point de vue : le port, un quartier, l’intérieur d’un bâtiment…'
        }
        icon={<MapIcon size={19} />}
        onClose={onClose}
        size="md"
        footer={
          <>
            {map && canDelete && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {map ? 'Enregistrer la carte' : 'Créer la carte'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="Nom de la carte" required error={nameError}>
            <input
              className={cx('input input-lg', nameError && 'has-error')}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (nameError) setNameError('');
              }}
              placeholder="Ex. Valmore et sa côte, Le port, Plan du phare…"
              maxLength={80}
              data-autofocus
            />
          </Field>

          <Field label="Description" hint="Facultatif. À quoi sert cette carte ?">
            <textarea
              className="textarea"
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Ex. Les lieux du port et leurs accès."
              maxLength={240}
            />
          </Field>

          <Field label="Ambiance de la carte" hint="Le fond de carte change selon le décor choisi.">
            <div className="map-theme-grid" role="group" aria-label="Ambiance de la carte">
              {MAP_THEME_ORDER.map((key) => {
                const meta = MAP_THEMES[key];
                const active = theme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('map-theme-option', active && 'active')}
                    style={active ? { borderColor: meta.accent } : undefined}
                    onClick={() => setTheme(key)}
                    aria-pressed={active}
                  >
                    <span className={cx('map-theme-preview', `theme-${key}`)} aria-hidden="true" />
                    <span className="map-theme-text">
                      <strong>{meta.label}</strong>
                      <small>{meta.description}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>

          {map && (
            <p className="field-hint map-modal-note">
              {canDelete
                ? 'Supprimer une carte retire ses épingles. Vos fiches lieux et les liens entre lieux restent intacts.'
                : 'Votre projet garde toujours au moins une carte.'}
            </p>
          )}
        </form>
      </Modal>

      {map && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer cette carte ?"
          message={
            <>
              <p>
                <strong>« {map.name} »</strong> et ses épingles seront supprimés.
              </p>
              <p className="confirm-hint">
                Vos fiches lieux restent dans la galerie et sur vos autres cartes. Les liens entre lieux sont conservés.
              </p>
            </>
          }
          confirmLabel="Supprimer la carte"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Modale de lien entre lieux                                                  */
/* -------------------------------------------------------------------------- */

function PlaceLinkModal({
  link,
  preset,
  onClose,
}: {
  link: PlaceLink | null;
  preset?: { fromId: string; toId: string };
  onClose: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'place-link-form';
  const places = activeProject?.places ?? EMPTY_PLACES;
  const placeLinks = activeProject?.placeLinks ?? EMPTY_LINKS;

  const initialFrom =
    link?.fromId ?? (preset?.fromId && places.some((place) => place.id === preset.fromId) ? preset.fromId : places[0]?.id) ?? '';
  const initialTo =
    link?.toId ??
    (preset?.toId && preset.toId !== initialFrom && places.some((place) => place.id === preset.toId)
      ? preset.toId
      : places.find((place) => place.id !== initialFrom)?.id) ??
    '';
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);
  const [type, setType] = useState<PlaceLinkType>(link?.type ?? 'route');
  const [label, setLabel] = useState(link?.label ?? '');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  const fromPlace = places.find((place) => place.id === fromId);
  const toPlace = places.find((place) => place.id === toId);
  const meta = PLACE_LINK_TYPES[type];
  const previewLabel = (label.trim() || meta.label).slice(0, 28);

  function handleFromChange(value: string) {
    setFromId(value);
    if (value === toId) {
      const alternative = places.find((place) => place.id !== value);
      setToId(alternative?.id ?? '');
    }
    setError('');
  }

  function handleToChange(value: string) {
    setToId(value);
    if (value === fromId) {
      const alternative = places.find((place) => place.id !== value);
      setFromId(alternative?.id ?? '');
    }
    setError('');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!fromId || !toId) {
      setError('Choisissez deux lieux.');
      return;
    }
    if (fromId === toId) {
      setError('Choisissez deux lieux différents.');
      return;
    }
    const duplicate = placeLinks.some(
      (item) => item.id !== link?.id && pairKey(item.fromId, item.toId) === pairKey(fromId, toId),
    );
    if (duplicate) {
      setError('Ces deux lieux sont déjà reliés. Modifiez le lien existant.');
      return;
    }
    const data = { fromId, toId, type, label: label.trim() };
    if (link) {
      updateProject((project) => ({
        ...project,
        placeLinks: project.placeLinks.map((item) => (item.id === link.id ? { ...item, ...data } : item)),
      }));
      notify('Lien mis à jour.');
    } else {
      const id = uid('liend');
      updateProject((project) => ({
        ...project,
        placeLinks: [...project.placeLinks, { ...data, id, createdAt: Date.now() }],
      }));
      notify('Lien ajouté entre les lieux.');
    }
    onClose();
  }

  function handleDelete() {
    if (!link) return;
    updateProject((project) => ({
      ...project,
      placeLinks: project.placeLinks.filter((item) => item.id !== link.id),
    }));
    notify('Lien supprimé.');
    onClose();
  }

  return (
    <>
      <Modal
        title={link ? 'Modifier le lien' : 'Relier deux lieux'}
        subtitle={
          link
            ? 'Ajustez la nature et l’étiquette de ce lien.'
            : 'Dites comment ces deux lieux communiquent : route, passage, proximité…'
        }
        icon={<Link2 size={19} />}
        onClose={onClose}
        size="md"
        footer={
          <>
            {link && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary" disabled={places.length < 2}>
              <Link2 size={16} /> {link ? 'Enregistrer le lien' : 'Créer le lien'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          {places.length < 2 ? (
            <p className="inline-empty">Créez au moins deux lieux pour pouvoir les relier.</p>
          ) : (
            <>
              <div className="form-row">
                <Field label="Lieu de départ">
                  <select className="select" value={fromId} onChange={(event) => handleFromChange(event.target.value)}>
                    {places.map((place) => (
                      <option key={place.id} value={place.id}>
                        {place.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Lieu d’arrivée">
                  <select className="select" value={toId} onChange={(event) => handleToChange(event.target.value)}>
                    {places.map((place) => (
                      <option key={place.id} value={place.id}>
                        {place.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {error && (
                <p className="place-link-error" role="alert">
                  {error}
                </p>
              )}

              {fromPlace && toPlace && fromPlace.id !== toPlace.id && (
                <div className="place-link-preview" style={{ background: meta.bg }}>
                  <span className="place-link-preview-place">
                    <i style={{ background: fromPlace.color }} />
                    <strong>{fromPlace.name}</strong>
                  </span>
                  <span className="place-link-preview-line">
                    <LinkSample type={type} />
                    <em style={{ color: meta.color }}>{previewLabel}</em>
                    <LinkSample type={type} />
                  </span>
                  <span className="place-link-preview-place">
                    <i style={{ background: toPlace.color }} />
                    <strong>{toPlace.name}</strong>
                  </span>
                </div>
              )}

              <Field label="Nature du lien">
                <div className="place-link-type-grid" role="group" aria-label="Nature du lien">
                  {PLACE_LINK_TYPE_ORDER.map((key) => {
                    const item = PLACE_LINK_TYPES[key];
                    const active = type === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        className={cx('place-link-type-option', active && 'active')}
                        style={active ? { borderColor: item.color, background: item.bg, color: item.color } : undefined}
                        onClick={() => setType(key)}
                        aria-pressed={active}
                      >
                        <LinkSample type={key} />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <p className="field-hint place-link-type-hint">{meta.description}</p>
              </Field>

              <Field
                label="Étiquette du lien"
                hint="Facultatif. Laissez vide pour afficher le type de lien sur la carte."
              >
                <input
                  className="input"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Ex. 20 min à pied, sentier des douaniers, souterrain oublié…"
                  maxLength={48}
                />
              </Field>

              <p className="field-hint place-link-note">
                Le lien s’affiche sur les cartes où les deux lieux sont placés.
              </p>
            </>
          )}
        </form>
      </Modal>

      {link && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer ce lien ?"
          message={
            <>
              <p>
                Le lien entre <strong>« {fromPlace?.name ?? 'ce lieu'} »</strong> et{' '}
                <strong>« {toPlace?.name ?? 'ce lieu'} »</strong> sera supprimé de toutes les cartes.
              </p>
              <p className="confirm-hint">Les deux lieux et leurs fiches restent intacts.</p>
            </>
          }
          confirmLabel="Supprimer le lien"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Modale d'ajout de lieux à une carte                                         */
/* -------------------------------------------------------------------------- */

function AddPlacesModal({
  map,
  onClose,
  onAdd,
  onCreatePlace,
}: {
  map: StoryMap;
  onClose: () => void;
  onAdd: (placeIds: string[]) => void;
  onCreatePlace: () => void;
}) {
  const { activeProject } = useApp();
  const [selected, setSelected] = useState<Set<string>>(new Set());

  if (!activeProject) return null;

  const pinnedIds = new Set(map.pins.map((pin) => pin.placeId));
  const available = activeProject.places.filter((place) => !pinnedIds.has(place.id));
  const orderedSelection = available.filter((place) => selected.has(place.id)).map((place) => place.id);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <Modal
      title="Ajouter des lieux à la carte"
      subtitle={`Choisissez les lieux à placer sur « ${map.name} ».`}
      icon={<MapPin size={19} />}
      onClose={onClose}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onCreatePlace}>
            <Plus size={15} /> Créer un lieu
          </button>
          <span className="modal-foot-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={orderedSelection.length === 0}
            onClick={() => onAdd(orderedSelection)}
          >
            <Check size={16} /> Ajouter{orderedSelection.length > 0 ? ` (${orderedSelection.length})` : ''}
          </button>
        </>
      }
    >
      {available.length === 0 ? (
        <div className="add-places-empty">
          <span className="add-places-empty-icon">
            <MapPin size={20} />
          </span>
          <strong>Tous vos lieux sont déjà sur cette carte.</strong>
          <p>Créez un nouveau lieu pour l’ajouter, ou retirez un lieu de cette carte depuis sa fiche.</p>
        </div>
      ) : (
        <>
          <p className="add-places-hint">
            Les lieux sont posés automatiquement sur un emplacement libre ; vous pourrez les déplacer ensuite.
          </p>
          <div className="add-places-list" role="group" aria-label="Lieux disponibles">
            {available.map((place) => {
              const active = selected.has(place.id);
              const meta = PLACE_TYPES[place.type];
              const Icon = PLACE_ICONS[place.type];
              return (
                <button
                  key={place.id}
                  type="button"
                  className={cx('add-place-row', active && 'active')}
                  onClick={() => toggle(place.id)}
                  aria-pressed={active}
                >
                  <span className="add-place-check">{active && <Check size={12} strokeWidth={3.2} />}</span>
                  <span className="add-place-art">
                    <PlaceArt place={place} />
                  </span>
                  <span className="add-place-text">
                    <strong>{place.name}</strong>
                    <small style={{ color: meta.color }}>
                      <Icon size={11} /> {meta.label}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Page Lieux                                                                  */
/* -------------------------------------------------------------------------- */

export function PlacesPage() {
  const { activeProject, updateProject, notify, pendingCreate, consumeCreate, openShare } = useApp();
  const places = activeProject?.places ?? EMPTY_PLACES;
  const chapters = activeProject?.chapters ?? [];
  const events = activeProject?.events ?? [];
  const characters = activeProject?.characters ?? EMPTY_CHARACTERS;
  const maps = activeProject?.maps ?? EMPTY_MAPS;
  const placeLinks = activeProject?.placeLinks ?? EMPTY_LINKS;

  const [view, setView] = useState<'map' | 'gallery'>('map');
  const [activeMapId, setActiveMapId] = useState<string | null>(maps[0]?.id ?? null);
  const activeMap = maps.find((map) => map.id === activeMapId) ?? maps[0] ?? null;
  const activeMapKey = activeMap?.id ?? '';
  const activePins = activeMap?.pins ?? EMPTY_PINS;

  const [selectedId, setSelectedId] = useState<string | null>(activePins[0]?.placeId ?? null);
  const [placeModal, setPlaceModal] = useState<{ place: Place | null } | null>(null);
  const [cardImportOpen, setCardImportOpen] = useState(false);
  const [mapModal, setMapModal] = useState<{ map: StoryMap | null } | null>(null);
  const [linkModal, setLinkModal] = useState<{ link: PlaceLink | null; preset?: { fromId: string; toId: string } } | null>(
    null,
  );
  const [addPlacesOpen, setAddPlacesOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Place | null>(null);
  const [deleteMapTarget, setDeleteMapTarget] = useState<StoryMap | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<PlaceType | 'all'>('all');
  const [positions, setPositions] = useState<Record<string, PlacePosition>>(() => {
    const initial: Record<string, PlacePosition> = {};
    activePins.forEach((pin) => {
      initial[pin.placeId] = { x: pin.x, y: pin.y };
    });
    return initial;
  });
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const dragRef = useRef<{
    id: string;
    mapId: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
    pointerId: number;
    latest: PlacePosition;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Garde une carte active toujours valide (la dernière carte ne peut pas être supprimée).
  useEffect(() => {
    if (activeMapId && maps.some((map) => map.id === activeMapId)) return;
    setActiveMapId(maps[0]?.id ?? null);
  }, [maps, activeMapId]);

  // Charge les positions des épingles de la carte active (elles sont propres à chaque carte).
  useEffect(() => {
    const next: Record<string, PlacePosition> = {};
    activePins.forEach((pin) => {
      next[pin.placeId] = { x: pin.x, y: pin.y };
    });
    setPositions(next);
    setDraggingId(null);
    dragRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMapKey, activePins]);

  // Garde une sélection cohérente : un lieu présent sur la carte active.
  useEffect(() => {
    if (selectedId && activePins.some((pin) => pin.placeId === selectedId)) return;
    setSelectedId(activePins[0]?.placeId ?? null);
  }, [activePins, selectedId]);

  // Quitte le mode « Relier » quand on change de carte.
  useEffect(() => {
    setLinkMode(false);
    setLinkSourceId(null);
  }, [activeMapKey]);

  // Ouvre la modale de création depuis les raccourcis (Vue d'ensemble, etc.).
  useEffect(() => {
    if (pendingCreate === 'place' && activeProject) {
      setPlaceModal({ place: null });
      consumeCreate();
    }
  }, [pendingCreate, consumeCreate, activeProject]);

  if (!activeProject || !activeMap) return null;

  const activeMapIndex = Math.max(
    0,
    maps.findIndex((map) => map.id === activeMap.id),
  );
  const pinnedPlaces = activePins
    .map((pin) => {
      const place = places.find((item) => item.id === pin.placeId);
      return place ? { pin, place } : null;
    })
    .filter((item): item is { pin: PlacePin; place: Place } => item !== null);
  const pinnedIds = new Set(activePins.map((pin) => pin.placeId));
  const unpinnedPlaces = places.filter((place) => !pinnedIds.has(place.id));
  const visibleLinks = placeLinks.filter((link) => pinnedIds.has(link.fromId) && pinnedIds.has(link.toId));
  const linkPreviews = visibleLinks
    .map((link) => {
      const from = places.find((place) => place.id === link.fromId);
      const to = places.find((place) => place.id === link.toId);
      if (!from || !to) return null;
      const fromPin = activePins.find((pin) => pin.placeId === link.fromId);
      const toPin = activePins.find((pin) => pin.placeId === link.toId);
      const fromPos = positions[link.fromId] ?? fromPin ?? { x: 50, y: 50 };
      const toPos = positions[link.toId] ?? toPin ?? { x: 50, y: 50 };
      return {
        link,
        from,
        to,
        curve: placeLinkCurve(fromPos, toPos),
        meta: PLACE_LINK_TYPES[link.type],
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const query = normalizePlaceName(search);
  const filteredPlaces = places.filter((place) => {
    if (typeFilter !== 'all' && place.type !== typeFilter) return false;
    if (!query) return true;
    return normalizePlaceName(
      [place.name, place.tagline, place.description, place.ambiance, PLACE_TYPES[place.type].label].join(' '),
    ).includes(query);
  });

  const selectedPlace = pinnedPlaces.find((item) => item.place.id === selectedId)?.place ?? null;
  const selectedLinks = selectedPlace
    ? placeLinks.filter((link) => link.fromId === selectedPlace.id || link.toId === selectedPlace.id)
    : [];
  const linkedChapters = selectedPlace
    ? sortedChapters(chapters.filter((chapter) => chapter.placeId === selectedPlace.id))
    : [];
  const linkedEvents = selectedPlace
    ? events
        .filter((event) => event.placeId === selectedPlace.id)
        .sort((a, b) => a.date.localeCompare(b.date) || a.narrativePosition - b.narrativePosition)
    : [];
  const linkedCharacters = selectedPlace
    ? selectedPlace.characterIds
        .map((id) => characters.find((character) => character.id === id))
        .filter((character): character is Character => Boolean(character))
    : [];

  const linkSourcePlace = linkSourceId
    ? pinnedPlaces.find((item) => item.place.id === linkSourceId)?.place ?? null
    : null;
  const mapCaption = linkMode
    ? linkSourcePlace
      ? `Choisissez un second lieu pour relier « ${linkSourcePlace.name} »`
      : 'Cliquez sur un premier lieu, puis sur un second pour les relier'
    : draggingId
      ? 'Relâchez pour poser le lieu à cet endroit'
      : 'Faites glisser les lieux pour composer votre carte';

  function countType(type: PlaceType): number {
    return places.filter((place) => place.type === type).length;
  }

  /* ----- Cartes ----- */

  function handleMapSaved(id: string) {
    setActiveMapId(id);
  }

  function handleMapDeleted() {
    setActiveMapId(null);
    setLinkMode(false);
    setLinkSourceId(null);
  }

  function handleDeleteMap() {
    if (!deleteMapTarget) return;
    const target = deleteMapTarget;
    updateProject((project) => ({ ...project, maps: project.maps.filter((map) => map.id !== target.id) }));
    notify('Carte supprimée.');
    setDeleteMapTarget(null);
    if (activeMapId === target.id) setActiveMapId(null);
  }

  function handleAddPlaces(ids: string[]) {
    if (ids.length === 0) return;
    const mapId = activeMap.id;
    const now = Date.now();
    updateProject((project) => ({
      ...project,
      maps: project.maps.map((map) => {
        if (map.id !== mapId) return map;
        const pins = [...map.pins];
        ids.forEach((id) => {
          if (pins.some((pin) => pin.placeId === id)) return;
          if (!project.places.some((place) => place.id === id)) return;
          pins.push({ placeId: id, ...suggestMapPinPosition(pins) });
        });
        return { ...map, pins, updatedAt: now };
      }),
    }));
    notify(
      ids.length > 1
        ? `${ids.length} lieux ajoutés à « ${activeMap.name} ».`
        : `Lieu ajouté à « ${activeMap.name} ».`,
    );
    setAddPlacesOpen(false);
    setSelectedId(ids[0]);
  }

  function handleRemoveFromMap(placeId: string) {
    const place = places.find((item) => item.id === placeId);
    const mapId = activeMap.id;
    updateProject((project) => ({
      ...project,
      maps: project.maps.map((map) =>
        map.id === mapId
          ? { ...map, pins: map.pins.filter((pin) => pin.placeId !== placeId), updatedAt: Date.now() }
          : map,
      ),
    }));
    notify(`« ${place?.name ?? 'Lieu'} » retiré de « ${activeMap.name} ».`);
  }

  /* ----- Lieux ----- */

  function handlePlaceSaved(id: string, created: boolean) {
    if (created) {
      const mapId = activeMap.id;
      updateProject((project) => ({
        ...project,
        maps: project.maps.map((map) => {
          if (map.id !== mapId || map.pins.some((pin) => pin.placeId === id)) return map;
          return {
            ...map,
            pins: [...map.pins, { placeId: id, ...suggestMapPinPosition(map.pins) }],
            updatedAt: Date.now(),
          };
        }),
      }));
      setSelectedId(id);
      return;
    }
    if (activePins.some((pin) => pin.placeId === id)) setSelectedId(id);
  }

  function handleDeleteFromInspector() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    updateProject((project) => removePlaceFromProject(project, target.id));
    notify('Lieu supprimé.');
    setDeleteTarget(null);
    if (selectedId === target.id) setSelectedId(null);
  }

  /* ----- Liens entre lieux ----- */

  function toggleLinkMode() {
    if (linkMode) {
      setLinkMode(false);
      setLinkSourceId(null);
      return;
    }
    if (pinnedPlaces.length < 2) {
      notify('Placez au moins deux lieux sur cette carte pour les relier.', 'info');
      return;
    }
    setLinkMode(true);
    setLinkSourceId(null);
  }

  function openLinkEditor(link: PlaceLink) {
    setLinkMode(false);
    setLinkSourceId(null);
    setLinkModal({ link });
  }

  function openNewLinkFromInspector(placeId: string) {
    if (places.length < 2) {
      notify('Créez au moins deux lieux pour les relier.', 'info');
      return;
    }
    const other =
      pinnedPlaces.find((item) => item.place.id !== placeId)?.place ??
      places.find((place) => place.id !== placeId);
    if (!other) return;
    setLinkMode(false);
    setLinkSourceId(null);
    setLinkModal({ link: null, preset: { fromId: placeId, toId: other.id } });
  }

  function handleDeleteLink(linkId: string) {
    updateProject((project) => ({
      ...project,
      placeLinks: project.placeLinks.filter((link) => link.id !== linkId),
    }));
    notify('Lien supprimé.');
  }

  /* ----- Épingles : sélection et glisser-déposer ----- */

  function handlePinClick(place: Place) {
    if (suppressClickRef.current) return;
    if (linkMode) {
      if (!linkSourceId) {
        setLinkSourceId(place.id);
        return;
      }
      if (linkSourceId === place.id) {
        setLinkSourceId(null);
        return;
      }
      const fromId = linkSourceId;
      setLinkMode(false);
      setLinkSourceId(null);
      setLinkModal({ link: null, preset: { fromId, toId: place.id } });
      return;
    }
    setSelectedId(place.id);
  }

  function handlePinPointerDown(event: ReactPointerEvent<HTMLButtonElement>, place: Place) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const origin = positionsRef.current[place.id] ?? { x: 50, y: 50 };
    suppressClickRef.current = false;
    dragRef.current = {
      id: place.id,
      mapId: activeMap.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: origin.x,
      originY: origin.y,
      moved: false,
      pointerId: event.pointerId,
      latest: origin,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture may be unavailable in some browsers.
    }
  }

  function handlePinPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const map = mapRef.current;
    if (!drag || !map || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    const rect = map.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (!drag.moved) {
      drag.moved = true;
      suppressClickRef.current = true;
      setDraggingId(drag.id);
    }
    const x = clamp(drag.originX + (dx / rect.width) * 100, 4, 96);
    const y = clamp(drag.originY + (dy / rect.height) * 100, 6, 94);
    const next = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
    drag.latest = next;
    setPositions((previous) => ({ ...previous, [drag.id]: next }));
  }

  function finishPinDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingId(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore capture release errors.
    }
    if (!drag.moved) return;
    const finalPosition = drag.latest;
    const now = Date.now();
    updateProject((project) => ({
      ...project,
      maps: project.maps.map((map) =>
        map.id === drag.mapId
          ? {
              ...map,
              pins: map.pins.map((pin) =>
                pin.placeId === drag.id ? { ...pin, x: finalPosition.x, y: finalPosition.y } : pin,
              ),
              updatedAt: now,
            }
          : map,
      ),
    }));
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
  }

  return (
    <div className="places-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Lieux</span>
          <h1>Les lieux de votre histoire</h1>
          <p>
            Rassemblez les décors de votre roman sur une ou plusieurs cartes, reliez les lieux entre eux, puis rattachez
            chaque lieu aux scènes, aux événements et aux personnages qui l’habitent.
          </p>
        </div>
        <div className="page-actions">
          {places.length > 0 && (
            <ViewToggle
              ariaLabel="Mode d’affichage des lieux"
              value={view}
              onChange={setView}
              options={[
                { value: 'map', label: 'Cartes', icon: MapIcon },
                { value: 'gallery', label: 'Galerie', icon: LayoutGrid },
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
          <button type="button" className="btn btn-primary" onClick={() => setPlaceModal({ place: null })}>
            <Plus size={17} /> Nouveau lieu
          </button>
        </div>
      </header>

      {places.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={MapPin}
            title="Vos décors prennent vie ici"
            text="Créez votre premier lieu : un nom, une ambiance, une image. Placez-le sur la carte et rattachez-y les scènes, les événements et les personnages qui y vivent."
            action={
              <>
                <button type="button" className="btn btn-primary" onClick={() => setPlaceModal({ place: null })}>
                  <Plus size={16} /> Créer mon premier lieu
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setCardImportOpen(true)}>
                  <Upload size={16} /> Importer
                </button>
              </>
            }
          />
        </div>
      ) : view === 'map' ? (
        <div className="places-layout">
          <section className="place-map-panel" aria-label="Cartes des lieux">
            <div className="map-tabs" role="tablist" aria-label="Cartes du projet">
              {maps.map((map) => {
                const active = map.id === activeMap.id;
                const count = map.pins.filter((pin) => places.some((place) => place.id === pin.placeId)).length;
                return (
                  <button
                    key={map.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={cx('map-tab', active && 'active')}
                    onClick={() => setActiveMapId(map.id)}
                  >
                    <MapIcon size={13} />
                    <span className="map-tab-name">{map.name}</span>
                    <span className="map-tab-count">{count}</span>
                  </button>
                );
              })}
              <button type="button" className="map-tab map-tab-add" onClick={() => setMapModal({ map: null })}>
                <Plus size={14} /> Nouvelle carte
              </button>
            </div>

            <div className="place-map-bar">
              <div className="place-map-bar-info">
                <span className="section-kicker">
                  Carte {activeMapIndex + 1} sur {maps.length} · {MAP_THEMES[activeMap.theme].label}
                </span>
                <h2>{activeMap.name}</h2>
                <p>
                  {activeMap.description ||
                    `${plural(pinnedPlaces.length, 'lieu', 'lieux')}${
                      visibleLinks.length > 0 ? ` · ${plural(visibleLinks.length, 'lien', 'liens')}` : ''
                    }`}
                </p>
              </div>
              <div className="place-map-actions">
                <button
                  type="button"
                  className={cx('btn btn-ghost btn-sm map-link-btn', linkMode && 'active')}
                  onClick={toggleLinkMode}
                  aria-pressed={linkMode}
                  disabled={pinnedPlaces.length < 2}
                  title={
                    pinnedPlaces.length < 2
                      ? 'Placez au moins deux lieux sur cette carte pour les relier'
                      : 'Relier deux lieux : cliquez sur un premier lieu puis sur un second'
                  }
                >
                  <Link2 size={14} /> {linkMode ? 'Annuler le lien' : 'Relier deux lieux'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAddPlacesOpen(true)}
                  title="Ajouter un lieu existant sur cette carte"
                >
                  <Plus size={14} /> Ajouter un lieu
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setMapModal({ map: activeMap })}
                  aria-label={`Modifier la carte ${activeMap.name}`}
                  title="Modifier la carte"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    if (maps.length <= 1) {
                      notify('Gardez au moins une carte dans votre projet.', 'info');
                      return;
                    }
                    setDeleteMapTarget(activeMap);
                  }}
                  aria-label={`Supprimer la carte ${activeMap.name}`}
                  title={maps.length <= 1 ? 'Une carte au minimum' : 'Supprimer cette carte'}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div
              className={cx(
                'place-map',
                `theme-${activeMap.theme}`,
                linkMode && 'is-linking',
                draggingId && 'is-dragging',
              )}
              ref={mapRef}
              role="group"
              aria-label={`Carte ${activeMap.name}`}
              data-theme={activeMap.theme}
            >
              <MapBackdrop theme={activeMap.theme} />
              <MapCompass />
              <span className="place-map-count">
                <MapPin size={12} /> {plural(pinnedPlaces.length, 'lieu', 'lieux')}
                {visibleLinks.length > 0 ? ` · ${plural(visibleLinks.length, 'lien', 'liens')}` : ''}
              </span>
              <span className="place-map-caption">
                {linkMode ? <Link2 size={12} /> : <MapPin size={12} />} {mapCaption}
              </span>

              {linkPreviews.length > 0 && (
                <svg className="place-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {linkPreviews.map(({ link, curve, meta }) => (
                    <g key={link.id}>
                      <path
                        className="place-link-line"
                        d={curve.path}
                        fill="none"
                        stroke={meta.color}
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeDasharray={LINK_DASH[link.type]}
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        className="place-link-hit"
                        d={curve.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                        vectorEffect="non-scaling-stroke"
                        onClick={() => openLinkEditor(link)}
                      />
                    </g>
                  ))}
                </svg>
              )}

              {linkPreviews.map(({ link, from, to, curve, meta }) => (
                <button
                  key={link.id}
                  type="button"
                  className="place-link-label"
                  style={
                    {
                      left: `${curve.labelX}%`,
                      top: `${curve.labelY}%`,
                      '--link-color': meta.color,
                    } as CSSProperties
                  }
                  onClick={() => openLinkEditor(link)}
                  title={`${from.name} — ${to.name} · ${meta.label}`}
                  aria-label={`Modifier le lien entre ${from.name} et ${to.name}`}
                >
                  <LinkSample type={link.type} />
                  <span>{link.label || meta.label}</span>
                </button>
              ))}

              {pinnedPlaces.map(({ place }) => {
                const position = positions[place.id] ?? { x: 50, y: 50 };
                const active = place.id === selectedPlace?.id;
                const meta = PLACE_TYPES[place.type];
                return (
                  <button
                    key={place.id}
                    type="button"
                    className={cx(
                      'place-pin',
                      active && 'active',
                      draggingId === place.id && 'dragging',
                      linkSourceId === place.id && 'link-source',
                    )}
                    style={
                      {
                        left: `${position.x}%`,
                        top: `${position.y}%`,
                        '--pin-color': place.color,
                      } as CSSProperties
                    }
                    onPointerDown={(event) => handlePinPointerDown(event, place)}
                    onPointerMove={handlePinPointerMove}
                    onPointerUp={finishPinDrag}
                    onPointerCancel={finishPinDrag}
                    onClick={() => handlePinClick(place)}
                    aria-label={`${place.name}, ${meta.label}${
                      linkMode ? (linkSourceId === place.id ? ', lieu de départ du lien' : ', choisir pour un lien') : ''
                    }`}
                    aria-pressed={linkMode ? linkSourceId === place.id : active}
                  >
                    <span className="place-pin-head">
                      <span className="place-pin-medallion">
                        <PlaceArt place={place} />
                      </span>
                      <span className="place-pin-dot" />
                    </span>
                    <span className="place-pin-label">{place.name}</span>
                  </button>
                );
              })}

              {pinnedPlaces.length === 0 && (
                <div className="place-map-empty">
                  <span className="place-map-empty-icon">
                    <MapPin size={20} />
                  </span>
                  <strong>Cette carte est vide</strong>
                  <p>
                    Ajoutez un lieu existant ou créez-en un nouveau pour commencer à composer « {activeMap.name} ».
                  </p>
                  <div className="place-map-empty-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setAddPlacesOpen(true)}
                      disabled={unpinnedPlaces.length === 0}
                    >
                      <Plus size={14} /> Ajouter un lieu
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPlaceModal({ place: null })}
                    >
                      <Plus size={14} /> Nouveau lieu
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {selectedPlace ? (
            <aside
              className="place-inspector panel"
              key={selectedPlace.id}
              aria-label={`Fiche du lieu ${selectedPlace.name}`}
            >
              <div className="place-inspector-media">
                <PlaceArt place={selectedPlace} />
                <span className="place-inspector-type">
                  <PlaceTypeBadge type={selectedPlace.type} />
                </span>
              </div>
              <div className="place-inspector-body">
                <span className="section-kicker">Sur la carte · {activeMap.name}</span>
                <h2>{selectedPlace.name}</h2>
                {selectedPlace.tagline && <p className="place-inspector-tagline">{selectedPlace.tagline}</p>}

                <div className="place-inspector-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setPlaceModal({ place: selectedPlace })}
                  >
                    <Pencil size={14} /> Modifier
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm place-unpin-btn"
                    onClick={() => handleRemoveFromMap(selectedPlace.id)}
                    title="Retirer ce lieu de cette carte uniquement"
                  >
                    <X size={14} /> Retirer
                  </button>
                  <button
                    type="button"
                    className="icon-btn place-delete-btn"
                    onClick={() => setDeleteTarget(selectedPlace)}
                    aria-label={`Supprimer ${selectedPlace.name}`}
                    title="Supprimer ce lieu"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                {selectedPlace.description ? (
                  <p className="place-inspector-desc">{selectedPlace.description}</p>
                ) : (
                  <p className="place-inspector-empty">
                    Aucune description pour l’instant. Modifiez ce lieu pour lui donner de la matière.
                  </p>
                )}

                {selectedPlace.ambiance && (
                  <div className="place-ambiance">
                    <Quote size={14} />
                    <div>
                      <span className="block-label">Ambiance</span>
                      <p>{selectedPlace.ambiance}</p>
                    </div>
                  </div>
                )}

                {linkedCharacters.length > 0 && (
                  <div className="place-info-block">
                    <span className="block-label">
                      <Users size={12} /> Personnages liés
                    </span>
                    <div className="place-people">
                      {linkedCharacters.map((character) => (
                        <span key={character.id} className="place-person">
                          <Avatar character={character} size={26} />
                          <span>{character.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="place-info-block">
                  <div className="place-info-head">
                    <span className="block-label">
                      <Link2 size={12} /> Liens entre lieux
                    </span>
                    {places.length > 1 && (
                      <button
                        type="button"
                        className="text-link place-link-add"
                        onClick={() => openNewLinkFromInspector(selectedPlace.id)}
                      >
                        <Plus size={12} /> Nouveau lien
                      </button>
                    )}
                  </div>
                  {selectedLinks.length > 0 ? (
                    <ul className="place-link-list">
                      {selectedLinks.map((link) => {
                        const meta = PLACE_LINK_TYPES[link.type];
                        const otherId = link.fromId === selectedPlace.id ? link.toId : link.fromId;
                        const other = places.find((place) => place.id === otherId);
                        if (!other) return null;
                        const onThisMap = pinnedIds.has(other.id);
                        return (
                          <li key={link.id} className="place-link-row">
                            <button
                              type="button"
                              className="place-link-main"
                              onClick={() => openLinkEditor(link)}
                              title="Modifier ce lien"
                            >
                              <LinkSample type={link.type} />
                              <span className="place-link-text">
                                <strong>
                                  {other.name}
                                  {!onThisMap && <em className="place-link-offmap"> · autre carte</em>}
                                </strong>
                                <small style={{ color: meta.color }}>{link.label || meta.label}</small>
                              </span>
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn-xs place-link-del"
                              onClick={() => handleDeleteLink(link.id)}
                              aria-label={`Supprimer le lien avec ${other.name}`}
                              title="Supprimer ce lien"
                            >
                              <Trash2 size={13} />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="place-info-empty">
                      {places.length > 1
                        ? 'Reliez ce lieu à un autre : route, passage, proximité…'
                        : 'Créez au moins deux lieux pour les relier.'}
                    </p>
                  )}
                </div>

                <div className="place-info-block">
                  <span className="block-label">
                    <Clapperboard size={12} /> Scènes sur place
                  </span>
                  {linkedChapters.length > 0 ? (
                    <ul className="place-ref-list">
                      {linkedChapters.map((chapter) => {
                        const meta = STATUSES[chapter.status];
                        return (
                          <li key={chapter.id}>
                            <span className="place-ref-num" style={{ background: meta.bg, color: meta.color }}>
                              {String(chapter.order).padStart(2, '0')}
                            </span>
                            <strong title={chapter.title}>{chapter.title}</strong>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="place-info-empty">Aucune scène ne se déroule encore ici.</p>
                  )}
                </div>

                <div className="place-info-block">
                  <span className="block-label">
                    <CalendarDays size={12} /> Événements sur place
                  </span>
                  {linkedEvents.length > 0 ? (
                    <ul className="place-ref-list">
                      {linkedEvents.map((event) => (
                        <li key={event.id}>
                          <span className="place-ref-dot" style={{ background: EVENT_TYPES[event.type].color }} />
                          <span className="place-ref-date">{formatShortEventDate(event)}</span>
                          <strong title={event.title}>{event.title}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="place-info-empty">Aucun événement daté ne se passe ici.</p>
                  )}
                </div>
              </div>
            </aside>
          ) : (
            <aside className="place-inspector panel place-inspector-idle" aria-label="Fiche du lieu">
              <span className="place-inspector-idle-icon">
                <MapPin size={20} />
              </span>
              <strong>{pinnedPlaces.length === 0 ? 'Aucun lieu sur cette carte' : 'Sélectionnez un lieu sur la carte'}</strong>
              <p>
                {pinnedPlaces.length === 0
                  ? 'Ajoutez un lieu à cette carte pour afficher sa fiche et ses liens.'
                  : 'Cliquez sur une épingle pour afficher sa fiche, ses liens et les scènes qui s’y déroulent.'}
              </p>
            </aside>
          )}
        </div>
      ) : (
        <>
          <div className="places-toolbar">
            <div className="places-toolbar-filters">
              <div className="search-box compact">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Rechercher un lieu, une ambiance…"
                  aria-label="Rechercher un lieu"
                />
              </div>
              <div className="filter-chips" role="group" aria-label="Filtrer par type de lieu">
                <button
                  type="button"
                  className={cx('filter-chip', typeFilter === 'all' && 'active')}
                  onClick={() => setTypeFilter('all')}
                  aria-pressed={typeFilter === 'all'}
                >
                  Tous <span>{places.length}</span>
                </button>
                {FILTER_ORDER.map((key) => {
                  const meta = PLACE_TYPES[key];
                  const active = typeFilter === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={cx('filter-chip', active && 'active')}
                      onClick={() => setTypeFilter(key)}
                      aria-pressed={active}
                    >
                      <i style={{ background: meta.color }} />
                      {meta.label}
                      <span>{countType(key)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <span className="gallery-count">
              {filteredPlaces.length === places.length
                ? `${plural(places.length, 'lieu', 'lieux')}`
                : `${filteredPlaces.length} résultat${filteredPlaces.length > 1 ? 's' : ''} sur ${places.length}`}
            </span>
          </div>

          <div className="place-grid">
            {filteredPlaces.map((place) => {
              const linked = place.characterIds
                .map((id) => characters.find((character) => character.id === id))
                .filter((character): character is Character => Boolean(character));
              const sceneCount = chapters.filter((chapter) => chapter.placeId === place.id).length;
              const eventCount = events.filter((event) => event.placeId === place.id).length;
              const mapCount = maps.filter((map) => map.pins.some((pin) => pin.placeId === place.id)).length;
              return (
                <article key={place.id} className="place-card">
                  <div className="place-card-media">
                    <PlaceArt place={place} />
                    <span className="place-card-type">
                      <PlaceTypeBadge type={place.type} />
                    </span>
                    <button
                      type="button"
                      className="icon-btn place-card-edit"
                      onClick={() => setPlaceModal({ place })}
                      aria-label={`Modifier ${place.name}`}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                  <div className="place-card-body">
                    <h3>{place.name}</h3>
                    <p className="place-card-tagline">
                      {place.tagline || PLACE_TYPES[place.type].description}
                    </p>
                    {place.description && <p className="place-card-desc">{place.description}</p>}

                    {linked.length > 0 && (
                      <div className="place-card-people" aria-label="Personnages liés">
                        {linked.slice(0, 4).map((character) => (
                          <Avatar key={character.id} character={character} size={28} />
                        ))}
                        {linked.length > 4 && (
                          <span className="place-card-people-more">+{linked.length - 4}</span>
                        )}
                      </div>
                    )}

                    <footer className="place-card-foot">
                      <span>
                        {plural(sceneCount, 'scène')} · {plural(eventCount, 'événement')}
                        {mapCount > 0 ? ` · ${plural(mapCount, 'carte')}` : ''}
                      </span>
                      <span className="card-foot-tools">
                        <button
                          type="button"
                          className="icon-btn icon-btn-xs card-share-btn"
                          onClick={() => openShare({ type: 'card', kind: 'place', id: place.id })}
                          aria-label={`Partager ${place.name} en image`}
                          title="Partager cette fiche lieu en image"
                        >
                          <Share2 size={14} />
                        </button>
                        <button type="button" className="text-link" onClick={() => setPlaceModal({ place })}>
                          <Pencil size={13} /> Modifier
                        </button>
                      </span>
                    </footer>
                  </div>
                </article>
              );
            })}

            <button type="button" className="place-add-card" onClick={() => setPlaceModal({ place: null })}>
              <span className="place-add-icon">
                <Plus size={22} />
              </span>
              <strong>Ajouter un lieu</strong>
              <small>Un nouveau décor pour votre histoire</small>
            </button>
          </div>

          {filteredPlaces.length === 0 && (
            <div className="panel gallery-empty">
              <EmptyState
                compact
                icon={Search}
                title="Aucun lieu trouvé"
                text="Essayez un autre nom, une autre ambiance ou changez de type de lieu."
                action={
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSearch('');
                      setTypeFilter('all');
                    }}
                  >
                    Effacer les filtres
                  </button>
                }
              />
            </div>
          )}
        </>
      )}

      {placeModal && (
        <PlaceModal
          place={placeModal.place}
          onClose={() => setPlaceModal(null)}
          onSaved={handlePlaceSaved}
        />
      )}

      {cardImportOpen && (
        <SectionImportModal
          initialKind="places"
          mapId={activeMap.id}
          onClose={() => setCardImportOpen(false)}
          onImported={(result) => {
            if (result.firstPlaceId) {
              setView('map');
              setSelectedId(result.firstPlaceId);
            }
          }}
        />
      )}

      {mapModal && (
        <MapModal
          map={mapModal.map}
          canDelete={maps.length > 1}
          onClose={() => setMapModal(null)}
          onSaved={handleMapSaved}
          onDeleted={handleMapDeleted}
        />
      )}

      {addPlacesOpen && (
        <AddPlacesModal
          map={activeMap}
          onClose={() => setAddPlacesOpen(false)}
          onAdd={handleAddPlaces}
          onCreatePlace={() => {
            setAddPlacesOpen(false);
            setPlaceModal({ place: null });
          }}
        />
      )}

      {linkModal && (
        <PlaceLinkModal link={linkModal.link} preset={linkModal.preset} onClose={() => setLinkModal(null)} />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer ce lieu ?"
        message={
          deleteTarget ? (
            <>
              <p>
                <strong>« {deleteTarget.name} »</strong> sera retiré de vos cartes et de vos fiches.
              </p>
              <p className="confirm-hint">
                Les scènes et les événements qui s’y déroulent restent intacts : ils perdent simplement leur lien avec
                ce lieu. Les liens entre lieux qui partent de ce lieu sont aussi retirés.
              </p>
            </>
          ) : null
        }
        confirmLabel="Supprimer le lieu"
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteFromInspector}
      />

      <ConfirmDialog
        open={deleteMapTarget !== null}
        title="Supprimer cette carte ?"
        message={
          deleteMapTarget ? (
            <>
              <p>
                <strong>« {deleteMapTarget.name} »</strong> et ses épingles seront supprimés.
              </p>
              <p className="confirm-hint">
                Vos fiches lieux restent dans la galerie et sur vos autres cartes. Les liens entre lieux sont conservés.
              </p>
            </>
          ) : null
        }
        confirmLabel="Supprimer la carte"
        onClose={() => setDeleteMapTarget(null)}
        onConfirm={handleDeleteMap}
      />
    </div>
  );
}
