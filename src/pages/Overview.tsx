import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  GitBranch,
  MapPin,
  NotebookPen,
  Plus,
  Share2,
  Sparkles,
  StickyNote,
  Users,
} from 'lucide-react';
import type { ChapterStatus, StoryEvent } from '../types';
import { useApp } from '../store';
import {
  EVENT_TYPES,
  NOTE_CATEGORIES,
  NOTE_COLORS,
  ROLES,
  STATUSES,
  STATUS_ORDER,
} from '../lib/constants';
import {
  formatShortEventDate,
  getProgress,
  plural,
  relativeTime,
  sortedChapters,
  truncate,
} from '../lib/utils';
import { BookCover } from '../components/BookCover';
import { TensionChart } from '../components/TensionChart';
import { Avatar, EmptyState, RoleBadge } from '../components/ui';

function pickEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  const result: T[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(items[Math.round((i * (items.length - 1)) / (count - 1))]);
  }
  return Array.from(new Set(result));
}

function donutSegments(counts: Record<ChapterStatus, number>, total: number) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return STATUS_ORDER.slice()
    .reverse()
    .map((status) => {
      const value = counts[status];
      const length = total ? (value / total) * circumference : 0;
      const segment = { status, length, offset, color: STATUSES[status].color };
      offset += length;
      return segment;
    })
    .filter((segment) => segment.length > 0);
}

