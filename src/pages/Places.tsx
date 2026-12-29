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
  Map as MapIcon,
  MapPin,
  Pencil,
  Plus,
  Quote,
  Search,
  Share2,
  Trash2,
  Trees,
  Users,
} from 'lucide-react';
import type { Character, Place, PlaceType, Project } from '../types';
import { EVENT_TYPES, PLACE_COLORS, PLACE_TYPES, PLACE_TYPE_ORDER, STATUSES } from '../lib/constants';
import { useApp } from '../store';
import {
  clamp,
  cx,
  formatShortEventDate,
  normalizePlaceName,
  plural,
  sortedChapters,
  suggestPlacePosition,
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

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

interface PlacePosition {
  x: number;
  y: number;
}

const EMPTY_PLACES: Place[] = [];
const EMPTY_CHARACTERS: Character[] = [];

const PLACE_ICONS: Record<PlaceType, typeof MapPin> = {
  ville: Building2,
  batiment: Landmark,
  nature: Trees,
  interieur: DoorOpen,
  autre: Compass,
};

const FILTER_ORDER: PlaceType[] = PLACE_TYPE_ORDER;

function removePlaceFromProject(project: Project, placeId: string): Project {
  return {
    ...project,
    places: project.places.filter((item) => item.id !== placeId),
    chapters: project.chapters.map((chapter) =>
      chapter.placeId === placeId ? { ...chapter, placeId: '' } : chapter,
    ),
    events: project.events.map((event) => (event.placeId === placeId ? { ...event, placeId: '' } : event)),
  };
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
  onSaved: (id: string) => void;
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
    const position = place ? { x: place.x, y: place.y } : suggestPlacePosition(activeProject.places);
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
      x: position.x,
      y: position.y,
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

    notify(place ? 'Lieu mis à jour.' : 'Lieu ajouté à votre histoire.');
    onSaved(id);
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
                <strong>« {place.name} »</strong> sera retiré de la carte et de vos fiches.
              </p>
              <p className="confirm-hint">
                Les scènes et les événements qui s’y déroulent restent intacts : ils perdent simplement leur lien avec
                ce lieu.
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
/* Fond de carte décoratif                                                     */
/* -------------------------------------------------------------------------- */

function MapBackdrop() {
  return (
    <svg className="place-map-bg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="place-map-sea" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dfeaeb" stopOpacity="0.85" />
          <stop offset="1" stopColor="#c3d6d9" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {/* mer */}
      <path
        d="M500 600 C 548 552 534 512 600 476 C 686 428 744 454 808 400 C 872 346 896 300 1000 268 L1000 600 Z"
        fill="url(#place-map-sea)"
      />
      <path
        d="M500 600 C 548 552 534 512 600 476 C 686 428 744 454 808 400 C 872 346 896 300 1000 268"
        fill="none"
        stroke="#a9c1c3"
        strokeWidth="2.5"
        opacity="0.8"
      />
      <g fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.6">
        <path d="M742 548 C 762 536 782 536 802 548" />
        <path d="M820 512 C 838 501 856 501 874 512" />
        <path d="M878 552 C 894 543 910 543 926 552" />
        <path d="M904 356 C 920 348 936 348 952 356" />
        <path d="M646 452 C 662 444 678 444 694 452" />
      </g>

      {/* courbes de niveau */}
      <g fill="none" stroke="#d6c6a9" strokeWidth="2" opacity="0.8">
        <path d="M80 150 C 140 68 296 58 376 118 C 448 172 418 262 318 282 C 218 302 70 250 80 150 Z" />
        <path d="M124 154 C 172 98 286 94 342 138 C 394 178 366 234 298 248 C 218 264 116 226 124 154 Z" />
        <path d="M486 112 C 548 60 672 66 724 120 C 768 166 738 230 648 242 C 556 254 444 190 486 112 Z" />
        <path d="M530 118 C 580 82 654 88 686 126 C 716 160 692 204 626 212 C 558 220 498 168 530 118 Z" />
        <path d="M40 452 C 90 396 190 400 236 446 C 276 486 252 542 178 554 C 102 566 0 522 40 452 Z" />
        <path d="M392 348 C 440 300 536 302 576 346 C 612 386 588 436 518 446 C 448 456 352 408 392 348 Z" />
        <path d="M424 350 C 462 320 520 322 544 350 C 568 378 550 410 506 416 C 458 422 396 388 424 350 Z" />
      </g>

      {/* chemins pointillés */}
      <g fill="none" stroke="#bcab8e" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 12" opacity="0.9">
        <path d="M52 336 C 190 300 280 356 420 318 C 520 290 560 218 664 190" />
        <path d="M132 520 C 256 468 328 500 448 440 C 540 394 562 342 606 318" />
        <path d="M236 96 C 300 180 260 250 344 320 C 420 384 520 400 640 420" />
      </g>

      {/* petits massifs */}
      <g fill="none" stroke="#c9b795" strokeWidth="2.2" strokeLinecap="round" opacity="0.75">
        <path d="M700 300 L722 276 L742 300" />
        <path d="M722 300 L744 270 L768 300" />
        <path d="M232 150 L252 128 L270 150" />
        <path d="M252 150 L272 124 L294 150" />
      </g>
    </svg>
  );
}

function MapCompass() {
  return (
    <div className="place-map-compass" aria-hidden="true">
      <svg viewBox="0 0 80 80" width="62" height="62" fill="none">
        <circle cx="40" cy="40" r="31" stroke="#b9a888" strokeWidth="1.2" strokeDasharray="2 5" />
        <circle cx="40" cy="40" r="22" stroke="#c9b999" strokeWidth="1" />
        <path
          d="M40 8 L45 35 L72 40 L45 45 L40 72 L35 45 L8 40 L35 35 Z"
          fill="#f7f0e2"
          stroke="#a89370"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M40 8 L45 35 L40 40 Z" fill="#c55532" stroke="#a84325" strokeWidth="0.8" />
        <path d="M40 8 L35 35 L40 40 Z" fill="#e0d2b8" stroke="#a89370" strokeWidth="0.8" />
        <path d="M40 72 L45 45 L40 40 Z" fill="#d8c8ac" stroke="#a89370" strokeWidth="0.8" />
        <path d="M40 72 L35 45 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <path d="M72 40 L45 45 L40 40 Z" fill="#e0d2b8" stroke="#a89370" strokeWidth="0.8" />
        <path d="M8 40 L35 35 L40 40 Z" fill="#d8c8ac" stroke="#a89370" strokeWidth="0.8" />
        <path d="M8 40 L35 45 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <path d="M72 40 L45 35 L40 40 Z" fill="#f7f0e2" stroke="#a89370" strokeWidth="0.8" />
        <circle cx="40" cy="40" r="3.2" fill="#a89370" />
      </svg>
    </div>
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

  const [view, setView] = useState<'map' | 'gallery'>('map');
  const [selectedId, setSelectedId] = useState<string | null>(places[0]?.id ?? null);
  const [placeModal, setPlaceModal] = useState<{ place: Place | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Place | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<PlaceType | 'all'>('all');
  const [positions, setPositions] = useState<Record<string, PlacePosition>>(() => {
    const initial: Record<string, PlacePosition> = {};
    (activeProject?.places ?? []).forEach((item) => {
      initial[item.id] = { x: item.x, y: item.y };
    });
    return initial;
  });
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
    pointerId: number;
    latest: PlacePosition;
  } | null>(null);
  const suppressClickRef = useRef(false);

  // Synchronise les positions locales avec les lieux du projet.
  useEffect(() => {
    setPositions((previous) => {
      const next: Record<string, PlacePosition> = {};
      places.forEach((place) => {
        next[place.id] = previous[place.id] ?? { x: place.x, y: place.y };
      });
      return next;
    });
  }, [places]);

  // Garde une sélection cohérente.
  useEffect(() => {
    if (selectedId && places.some((place) => place.id === selectedId)) return;
    setSelectedId(places[0]?.id ?? null);
  }, [places, selectedId]);

  // Ouvre la modale de création depuis les raccourcis (Vue d'ensemble, etc.).
  useEffect(() => {
    if (pendingCreate === 'place' && activeProject) {
      setPlaceModal({ place: null });
      consumeCreate();
    }
  }, [pendingCreate, consumeCreate, activeProject]);

  if (!activeProject) return null;

  const query = normalizePlaceName(search);
  const filteredPlaces = places.filter((place) => {
    if (typeFilter !== 'all' && place.type !== typeFilter) return false;
    if (!query) return true;
    return normalizePlaceName(
      [place.name, place.tagline, place.description, place.ambiance, PLACE_TYPES[place.type].label].join(' '),
    ).includes(query);
  });

  const selectedPlace = places.find((place) => place.id === selectedId) ?? places[0] ?? null;
  const linkedChapters = selectedPlace
    ? sortedChapters(chapters.filter((chapter) => chapter.placeId === selectedPlace.id))
    : [];
  const linkedEvents = selectedPlace
    ? events
        .filter((event) => event.placeId === selectedPlace.id)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.narrativePosition - b.narrativePosition,
        )
    : [];
  const linkedCharacters = selectedPlace
    ? selectedPlace.characterIds
        .map((id) => characters.find((character) => character.id === id))
        .filter((character): character is Character => Boolean(character))
    : [];

  function countType(type: PlaceType): number {
    return places.filter((place) => place.type === type).length;
  }

  function handlePinPointerDown(event: ReactPointerEvent<HTMLButtonElement>, place: Place) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const origin = positionsRef.current[place.id] ?? { x: place.x, y: place.y };
    suppressClickRef.current = false;
    dragRef.current = {
      id: place.id,
      startX: event.clientX,
      startY: event.clientY,
      originX: origin.x,
      originY: origin.y,
      moved: false,
      pointerId: event.pointerId,
      latest: origin,
    };
    setSelectedId(place.id);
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
    updateProject((project) => ({
      ...project,
      places: project.places.map((item) =>
        item.id === drag.id
          ? { ...item, x: finalPosition.x, y: finalPosition.y, updatedAt: Date.now() }
          : item,
      ),
    }));
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
  }

  function handleDeleteFromInspector() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    updateProject((project) => removePlaceFromProject(project, target.id));
    notify('Lieu supprimé.');
    setDeleteTarget(null);
    if (selectedId === target.id) setSelectedId(null);
  }

  return (
    <div className="places-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Lieux</span>
          <h1>Les lieux de votre histoire</h1>
          <p>
            Rassemblez les décors de votre roman sur une carte vivante, puis reliez chaque lieu aux scènes, aux
            événements et aux personnages qui l’habitent.
          </p>
        </div>
        <div className="page-actions">
          {places.length > 0 && (
            <ViewToggle
              ariaLabel="Mode d’affichage des lieux"
              value={view}
              onChange={setView}
              options={[
                { value: 'map', label: 'Carte', icon: MapIcon },
                { value: 'gallery', label: 'Galerie', icon: LayoutGrid },
              ]}
            />
          )}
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
              <button type="button" className="btn btn-primary" onClick={() => setPlaceModal({ place: null })}>
                <Plus size={16} /> Créer mon premier lieu
              </button>
            }
          />
        </div>
      ) : view === 'map' ? (
        <div className="places-layout">
          <section className="place-map-panel" aria-label="Carte des lieux">
            <div className="place-map" ref={mapRef} role="group" aria-label="Carte des lieux du récit">
              <MapBackdrop />
              <MapCompass />
              <span className="place-map-count">
                <MapPin size={12} /> {plural(places.length, 'lieu')}
              </span>
              <span className="place-map-caption">
                <MapPin size={12} /> Faites glisser les lieux pour composer votre carte
              </span>

              {places.map((place) => {
                const position = positions[place.id] ?? { x: place.x, y: place.y };
                const active = place.id === selectedPlace?.id;
                const meta = PLACE_TYPES[place.type];
                return (
                  <button
                    key={place.id}
                    type="button"
                    className={cx('place-pin', active && 'active', draggingId === place.id && 'dragging')}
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
                    onClick={() => {
                      if (!suppressClickRef.current) setSelectedId(place.id);
                    }}
                    aria-label={`${place.name}, ${meta.label}`}
                    aria-pressed={active}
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
            </div>
          </section>

          {selectedPlace && (
            <aside className="place-inspector panel" key={selectedPlace.id} aria-label={`Fiche du lieu ${selectedPlace.name}`}>
              <div className="place-inspector-media">
                <PlaceArt place={selectedPlace} />
                <span className="place-inspector-type">
                  <PlaceTypeBadge type={selectedPlace.type} />
                </span>
              </div>
              <div className="place-inspector-body">
                <span className="section-kicker">Sur la carte</span>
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
                ? `${plural(places.length, 'lieu')}`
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
          onSaved={(id) => setSelectedId(id)}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Supprimer ce lieu ?"
        message={
          deleteTarget ? (
            <>
              <p>
                <strong>« {deleteTarget.name} »</strong> sera retiré de la carte et de vos fiches.
              </p>
              <p className="confirm-hint">
                Les scènes et les événements qui s’y déroulent restent intacts : ils perdent simplement leur lien avec
                ce lieu.
              </p>
            </>
          ) : null
        }
        confirmLabel="Supprimer le lieu"
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteFromInspector}
      />
    </div>
  );
}
