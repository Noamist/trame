import { useEffect, useId, useState, type CSSProperties, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  MapPin,
  Milestone,
  Pencil,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { EventType, StoryEvent } from '../types';
import { EVENT_TYPES } from '../lib/constants';
import { SectionImportModal } from '../components/SectionImportModal';
import { useApp } from '../store';
import {
  clamp,
  cx,
  findPlaceByName,
  formatEventDate,
  formatShortEventDate,
  plural,
  sortedChapters,
  truncate,
  todayIso,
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

const EVENT_TYPE_ORDER: EventType[] = ['intrigue', 'personnage', 'revelation', 'contexte', 'souvenir'];
const ROW_HEIGHT = 64;

/* ------------------------------------------------------------------ */
/* Event modal                                                         */
/* ------------------------------------------------------------------ */

function sortEventsNarrative(events: StoryEvent[]): StoryEvent[] {
  return [...events].sort(
    (a, b) => a.narrativePosition - b.narrativePosition || a.date.localeCompare(b.date),
  );
}

function EventModal({
  event,
  onClose,
}: {
  event: StoryEvent | null;
  onClose: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'event-form';
  const events = activeProject?.events ?? [];
  const characters = activeProject?.characters ?? [];
  const places = activeProject?.places ?? [];
  const chapters = sortedChapters(activeProject?.chapters ?? []);
  const placeListId = useId();
  const [title, setTitle] = useState(event?.title ?? '');
  const [date, setDate] = useState(event?.date ?? todayIso());
  const [dateLabel, setDateLabel] = useState(event?.dateLabel ?? '');
  const [endDate, setEndDate] = useState(event?.endDate ?? '');
  const [type, setType] = useState<EventType>(event?.type ?? 'intrigue');
  const [location, setLocation] = useState(event?.location ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [chapterId, setChapterId] = useState(event?.chapterId ?? '');
  const [characterIds, setCharacterIds] = useState<string[]>(event?.characterIds ?? []);
  const [narrativePosition, setNarrativePosition] = useState(
    event?.narrativePosition ?? events.length + 1,
  );
  const [image, setImage] = useState(event?.image ?? '');
  const [errors, setErrors] = useState<{ title?: string; date?: string; endDate?: string }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  const maxPosition = event ? Math.max(1, events.length) : events.length + 1;

  function toggleCharacter(id: string) {
    setCharacterIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleSubmit(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    const nextErrors: typeof errors = {};
    if (!title.trim()) nextErrors.title = 'Donnez un titre à cet événement.';
    if (!date) nextErrors.date = 'Choisissez une date de repère.';
    if (endDate && date && endDate < date) {
      nextErrors.endDate = 'La date de fin doit être postérieure à la date de début.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const now = Date.now();
    const data = {
      title: title.trim(),
      description: description.trim(),
      date,
      dateLabel: dateLabel.trim(),
      endDate,
      type,
      location: location.trim(),
      placeId: findPlaceByName(places, location)?.id ?? '',
      chapterId: chapters.some((chapter) => chapter.id === chapterId) ? chapterId : '',
      characterIds: characterIds.filter((id) => characters.some((character) => character.id === id)),
      image,
      updatedAt: now,
    };
    const id = event?.id ?? uid('evt');
    updateProject((project) => {
      const others = sortEventsNarrative(project.events.filter((item) => item.id !== id));
      const position = clamp(narrativePosition, 1, others.length + 1);
      const merged: StoryEvent = event
        ? { ...event, ...data, narrativePosition: position }
        : { ...data, id, narrativePosition: position, createdAt: now };
      const next = [...others];
      next.splice(position - 1, 0, merged);
      return {
        ...project,
        events: next.map((item, index) => ({ ...item, narrativePosition: index + 1 })),
      };
    });
    notify(event ? 'Événement mis à jour.' : 'Événement ajouté à la chronologie.');
    onClose();
  }

  function handleDelete() {
    if (!event) return;
    const id = event.id;
    updateProject((project) => {
      const rest = sortEventsNarrative(project.events.filter((item) => item.id !== id));
      return {
        ...project,
        events: rest.map((item, index) => ({ ...item, narrativePosition: index + 1 })),
      };
    });
    notify('Événement supprimé.');
    onClose();
  }

  return (
    <>
      <Modal
        title={event ? 'Modifier l’événement' : 'Nouvel événement'}
        subtitle={
          event
            ? 'Précisez quand il se produit dans l’histoire et quand le lecteur le découvre.'
            : 'Ancrez un moment clé dans le temps de votre histoire.'
        }
        icon={<CalendarDays size={19} />}
        onClose={onClose}
        size="lg"
        footer={
          <>
            {event && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {event ? 'Enregistrer l’événement' : 'Ajouter l’événement'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="Titre de l’événement" required error={errors.title}>
            <input
              className={cx('input input-lg', errors.title && 'has-error')}
              value={title}
              onChange={(changeEvent) => {
                setTitle(changeEvent.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="Ex. La première lanterne"
              maxLength={120}
              data-autofocus
            />
          </Field>

          <div className="form-row">
            <Field
              label="Date dans l’histoire"
              required
              error={errors.date}
              hint="Sert à placer l’événement sur la frise chronologique."
            >
              <input
                type="date"
                className={cx('input', errors.date && 'has-error')}
                value={date}
                onChange={(changeEvent) => {
                  setDate(changeEvent.target.value);
                  if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
                }}
              />
            </Field>
            <Field label="Date de fin" error={errors.endDate} hint="Facultatif, pour un événement qui dure.">
              <input
                type="date"
                className={cx('input', errors.endDate && 'has-error')}
                value={endDate}
                onChange={(changeEvent) => {
                  setEndDate(changeEvent.target.value);
                  if (errors.endDate) setErrors((prev) => ({ ...prev, endDate: undefined }));
                }}
              />
            </Field>
          </div>

          <Field
            label="Libellé personnalisé"
            hint="Facultatif. Remplace la date affichée, par exemple « An 412 » ou « Hiver 1908 ». La date ci-dessus reste utilisée pour le tri."
          >
            <input
              className="input"
              value={dateLabel}
              onChange={(changeEvent) => setDateLabel(changeEvent.target.value)}
              placeholder="Ex. Hiver 1908, An 412, la nuit du solstice…"
              maxLength={60}
            />
          </Field>

          <Field label="Type d’événement">
            <div className="event-type-grid">
              {EVENT_TYPE_ORDER.map((key) => {
                const meta = EVENT_TYPES[key];
                const active = type === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('event-type-option', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setType(key)}
                    aria-pressed={active}
                  >
                    <i style={{ background: meta.color }} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Description">
            <textarea
              className="textarea"
              rows={3}
              value={description}
              onChange={(changeEvent) => setDescription(changeEvent.target.value)}
              placeholder="Que se passe-t-il ? Qui est concerné ? Pourquoi ce moment compte-t-il ?"
              maxLength={700}
            />
          </Field>

          <div className="form-row">
            <Field
              label="Lieu"
              hint={
                places.length > 0
                  ? 'Choisissez un lieu existant pour le relier à sa fiche, ou saisissez un nom libre.'
                  : undefined
              }
            >
              <input
                className="input"
                value={location}
                onChange={(changeEvent) => setLocation(changeEvent.target.value)}
                placeholder="Ex. Jetée du Nord"
                maxLength={80}
                list={placeListId}
              />
              <datalist id={placeListId}>
                {places.map((place) => (
                  <option key={place.id} value={place.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Chapitre associé" hint="Là où le lecteur découvre cet événement.">
              <select
                className="select"
                value={chapterId}
                onChange={(changeEvent) => setChapterId(changeEvent.target.value)}
              >
                <option value="">Hors chapitre</option>
                {chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {String(chapter.order).padStart(2, '0')} · {chapter.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="form-row">
            <Field
              label="Place dans le récit"
              hint={`1 = première découverte du lecteur (max. ${maxPosition}).`}
              className="field-narrow"
            >
              <input
                type="number"
                className="input"
                min={1}
                max={maxPosition}
                value={narrativePosition}
                onChange={(changeEvent) =>
                  setNarrativePosition(clamp(Number(changeEvent.target.value) || 1, 1, maxPosition))
                }
              />
            </Field>
            <Field label="Personnages concernés">
              <CharacterChips
                characters={characters}
                selected={characterIds}
                onToggle={toggleCharacter}
                emptyText="Créez des personnages pour les rattacher à cet événement."
              />
            </Field>
          </div>

          <Field label="Image d’événement" hint="Facultatif. Une image pour illustrer ce moment clé.">
            <ImagePicker value={image} onChange={setImage} compact maxSize={1000} />
          </Field>
        </form>
      </Modal>

      {event && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer cet événement ?"
          message={
            <p>
              <strong>« {event.title} »</strong> sera retiré de la chronologie. Les événements suivants seront
              automatiquement renumérotés dans l’ordre du récit.
            </p>
          }
          confirmLabel="Supprimer l’événement"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline page                                                       */
/* ------------------------------------------------------------------ */

export function TimelinePage() {
  const { activeProject, updateProject, pendingCreate, consumeCreate, openShare } = useApp();
  const [view, setView] = useState<'chrono' | 'narrative'>('chrono');
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [eventModal, setEventModal] = useState<{ event: StoryEvent | null } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (pendingCreate === 'event' && activeProject) {
      setEventModal({ event: null });
      consumeCreate();
    }
  }, [pendingCreate, consumeCreate, activeProject]);

  if (!activeProject) return null;

  const { events, characters } = activeProject;
  const chapters = sortedChapters(activeProject.chapters);

  const chronological = [...events].sort(
    (a, b) => a.date.localeCompare(b.date) || a.narrativePosition - b.narrativePosition,
  );
  const narrative = sortEventsNarrative(events);
  const chronoIndex = new Map(chronological.map((event, index) => [event.id, index]));
  const narrativeIndex = new Map(narrative.map((event, index) => [event.id, index]));

  let backwardJumps = 0;
  let previousChronoIndex = -1;
  narrative.forEach((event) => {
    const index = chronoIndex.get(event.id) ?? 0;
    if (index < previousChronoIndex) backwardJumps += 1;
    previousChronoIndex = index;
  });

  const query = search.trim().toLowerCase();
  const filteredChronological = chronological.filter((event) => {
    if (typeFilter !== 'all' && event.type !== typeFilter) return false;
    if (!query) return true;
    const people = event.characterIds
      .map((id) => characters.find((character) => character.id === id)?.name ?? '')
      .join(' ');
    return [event.title, event.description, event.location, event.dateLabel, formatEventDate(event), people]
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  function resetFilters() {
    setTypeFilter('all');
    setSearch('');
  }

  function moveNarrative(eventId: string, direction: -1 | 1) {
    updateProject((project) => {
      const ordered = sortEventsNarrative(project.events);
      const index = ordered.findIndex((item) => item.id === eventId);
      const swapWith = index + direction;
      if (index < 0 || swapWith < 0 || swapWith >= ordered.length) return project;
      const next = [...ordered];
      [next[index], next[swapWith]] = [next[swapWith], next[index]];
      return {
        ...project,
        events: next.map((item, position) => ({ ...item, narrativePosition: position + 1 })),
      };
    });
  }

  return (
    <div className="timeline-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Chronologie & temporalité</span>
          <h1>Le temps de votre histoire</h1>
          <p>Datez les moments clés, puis comparez l’ordre des faits avec l’ordre de lecture.</p>
        </div>
        <div className="page-actions">
          {events.length > 0 && (
            <ViewToggle
              ariaLabel="Mode d’affichage de la chronologie"
              value={view}
              onChange={setView}
              options={[
                { value: 'chrono', label: 'Temps de l’histoire', icon: CalendarDays },
                { value: 'narrative', label: 'Ordre du récit', icon: Milestone },
              ]}
            />
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setImportOpen(true)}
            title="Importer des éléments depuis un export Trame"
          >
            <Upload size={16} /> Importer
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setEventModal({ event: null })}>
            <Plus size={17} /> Nouvel événement
          </button>
        </div>
      </header>

      {events.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={CalendarDays}
            title="Le temps de votre histoire commence ici"
            text="Ajoutez un premier événement daté : une rencontre, une disparition, un départ. Vous pourrez ensuite comparer la chronologie des faits avec l’ordre dans lequel le lecteur les découvre."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setEventModal({ event: null })}>
                <Plus size={16} /> Ajouter un premier événement
              </button>
            }
          />
        </div>
      ) : view === 'chrono' ? (
        <>
          <div className="timeline-toolbar">
            <div className="filter-chips" role="group" aria-label="Filtrer les événements par type">
              <button
                type="button"
                className={cx('filter-chip', typeFilter === 'all' && 'active')}
                onClick={() => setTypeFilter('all')}
              >
                Tous <span>{events.length}</span>
              </button>
              {EVENT_TYPE_ORDER.filter((key) => events.some((event) => event.type === key)).map((key) => {
                const meta = EVENT_TYPES[key];
                const count = events.filter((event) => event.type === key).length;
                const active = typeFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('filter-chip', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setTypeFilter(key)}
                  >
                    <i style={{ background: meta.color }} /> {meta.label} <span>{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="search-box compact">
              <Search size={15} />
              <input
                value={search}
                onChange={(changeEvent) => setSearch(changeEvent.target.value)}
                placeholder="Rechercher un événement, un lieu…"
                aria-label="Rechercher un événement"
              />
            </div>
          </div>

          <div className="timeline-summary">
            <span>
              {filteredChronological.length === events.length
                ? `${plural(events.length, 'événement')} dans l’histoire`
                : `${filteredChronological.length} résultat${filteredChronological.length > 1 ? 's' : ''} sur ${events.length}`}
            </span>
            {(typeFilter !== 'all' || search) && (
              <button type="button" className="text-link" onClick={resetFilters}>
                Réinitialiser les filtres
              </button>
            )}
          </div>

          {filteredChronological.length === 0 ? (
            <div className="panel">
              <EmptyState
                compact
                icon={Search}
                title="Aucun événement ne correspond"
                text="Essayez un autre mot-clé ou affichez tous les types d’événements."
                action={
                  <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </button>
                }
              />
            </div>
          ) : (
            <div className="timeline-wrap">
              <span className="timeline-spine" aria-hidden="true" />
              <div className="timeline-list">
                {filteredChronological.map((event, index) => {
                  const meta = EVENT_TYPES[event.type];
                  const chapter = chapters.find((item) => item.id === event.chapterId);
                  const people = event.characterIds
                    .map((id) => characters.find((character) => character.id === id))
                    .filter(Boolean)
                    .slice(0, 4) as typeof characters;
                  const extra = Math.max(0, event.characterIds.length - people.length);
                  const side = index % 2 === 0 ? 'left' : 'right';
                  return (
                    <article
                      key={event.id}
                      className={cx('timeline-item', side)}
                      style={{ '--ev-color': meta.color, '--ev-bg': meta.bg } as CSSProperties}
                    >
                      <span className="timeline-marker" aria-hidden="true">
                        <i style={{ background: meta.color }} />
                      </span>
                      <div
                        className="timeline-card"
                        role="button"
                        tabIndex={0}
                        onClick={() => setEventModal({ event })}
                        onKeyDown={(keyEvent) => {
                          if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
                            keyEvent.preventDefault();
                            setEventModal({ event });
                          }
                        }}
                        aria-label={`Ouvrir l’événement ${event.title}`}
                      >
                        {event.image && (
                          <div className="event-image">
                            <img src={event.image} alt="" loading="lazy" />
                          </div>
                        )}
                        <div className="event-card-body">
                          <div className="event-top">
                            <span className="event-date">
                              <CalendarDays size={14} /> {formatEventDate(event)}
                            </span>
                            <span className="event-type-tag" style={{ color: meta.color, background: meta.bg }}>
                              <i style={{ background: meta.color }} /> {meta.label}
                            </span>
                            <span className="event-edit-cue" aria-hidden="true">
                              <Pencil size={14} />
                            </span>
                            <button
                              type="button"
                              className="icon-btn icon-btn-xs event-share"
                              onClick={(clickEvent) => {
                                clickEvent.stopPropagation();
                                openShare({ type: 'card', kind: 'event', id: event.id });
                              }}
                              onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
                              aria-label={`Partager l’événement ${event.title} en image`}
                              title="Partager cet événement en image"
                            >
                              <Share2 size={14} />
                            </button>
                          </div>
                          <h3>{event.title}</h3>
                          {event.description && <p className="event-desc">{event.description}</p>}
                          {(event.location || chapter || people.length > 0) && (
                            <div className="event-meta">
                              {event.location && (
                                <span className="event-location">
                                  <MapPin size={13} /> {event.location}
                                </span>
                              )}
                              {chapter && (
                                <span className="event-chapter">
                                  <BookOpen size={13} /> {String(chapter.order).padStart(2, '0')} ·{' '}
                                  {truncate(chapter.title, 26)}
                                </span>
                              )}
                              {people.length > 0 && (
                                <span className="event-people">
                                  <span className="event-avatars">
                                    {people.map((character) => (
                                      <Avatar key={character.id} character={character} size={24} />
                                    ))}
                                    {extra > 0 && <span className="avatar-more">+{extra}</span>}
                                  </span>
                                </span>
                              )}
                            </div>
                          )}
                          <div className="event-foot">
                            <span style={{ color: meta.color }}>
                              <CornerDownRight size={13} /> Découvert en position {event.narrativePosition} dans le récit
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        <section className="panel slope-panel">
          <div className="card-head">
            <div>
              <span className="section-kicker">Deux temps superposés</span>
              <h2 className="section-title">Le temps de l’histoire face au récit</h2>
              <p className="panel-sub">
                À gauche, les faits dans l’ordre où ils ont eu lieu. À droite, dans l’ordre où le lecteur les découvre.
                Une ligne qui remonte signale un retour en arrière.
              </p>
            </div>
          </div>

          <div className="slope-stats">
            <div className="slope-stat">
              <span>Forme du récit</span>
              <strong>{backwardJumps > 0 ? 'Non linéaire' : 'Linéaire'}</strong>
              <small>
                {backwardJumps > 0
                  ? `${plural(backwardJumps, 'retour')} en arrière`
                  : 'Le récit suit la chronologie'}
              </small>
            </div>
            <div className="slope-stat">
              <span>Événements</span>
              <strong>{events.length}</strong>
              <small>sur {plural(narrative.length, 'position')} de lecture</small>
            </div>
            <div className="slope-stat">
              <span>Lecture</span>
              <strong>{chronological[0] ? formatShortEventDate(chronological[0]) : '—'}</strong>
              <small>Premier événement dans le temps</small>
            </div>
          </div>

          <div className="slope-scroll">
            <div className="slope-axis">
              <span>
                <CalendarDays size={14} /> Temps de l’histoire
              </span>
              <span className="axis-mid">Chronologie → Récit</span>
              <span className="axis-right">
                <Milestone size={14} /> Ordre du récit
              </span>
            </div>
            <div className="slope-chart" style={{ height: narrative.length * ROW_HEIGHT }}>
              <div className="slope-col slope-left">
                {chronological.map((event) => {
                  const meta = EVENT_TYPES[event.type];
                  const active = highlightId === event.id;
                  return (
                    <div
                      key={event.id}
                      className={cx('slope-row', active && 'active')}
                      style={{ height: ROW_HEIGHT }}
                      onMouseEnter={() => setHighlightId(event.id)}
                      onMouseLeave={() => setHighlightId(null)}
                    >
                      <div className="slope-row-text">
                        <strong>{truncate(event.title, 32)}</strong>
                        <small>{truncate(formatShortEventDate(event), 26)}</small>
                      </div>
                      <span className="slope-anchor" style={{ background: meta.color }} />
                    </div>
                  );
                })}
              </div>

              <svg
                className="slope-svg"
                viewBox={`0 0 140 ${narrative.length * ROW_HEIGHT}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {narrative.map((event) => {
                  const meta = EVENT_TYPES[event.type];
                  const y1 = ((chronoIndex.get(event.id) ?? 0) + 0.5) * ROW_HEIGHT;
                  const y2 = ((narrativeIndex.get(event.id) ?? 0) + 0.5) * ROW_HEIGHT;
                  const active = highlightId === event.id;
                  const dim = highlightId !== null && !active;
                  return (
                    <path
                      key={event.id}
                      d={`M 0 ${y1} C 50 ${y1}, 90 ${y2}, 140 ${y2}`}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={active ? 3.2 : 2}
                      strokeLinecap="round"
                      opacity={dim ? 0.12 : active ? 1 : 0.55}
                      style={{ transition: 'opacity 0.15s ease, stroke-width 0.15s ease' }}
                    />
                  );
                })}
              </svg>

              <div className="slope-col slope-right">
                {narrative.map((event, index) => {
                  const meta = EVENT_TYPES[event.type];
                  const chapter = chapters.find((item) => item.id === event.chapterId);
                  const active = highlightId === event.id;
                  return (
                    <div
                      key={event.id}
                      className={cx('slope-row', 'slope-row-right', active && 'active')}
                      style={{ height: ROW_HEIGHT }}
                      onMouseEnter={() => setHighlightId(event.id)}
                      onMouseLeave={() => setHighlightId(null)}
                    >
                      <span
                        className="slope-index"
                        style={{ color: meta.color, background: meta.bg }}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="slope-row-text">
                        <strong>{truncate(event.title, 28)}</strong>
                        <small>{chapter ? truncate(chapter.title, 28) : 'Hors chapitre'}</small>
                      </div>
                      <div className="slope-move">
                        <button
                          type="button"
                          className="icon-btn icon-btn-xs"
                          disabled={index === 0}
                          onClick={() => moveNarrative(event.id, -1)}
                          aria-label={`Avancer « ${event.title} » dans le récit`}
                          title="Monter dans l’ordre du récit"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-xs"
                          disabled={index === narrative.length - 1}
                          onClick={() => moveNarrative(event.id, 1)}
                          aria-label={`Reculer « ${event.title} » dans le récit`}
                          title="Descendre dans l’ordre du récit"
                        >
                          <ChevronDown size={14} />
                        </button>
                      </div>
                      <button
                        type="button"
                        className="icon-btn icon-btn-xs slope-open"
                        onClick={() => setEventModal({ event })}
                        aria-label={`Modifier ${event.title}`}
                        title="Modifier l’événement"
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="slope-foot">
            <strong>Comment lire ce schéma ?</strong> Chaque ligne relie un événement de sa date réelle (à gauche) à sa
            place dans le récit (à droite). Utilisez les flèches pour déplacer un événement dans l’ordre de lecture.
          </div>
        </section>
      )}

      {eventModal && <EventModal event={eventModal.event} onClose={() => setEventModal(null)} />}

      {importOpen && <SectionImportModal initialKind="timeline" onClose={() => setImportOpen(false)} />}
    </div>
  );
}