export function OverviewPage() {
  const { activeProject, setPage, requestCreate, openShare } = useApp();
  if (!activeProject) return null;

  const { acts, chapters, characters, places, relations, events, notes, title, genre, synopsis, coverTheme, coverImage } =
    activeProject;
  const sorted = sortedChapters(chapters);
  const progress = getProgress(chapters);
  const pinnedNotes = notes.filter((note) => note.pinned).length;
  const locatedChapters = chapters.filter((chapter) => chapter.placeId).length;
  const chronological = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const isBlank =
    chapters.length === 0 && characters.length === 0 && places.length === 0 && events.length === 0 && notes.length === 0;

  const years = chronological
    .map((event) => event.date.slice(0, 4))
    .filter((year) => /^\d{4}$/.test(year));
  const minYear = years[0];
  const maxYear = years[years.length - 1];
  const eventSub =
    events.length === 0
      ? 'Aucun repère daté'
      : minYear === maxYear
        ? `Tout se passe en ${minYear}`
        : `De ${minYear} à ${maxYear}`;

  const peak = sorted.reduce<(typeof sorted)[number] | null>(
    (best, chapter) => (!best || chapter.tension > best.tension ? chapter : best),
    null,
  );
  const segments = donutSegments(progress.counts, progress.total);
  const radius = 46;
  const circumference = 2 * Math.PI * radius;

  const recentNotes = [...notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt)
    .slice(0, 3);
  const milestones = pickEvenly<StoryEvent>(chronological, 4);

  const setupSteps: Array<{
    key: 'chapter' | 'character' | 'place' | 'event' | 'note';
    label: string;
    text: string;
    done: boolean;
    onClick: () => void;
  }> = [
    {
      key: 'chapter',
      label: 'Poser une scène',
      text: chapters.length ? plural(chapters.length, 'scène') : 'À faire',
      done: chapters.length > 0,
      onClick: () => requestCreate('chapter'),
    },
    {
      key: 'character',
      label: 'Créer un personnage',
      text: characters.length ? plural(characters.length, 'personnage') : 'À faire',
      done: characters.length > 0,
      onClick: () => requestCreate('character'),
    },
    {
      key: 'place',
      label: 'Situer un lieu',
      text: places.length ? plural(places.length, 'lieu') : 'À faire',
      done: places.length > 0,
      onClick: () => requestCreate('place'),
    },
    {
      key: 'event',
      label: 'Dater un événement',
      text: events.length ? plural(events.length, 'repère') : 'À faire',
      done: events.length > 0,
      onClick: () => requestCreate('event'),
    },
    {
      key: 'note',
      label: 'Prendre une note',
      text: notes.length ? plural(notes.length, 'note') : 'À faire',
      done: notes.length > 0,
      onClick: () => requestCreate('note'),
    },
  ];

  return (
    <div className="overview-page">
      <section className="overview-hero">
        <div className="hero-copy">
          <span className="hero-eyebrow">
            <Sparkles size={13} /> {genre}
          </span>
          <h1>{title}</h1>
          <p className="hero-synopsis">
            {synopsis || 'Votre synopsis apparaîtra ici. Modifiez le projet pour ajouter quelques phrases sur votre histoire.'}
          </p>
          <div className="hero-meta">
            <span>
              <BookOpen size={15} /> {plural(acts.length, 'acte')} · {plural(sorted.length, 'scène')}
            </span>
            <span>
              <Users size={15} /> {plural(characters.length, 'personnage')}
            </span>
            <span>
              <MapPin size={15} /> {plural(places.length, 'lieu')}
            </span>
            <span>
              <CalendarDays size={15} /> {plural(events.length, 'événement')}
            </span>
          </div>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => setPage('story')}>
              Ouvrir la trame <ArrowRight size={16} />
            </button>
            <button type="button" className="btn btn-hero-ghost" onClick={() => setPage('timeline')}>
              Voir la chronologie
            </button>
            <button type="button" className="btn btn-hero-ghost" onClick={() => openShare()}>
              <Share2 size={15} /> Partager le projet
            </button>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-book-wrap">
            <BookCover title={title} genre={genre} coverTheme={coverTheme} coverImage={coverImage} size="lg" />
          </div>
          <div className="hero-float-card">
            <span className="hero-float-dot" />
            <div>
              <small>Dernière modification</small>
              <strong>{relativeTime(activeProject.updatedAt)}</strong>
            </div>
          </div>
        </div>
      </section>

      {isBlank && (
        <section className="start-guide">
          <div className="start-head">
            <span className="section-kicker">Premiers pas</span>
            <h2>Cinq gestes pour lancer votre histoire</h2>
            <p>Commencez par ce qui vous inspire. Chaque élément trouvera sa place dans votre atelier.</p>
          </div>
          <div className="start-grid">
            {setupSteps.map((step, index) => (
              <button key={step.key} type="button" className="start-card" onClick={step.onClick}>
                <span className={`start-number n${index + 1}`}>0{index + 1}</span>
                <strong>{step.label}</strong>
                <span className="start-text">
                  {step.key === 'chapter' && 'Posez une première scène, son résumé et son niveau de tension.'}
                  {step.key === 'character' && 'Donnez un visage, un désir et un secret à votre distribution.'}
                  {step.key === 'place' && 'Posez un lieu sur la carte, avec son ambiance, ses images et ses personnages.'}
                  {step.key === 'event' && 'Fixez une date clé pour ancrer votre récit dans le temps.'}
                  {step.key === 'note' && 'Capturez une idée, une recherche ou une phrase avant qu’elle ne s’envole.'}
                </span>
                <span className="start-cta">
                  Ajouter <Plus size={14} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!isBlank && setupSteps.some((step) => !step.done) && (
        <section className="setup-strip" aria-label="Étapes de mise en place">
          <div className="setup-intro">
            <strong>Complétez votre atelier</strong>
            <span>Quelques éléments à ajouter pour avoir une vue complète.</span>
          </div>
          <div className="setup-steps">
            {setupSteps.map((step) =>
              step.done ? (
                <span key={step.key} className="setup-step done">
                  <Check size={14} /> {step.label}
                </span>
              ) : (
                <button key={step.key} type="button" className="setup-step" onClick={step.onClick}>
                  <Plus size={14} /> {step.label}
                </button>
              ),
            )}
          </div>
        </section>
      )}

      {!isBlank && (
        <>
          <div className="stats-grid">
            <button type="button" className="stat-card" onClick={() => setPage('story')}>
              <span className="stat-icon tone-terracotta">
                <GitBranch size={19} />
              </span>
              <span className="stat-copy">
                <strong>{chapters.length}</strong>
                <span className="stat-label">Scènes</span>
                <small>{progress.total ? `${progress.done} terminée${progress.done > 1 ? 's' : ''}` : 'À construire'}</small>
              </span>
              <ArrowRight size={15} className="stat-arrow" />
            </button>
            <button type="button" className="stat-card" onClick={() => setPage('characters')}>
              <span className="stat-icon tone-forest">
                <Users size={19} />
              </span>
              <span className="stat-copy">
                <strong>{characters.length}</strong>
                <span className="stat-label">Personnages</span>
                <small>{plural(relations.length, 'lien')} tissé{relations.length > 1 ? 's' : ''}</small>
              </span>
              <ArrowRight size={15} className="stat-arrow" />
            </button>
            <button type="button" className="stat-card" onClick={() => setPage('places')}>
              <span className="stat-icon tone-sky">
                <MapPin size={19} />
              </span>
              <span className="stat-copy">
                <strong>{places.length}</strong>
                <span className="stat-label">Lieux</span>
                <small>
                  {locatedChapters > 0
                    ? `${locatedChapters} scène${locatedChapters > 1 ? 's' : ''} située${locatedChapters > 1 ? 's' : ''}`
                    : 'Carte à composer'}
                </small>
              </span>
              <ArrowRight size={15} className="stat-arrow" />
            </button>
            <button type="button" className="stat-card" onClick={() => setPage('timeline')}>
              <span className="stat-icon tone-gold">
                <CalendarDays size={19} />
              </span>
              <span className="stat-copy">
                <strong>{events.length}</strong>
                <span className="stat-label">Événements</span>
                <small>{eventSub}</small>
              </span>
              <ArrowRight size={15} className="stat-arrow" />
            </button>
            <button type="button" className="stat-card" onClick={() => setPage('notes')}>
              <span className="stat-icon tone-plum">
                <NotebookPen size={19} />
              </span>
              <span className="stat-copy">
                <strong>{notes.length}</strong>
                <span className="stat-label">Notes</span>
                <small>{pinnedNotes ? `${pinnedNotes} épinglée${pinnedNotes > 1 ? 's' : ''}` : 'Carnet libre'}</small>
              </span>
              <ArrowRight size={15} className="stat-arrow" />
            </button>
          </div>

          <div className="overview-grid">
            <section className="panel arc-panel">
              <div className="card-head">
                <div>
                  <span className="section-kicker">Tension dramatique</span>
                  <h2 className="section-title">La courbe de votre récit</h2>
                </div>
                <button type="button" className="text-link" onClick={() => setPage('story')}>
                  Voir la trame <ArrowRight size={14} />
                </button>
              </div>
              {sorted.length > 0 ? (
                <>
                  <TensionChart chapters={sorted} acts={acts} compact />
                  <div className="arc-foot">
                    {peak && (
                      <div className="arc-peak">
                        <span className="peak-dot" />
                        <p>
                          <strong>Pic de tension :</strong> {truncate(peak.title, 34)}{' '}
                          <span>({peak.tension}/5)</span>
                        </p>
                      </div>
                    )}
                    <div className="act-legend">
                      {acts.map((act) => (
                        <span key={act.id}>
                          <i style={{ background: act.color }} />
                          {act.title.split('—')[0].trim()}
                        </span>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <EmptyState
                  compact
                  icon={Activity}
                  title="Pas encore de courbe"
                  text="Ajoutez des scènes et leur niveau de tension pour dessiner le rythme de votre roman."
                  action={
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => requestCreate('chapter')}>
                      <Plus size={14} /> Ajouter une scène
                    </button>
                  }
                />
              )}
            </section>

            <section className="panel progress-panel">
              <div className="card-head">
                <div>
                  <span className="section-kicker">Avancement</span>
                  <h2 className="section-title">Feuille de route</h2>
                </div>
              </div>
              {progress.total > 0 ? (
                <div className="progress-overview">
                  <div className="donut-wrap">
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                      <circle cx="60" cy="60" r={radius} fill="none" stroke="#EDE6D9" strokeWidth="11" />
                      {segments.map((segment) => (
                        <circle
                          key={segment.status}
                          cx="60"
                          cy="60"
                          r={radius}
                          fill="none"
                          stroke={segment.color}
                          strokeWidth="11"
                          strokeLinecap="round"
                          strokeDasharray={`${Math.max(0, segment.length - 2.4)} ${circumference}`}
                          strokeDashoffset={-segment.offset}
                          transform="rotate(-90 60 60)"
                        />
                      ))}
                    </svg>
                    <div className="donut-center">
                      <strong>{progress.percent}%</strong>
                      <span>avancé</span>
                    </div>
                  </div>
                  <div className="progress-legend">
                    {STATUS_ORDER.slice()
                      .reverse()
                      .map((status) => {
                        const count = progress.counts[status];
                        const ratio = progress.total ? (count / progress.total) * 100 : 0;
                        return (
                          <div className="legend-row" key={status}>
                            <span className="legend-name">
                              <i style={{ background: STATUSES[status].color }} />
                              {STATUSES[status].label}
                            </span>
                            <span className="legend-bar">
                              <span style={{ width: `${ratio}%`, background: STATUSES[status].color }} />
                            </span>
                            <strong>{count}</strong>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={Check}
                  title="Rien à mesurer pour l’instant"
                  text="Votre feuille de route se remplira dès votre première scène."
                  action={
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => requestCreate('chapter')}>
                      <Plus size={14} /> Créer une scène
                    </button>
                  }
                />
              )}
            </section>
          </div>

          <div className="overview-grid even">
            <section className="panel">
              <div className="card-head">
                <div>
                  <span className="section-kicker">Distribution</span>
                  <h2 className="section-title">Personnages clés</h2>
                </div>
                <button type="button" className="text-link" onClick={() => setPage('characters')}>
                  Tous les personnages <ArrowRight size={14} />
                </button>
              </div>
              {characters.length > 0 ? (
                <div className="mini-char-list">
                  {characters.slice(0, 3).map((character) => (
                    <button
                      key={character.id}
                      type="button"
                      className="mini-char"
                      onClick={() => setPage('characters')}
                    >
                      <Avatar character={character} size={46} />
                      <span className="mini-char-text">
                        <strong>{character.name}</strong>
                        <small>{character.tagline || ROLES[character.role].label}</small>
                      </span>
                      <RoleBadge role={character.role} />
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={Users}
                  title="Votre distribution est vide"
                  text="Créez un premier personnage, puis reliez-le aux autres."
                  action={
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => requestCreate('character')}>
                      <Plus size={14} /> Créer un personnage
                    </button>
                  }
                />
              )}
            </section>

            <section className="panel">
              <div className="card-head">
                <div>
                  <span className="section-kicker">Carnet</span>
                  <h2 className="section-title">Notes récentes</h2>
                </div>
                <button type="button" className="text-link" onClick={() => setPage('notes')}>
                  Ouvrir le carnet <ArrowRight size={14} />
                </button>
              </div>
              {recentNotes.length > 0 ? (
                <div className="mini-note-list">
                  {recentNotes.map((note) => (
                    <button key={note.id} type="button" className="mini-note" onClick={() => setPage('notes')}>
                      <span
                        className="mini-note-mark"
                        style={{ background: NOTE_COLORS[note.color].accent }}
                      />
                      <span className="mini-note-text">
                        <span className="mini-note-meta">
                          {NOTE_CATEGORIES[note.category].label}
                          {note.pinned ? ' · épinglée' : ''} · {relativeTime(note.updatedAt)}
                        </span>
                        <strong>{note.title}</strong>
                        <small>{truncate(note.content.replace(/\s+/g, ' '), 86)}</small>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  compact
                  icon={StickyNote}
                  title="Votre carnet est encore vierge"
                  text="Notez une idée, une recherche ou une phrase à ne pas oublier."
                  action={
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => requestCreate('note')}>
                      <Plus size={14} /> Prendre une note
                    </button>
                  }
                />
              )}
            </section>
          </div>

          <section className="panel milestones-panel">
            <div className="card-head">
              <div>
                <span className="section-kicker">Repères</span>
                <h2 className="section-title">Quelques jalons de l’histoire</h2>
              </div>
              <button type="button" className="text-link" onClick={() => setPage('timeline')}>
                Toute la chronologie <ArrowRight size={14} />
              </button>
            </div>
            {milestones.length > 0 ? (
              <div className="milestones">
                {milestones.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    className="milestone"
                    onClick={() => setPage('timeline')}
                  >
                    <span className="milestone-dot" style={{ background: EVENT_TYPES[event.type].color }} />
                    <span className="milestone-date">{formatShortEventDate(event)}</span>
                    <strong>{event.title}</strong>
                    <span className="milestone-meta">
                      {event.location && (
                        <span>
                          <MapPin size={12} /> {event.location}
                        </span>
                      )}
                      <span style={{ color: EVENT_TYPES[event.type].color }}>{EVENT_TYPES[event.type].label}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState
                compact
                icon={CalendarDays}
                title="Aucun jalon daté"
                text="Ajoutez un événement pour situer votre récit dans le temps et voir sa chronologie se dessiner."
                action={
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => requestCreate('event')}>
                    <Plus size={14} /> Ajouter un événement
                  </button>
                }
              />
            )}
          </section>
        </>
      )}
    </div>
  );
}
