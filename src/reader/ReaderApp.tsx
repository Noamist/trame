import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Eye,
  GitBranch,
  Info,
  KeyRound,
  LayoutDashboard,
  LoaderCircle,
  Lock,
  LockKeyhole,
  MapPin,
  NotebookPen,
  RotateCcw,
  Sparkles,
  Unlock,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { Act, Chapter, Character, Note, Place, PlaceLink, PlaceLinkType, StoryEvent } from '../types';
import {
  EVENT_TYPES,
  NOTE_CATEGORIES,
  NOTE_COLORS,
  PLACE_LINK_TYPES,
  PLACE_TYPES,
  RELATION_TYPES,
  ROLES,
} from '../lib/constants';
import {
  cx,
  formatDateShort,
  formatEventDate,
  formatShortEventDate,
  getInitials,
  placeLinkCurve,
  plural,
  timestampToIso,
  truncate,
} from '../lib/utils';
import { BookCover } from '../components/BookCover';
import { MapBackdrop } from '../components/MapBackdrop';
import { PlaceArt } from '../components/PlaceArt';
import { TensionChart } from '../components/TensionChart';
import { Modal } from '../components/ui';
import {
  createReaderAccess,
  decodeReaderPayload,
  describeUnlockedTargets,
  fingerprintToken,
  hasLockedTargets,
  indexProject,
  loadReaderUnlocks,
  normalizeReaderCode,
  parseReaderHash,
  readerCounts,
  saveReaderUnlocks,
  type ProjectIndex,
  type ReaderAccess,
  type ReaderCategory,
  type ReaderCount,
  type ReaderPayload,
} from '../lib/reader';

/* -------------------------------------------------------------------------- */
/* Petits composants partagés                                                 */
/* -------------------------------------------------------------------------- */

function ReaderMark() {
  return (
    <span className="brand-mark reader-brand-mark" style={{ width: 34, height: 34 }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="34" height="34" fill="none">
        <path d="M9.5 25.5C15 12 24 12 31 22" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="9.5" cy="26" r="4" fill="#F5EFE2" />
        <circle cx="31" cy="22.5" r="4" fill="#E9835A" />
        <circle cx="20.5" cy="12.5" r="3.4" fill="#F5EFE2" />
      </svg>
    </span>
  );
}

function ReaderAvatar({
  character,
  size = 40,
}: {
  character: Pick<Character, 'name' | 'image' | 'color'>;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(character.image) && !failed;
  return (
    <span
      className="reader-avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.34),
        background: showImage ? '#e9e2d4' : character.color || '#2E6658',
      }}
      aria-hidden="true"
    >
      {showImage ? (
        <img src={character.image} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        getInitials(character.name)
      )}
    </span>
  );
}

/** Image de fiche : masquée si l’image est absente ou ne se charge pas. */
function ReaderFigure({ src, className }: { src: string; className: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed) return null;
  return (
    <div className={className}>
      <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
    </div>
  );
}

function TensionMeter({ value, color }: { value: number; color: string }) {
  const levels = [1, 2, 3, 4, 5];
  return (
    <span className="reader-meter" role="img" aria-label={`Intensité ${value} sur 5`}>
      {levels.map((level) => (
        <i
          key={level}
          style={{
            height: `${7 + level * 2.2}px`,
            background: level <= value ? color : '#e3dccd',
          }}
        />
      ))}
    </span>
  );
}

function PageHead({ kicker, title, subtitle }: { kicker: string; title: string; subtitle?: string }) {
  return (
    <header className="reader-page-head">
      <span className="section-kicker">{kicker}</span>
      <h2>{title}</h2>
      {subtitle && <p>{subtitle}</p>}
    </header>
  );
}

function PanelHead({
  kicker,
  title,
  actionLabel,
  onAction,
}: {
  kicker: string;
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <header className="reader-panel-head">
      <div>
        <span className="section-kicker">{kicker}</span>
        <h3>{title}</h3>
      </div>
      {actionLabel && onAction && (
        <button type="button" className="text-link" onClick={onAction}>
          {actionLabel} <ArrowRight size={13} />
        </button>
      )}
    </header>
  );
}

function ReaderEmpty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="reader-empty">
      <span>
        <Icon size={24} />
      </span>
      <p>{text}</p>
    </div>
  );
}

function ReaderGate({ title, text, onUnlock }: { title: string; text: string; onUnlock: () => void }) {
  return (
    <div className="reader-gate">
      <span className="reader-gate-orb">
        <LockKeyhole size={30} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      <button type="button" className="btn btn-primary" onClick={onUnlock}>
        <KeyRound size={15} /> Entrer un code
      </button>
    </div>
  );
}

function PanelLocked({ text = 'Entrez un code pour révéler ce contenu.', onUnlock }: { text?: string; onUnlock: () => void }) {
  return (
    <div className="reader-panel-locked">
      <span className="reader-lock-orb small">
        <Lock size={15} />
      </span>
      <div>
        <strong>Contenu verrouillé</strong>
        <p>{text}</p>
      </div>
      <button type="button" className="reader-inline-btn" onClick={onUnlock}>
        Entrer un code
      </button>
    </div>
  );
}

function LockedCard({
  title,
  hint = 'Entrez un code pour révéler ce contenu.',
  onUnlock,
  tall = false,
}: {
  title: string;
  hint?: string;
  onUnlock: () => void;
  tall?: boolean;
}) {
  return (
    <article className={cx('reader-locked-card', tall && 'tall')}>
      <span className="reader-lock-orb">
        <Lock size={19} />
      </span>
      <strong>{title}</strong>
      <p>{hint}</p>
      <button type="button" className="btn btn-soft btn-sm" onClick={onUnlock}>
        <KeyRound size={14} /> Entrer un code
      </button>
    </article>
  );
}

function ReaderLockedInline({ text, onUnlock }: { text: string; onUnlock: () => void }) {
  return (
    <div className="reader-field-locked reader-locked-inline">
      <Lock size={13} />
      <span>{text}</span>
      <button type="button" className="reader-inline-btn" onClick={onUnlock}>
        Entrer un code
      </button>
    </div>
  );
}

function ReaderField({
  label,
  value,
  locked,
  onUnlock,
  emphasis = false,
}: {
  label: string;
  value: string;
  locked: boolean;
  onUnlock: () => void;
  emphasis?: boolean;
}) {
  if (!locked && !value.trim()) return null;
  return (
    <div className={cx('reader-field', emphasis && 'emphasis')}>
      <span className="reader-field-label">{label}</span>
      {locked ? (
        <div className="reader-field-locked">
          <Lock size={13} />
          <span>Contenu verrouillé</span>
          <button type="button" className="reader-inline-btn" onClick={onUnlock}>
            Entrer un code
          </button>
        </div>
      ) : (
        <p className="reader-field-text">{value}</p>
      )}
    </div>
  );
}

function CharacterChips({
  characters,
  onUnlock,
}: {
  characters: Character[];
  onUnlock: () => void;
}) {
  if (characters.length === 0) return null;
  return (
    <div className="reader-char-chips">
      {characters.map((character) => (
        <span key={character.id} className="reader-char-chip">
          <ReaderAvatar character={character} size={20} /> {character.name}
        </span>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Vue d'ensemble                                                             */
/* -------------------------------------------------------------------------- */

interface SectionProps {
  payload: ReaderPayload;
  index: ProjectIndex;
  access: ReaderAccess;
  unlocked: ReadonlySet<string>;
  onUnlock: () => void;
  setSection: (section: ReaderCategory) => void;
}

function OverviewSection({ payload, index, access, unlocked, onUnlock, setSection }: SectionProps) {
  const { project, codes } = payload;
  const counts = readerCounts(index, access);
  const overviewLocked = access.isCategoryLocked('overview');
  const storyLocked = access.isCategoryLocked('story');
  const synopsisLocked = access.isFieldLocked('project', 'project', 'synopsis');
  const visibleChapters = index.chapters.filter((chapter) => !access.isCardLocked('scene', chapter.id));
  const visibleCharacters = index.characters.filter((character) => !access.isCardLocked('character', character.id));
  const visiblePlaces = index.places.filter((place) => !access.isCardLocked('place', place.id));
  const visibleEvents = index.events.filter((event) => !access.isCardLocked('event', event.id));
  const visibleNotes = index.notes.filter((note) => !access.isCardLocked('note', note.id));

  const foundCodes = codes.filter((code) => unlocked.has(code.id)).length;
  const remainingCodes = codes.length - foundCodes;
  const progressPercent = codes.length > 0 ? Math.round((foundCodes / codes.length) * 100) : 0;
  // Un contenu peut avoir plusieurs codes : tout peut être visible sans que tous les codes soient trouvés.
  const allUnlocked = !hasLockedTargets(payload.locks, access);

  const stats: Array<{ id: ReaderCategory; label: string; count: ReaderCount; icon: LucideIcon }> = [
    { id: 'story', label: 'Scènes', count: counts.scene, icon: GitBranch },
    { id: 'characters', label: 'Personnages', count: counts.character, icon: Users },
    { id: 'places', label: 'Lieux', count: counts.place, icon: MapPin },
    { id: 'timeline', label: 'Événements', count: counts.event, icon: CalendarDays },
    { id: 'notes', label: 'Notes', count: counts.note, icon: NotebookPen },
  ];

  return (
    <div className="reader-page">
      <section className="reader-hero">
        <div className="reader-hero-copy">
          <span className="reader-hero-eyebrow">
            <Sparkles size={13} /> {project.genre}
          </span>
          <h1>{project.title}</h1>
          {synopsisLocked ? (
            <ReaderLockedInline text="Le synopsis est verrouillé." onUnlock={onUnlock} />
          ) : (
            <p className="reader-hero-synopsis">
              {project.synopsis || 'L’auteur n’a pas encore ajouté de synopsis à ce projet.'}
            </p>
          )}
          <div className="reader-hero-meta">
            {!storyLocked && (
              <span>
                <BookOpen size={14} /> {plural(project.acts.length, 'acte')} · {plural(counts.scene.visible, 'scène')}
              </span>
            )}
            {!access.isCategoryLocked('characters') && (
              <span>
                <Users size={14} /> {plural(counts.character.visible, 'personnage')}
              </span>
            )}
            {!access.isCategoryLocked('places') && (
              <span>
                <MapPin size={14} /> {plural(counts.place.visible, 'lieu')}
              </span>
            )}
            {!access.isCategoryLocked('timeline') && (
              <span>
                <CalendarDays size={14} /> {plural(counts.event.visible, 'événement')}
              </span>
            )}
          </div>
          <p className="reader-hero-note">
            <Info size={13} /> Lecture seule : vous explorez ce projet sans le modifier.
          </p>
        </div>
        <div className="reader-hero-art">
          <BookCover
            title={project.title}
            genre={project.genre}
            coverTheme={project.coverTheme}
            coverImage={project.coverImage}
            size="lg"
          />
        </div>
      </section>

      {overviewLocked ? (
        <ReaderGate
          title="La vue d’ensemble est verrouillée"
          text="Les statistiques, la courbe de tension et les repères du projet sont protégés par un code."
          onUnlock={onUnlock}
        />
      ) : (
        <>
          {codes.length > 0 && (
            <section className={cx('reader-unlock-card', allUnlocked && 'done')}>
              <span className="reader-unlock-orb">
                {allUnlocked ? <CheckCircle2 size={22} /> : <LockKeyhole size={22} />}
              </span>
              <div className="reader-unlock-copy">
                <span className="section-kicker">Lecture progressive</span>
                <h3>{allUnlocked ? 'Tout le contenu est déverrouillé' : 'Des contenus restent verrouillés'}</h3>
                <p>
                  {!allUnlocked
                    ? 'Entrez les codes fournis par l’auteur pour révéler les scènes, les personnages et les secrets au fil de votre lecture.'
                    : remainingCodes === 0
                      ? 'Vous avez trouvé tous les codes. Bonne lecture !'
                      : 'Tous les contenus sont visibles grâce aux codes que vous avez trouvés.'}
                </p>
                <div className="reader-progress-row">
                  <div className="reader-progress" role="progressbar" aria-valuemin={0} aria-valuemax={codes.length} aria-valuenow={foundCodes} aria-label="Codes trouvés">
                    <span style={{ width: `${progressPercent}%` }} />
                  </div>
                  <small>
                    {foundCodes} sur {codes.length} {codes.length > 1 ? 'codes trouvés' : 'code trouvé'}
                  </small>
                </div>
              </div>
              {!allUnlocked && (
                <button type="button" className="btn btn-primary" onClick={onUnlock}>
                  <KeyRound size={15} /> Entrer un code
                </button>
              )}
            </section>
          )}

          <div className="reader-stats">
            {stats.map((stat) => {
              const Icon = stat.icon;
              const categoryLocked = access.isCategoryLocked(stat.id);
              return (
                <button key={stat.id} type="button" className="reader-stat" onClick={() => setSection(stat.id)}>
                  <span className="reader-stat-icon">
                    <Icon size={17} />
                  </span>
                  <strong>{categoryLocked ? '—' : stat.count.visible}</strong>
                  <span className="reader-stat-label">{stat.label}</span>
                  <small>
                    {categoryLocked
                      ? 'Section verrouillée'
                      : stat.count.locked > 0
                        ? `+ ${plural(stat.count.locked, 'verrouillé', 'verrouillés')}`
                        : stat.count.total === 0
                          ? 'Aucun pour l’instant'
                          : 'Visibles'}
                  </small>
                </button>
              );
            })}
          </div>

          <div className="reader-overview-grid">
            <section className="reader-panel">
              <PanelHead
                kicker="Courbe de tension"
                title="Le rythme du récit"
                actionLabel={storyLocked ? undefined : 'Voir la trame'}
                onAction={() => setSection('story')}
              />
              {storyLocked ? (
                <PanelLocked text="La trame narrative est verrouillée." onUnlock={onUnlock} />
              ) : visibleChapters.length === 0 ? (
                <p className="reader-muted">
                  {index.chapters.length === 0
                    ? 'Aucune scène n’a encore été ajoutée.'
                    : 'Toutes les scènes sont verrouillées pour l’instant.'}
                </p>
              ) : (
                <>
                  <TensionChart chapters={visibleChapters} acts={project.acts} compact />
                  <p className="reader-panel-note">
                    Intensité narrative des {plural(visibleChapters.length, 'scène visible', 'scènes visibles')}
                    {counts.scene.locked > 0 ? ` · ${plural(counts.scene.locked, 'scène verrouillée', 'scènes verrouillées')}` : ''}.
                  </p>
                </>
              )}
            </section>

            <section className="reader-panel">
              <PanelHead
                kicker="Structure"
                title="Les actes"
                actionLabel={storyLocked ? undefined : 'Voir la trame'}
                onAction={() => setSection('story')}
              />
              {storyLocked ? (
                <PanelLocked text="La trame narrative est verrouillée." onUnlock={onUnlock} />
              ) : (
                <ul className="reader-acts">
                  {project.acts.map((act) => {
                    const scenes = index.chapters.filter((chapter) => chapter.actId === act.id);
                    const visible = scenes.filter((chapter) => !access.isCardLocked('scene', chapter.id)).length;
                    return (
                      <li key={act.id}>
                        <span className="reader-act-dot" style={{ background: act.color }} />
                        <strong>{act.title}</strong>
                        <small>
                          {scenes.length === 0 ? 'Aucune scène' : `${visible} / ${plural(scenes.length, 'scène')} visible${visible > 1 ? 's' : ''}`}
                        </small>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="reader-overview-grid">
            <section className="reader-panel">
              <PanelHead
                kicker="Distribution"
                title="Personnages clés"
                actionLabel={access.isCategoryLocked('characters') ? undefined : 'Tous les personnages'}
                onAction={() => setSection('characters')}
              />
              {access.isCategoryLocked('characters') ? (
                <PanelLocked text="Les personnages sont verrouillés." onUnlock={onUnlock} />
              ) : visibleCharacters.length === 0 ? (
                index.characters.length === 0 ? (
                  <p className="reader-muted">Aucun personnage pour l’instant.</p>
                ) : (
                  <PanelLocked text={`${plural(counts.character.locked, 'personnage verrouillé', 'personnages verrouillés')}.`} onUnlock={onUnlock} />
                )
              ) : (
                <ul className="reader-mini-people">
                  {visibleCharacters.slice(0, 4).map((character) => (
                    <li key={character.id}>
                      <ReaderAvatar character={character} size={42} />
                      <div>
                        <strong>{character.name}</strong>
                        <small style={{ color: ROLES[character.role].color }}>{ROLES[character.role].label}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="reader-panel">
              <PanelHead
                kicker="Décors"
                title="Lieux clés"
                actionLabel={access.isCategoryLocked('places') ? undefined : 'Tous les lieux'}
                onAction={() => setSection('places')}
              />
              {access.isCategoryLocked('places') ? (
                <PanelLocked text="Les lieux sont verrouillés." onUnlock={onUnlock} />
              ) : visiblePlaces.length === 0 ? (
                index.places.length === 0 ? (
                  <p className="reader-muted">Aucun lieu pour l’instant.</p>
                ) : (
                  <PanelLocked text={`${plural(counts.place.locked, 'lieu verrouillé', 'lieux verrouillés')}.`} onUnlock={onUnlock} />
                )
              ) : (
                <div className="reader-mini-places">
                  {visiblePlaces.slice(0, 4).map((place) => (
                    <button key={place.id} type="button" className="reader-mini-place" onClick={() => setSection('places')}>
                      <span className="reader-mini-place-art">
                        <PlaceArt place={place} />
                      </span>
                      <span>
                        <strong>{place.name}</strong>
                        <small>{PLACE_TYPES[place.type].label}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="reader-overview-grid">
            <section className="reader-panel">
              <PanelHead
                kicker="Chronologie"
                title="Repères dans le temps"
                actionLabel={access.isCategoryLocked('timeline') ? undefined : 'Voir la chronologie'}
                onAction={() => setSection('timeline')}
              />
              {access.isCategoryLocked('timeline') ? (
                <PanelLocked text="La chronologie est verrouillée." onUnlock={onUnlock} />
              ) : visibleEvents.length === 0 ? (
                index.events.length === 0 ? (
                  <p className="reader-muted">Aucun événement daté pour l’instant.</p>
                ) : (
                  <PanelLocked text={`${plural(counts.event.locked, 'événement verrouillé', 'événements verrouillés')}.`} onUnlock={onUnlock} />
                )
              ) : (
                <ul className="reader-mini-events">
                  {visibleEvents.slice(0, 4).map((event) => (
                    <li key={event.id}>
                      <span className="reader-mini-event-dot" style={{ background: EVENT_TYPES[event.type].color }} />
                      <div>
                        <small>{formatShortEventDate(event)}</small>
                        <strong>{event.title}</strong>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="reader-panel">
              <PanelHead
                kicker="Carnet de notes"
                title="Notes récentes"
                actionLabel={access.isCategoryLocked('notes') ? undefined : 'Toutes les notes'}
                onAction={() => setSection('notes')}
              />
              {access.isCategoryLocked('notes') ? (
                <PanelLocked text="Le carnet de notes est verrouillé." onUnlock={onUnlock} />
              ) : visibleNotes.length === 0 ? (
                index.notes.length === 0 ? (
                  <p className="reader-muted">Aucune note pour l’instant.</p>
                ) : (
                  <PanelLocked text={`${plural(counts.note.locked, 'note verrouillée', 'notes verrouillées')}.`} onUnlock={onUnlock} />
                )
              ) : (
                <ul className="reader-mini-notes">
                  {visibleNotes.slice(0, 3).map((note) => {
                    const category = NOTE_CATEGORIES[note.category];
                    const contentLocked = access.isFieldLocked('note', note.id, 'content');
                    return (
                      <li key={note.id}>
                        <span className="reader-mini-note-dot" style={{ background: NOTE_COLORS[note.color].accent }} />
                        <div>
                          <small style={{ color: category.color }}>{category.label}</small>
                          <strong>{note.title}</strong>
                          {contentLocked ? (
                            <em className="reader-mini-locked">
                              <Lock size={11} /> Contenu verrouillé
                            </em>
                          ) : (
                            <p>{truncate(note.content, 96)}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Trame narrative                                                            */
/* -------------------------------------------------------------------------- */

function SceneCard({
  chapter,
  act,
  index,
  access,
  onUnlock,
}: {
  chapter: Chapter;
  act: Act;
  index: ProjectIndex;
  access: ReaderAccess;
  onUnlock: () => void;
}) {
  const pov = chapter.povId ? index.characterById.get(chapter.povId) : undefined;
  const povVisible = pov && !access.isCardLocked('character', pov.id) ? pov : null;
  const linkedPlace = chapter.placeId ? index.placeById.get(chapter.placeId) : undefined;
  const placeVisible = linkedPlace && !access.isCardLocked('place', linkedPlace.id) ? linkedPlace : null;
  const hideLocation = Boolean(linkedPlace) && !placeVisible;
  const characters = chapter.characterIds
    .map((id) => index.characterById.get(id))
    .filter((character): character is Character => character !== undefined && !access.isCardLocked('character', character.id));
  const summaryLocked = access.isFieldLocked('scene', chapter.id, 'summary');
  return (
    <article className="reader-scene-card">
      <ReaderFigure src={chapter.image} className="reader-scene-img" />
      <header className="reader-scene-top">
        <span className="reader-scene-num" style={{ color: act.color }}>
          Scène {String(chapter.order).padStart(2, '0')}
        </span>
      </header>
      <h4>{chapter.title}</h4>
      <div className="reader-tension-row">
        <span className="reader-tension-label">Intensité</span>
        <TensionMeter value={chapter.tension} color={act.color} />
        <span className="reader-tension-value">{chapter.tension}/5</span>
      </div>
      {summaryLocked ? (
        <ReaderLockedInline text="Résumé verrouillé." onUnlock={onUnlock} />
      ) : chapter.summary ? (
        <p className="reader-scene-summary">{chapter.summary}</p>
      ) : (
        <p className="reader-muted">Pas encore de résumé.</p>
      )}
      {(povVisible || placeVisible || (!hideLocation && chapter.location)) && (
        <div className="reader-meta-row">
          {povVisible && (
            <span className="reader-chip">
              <Eye size={12} /> {povVisible.name}
            </span>
          )}
          {placeVisible && (
            <span className="reader-chip">
              <MapPin size={12} /> {placeVisible.name}
            </span>
          )}
          {!hideLocation && !linkedPlace && chapter.location && (
            <span className="reader-chip">
              <MapPin size={12} /> {chapter.location}
            </span>
          )}
        </div>
      )}
      <CharacterChips characters={characters} onUnlock={onUnlock} />
    </article>
  );
}

function StorySection({ payload, index, access, onUnlock }: SectionProps) {
  const { project } = payload;
  const counts = readerCounts(index, access);
  const categoryLocked = access.isCategoryLocked('story');
  const subtitle =
    counts.scene.total === 0
      ? 'Aucune scène pour l’instant'
      : counts.scene.locked > 0
        ? `${plural(counts.scene.visible, 'scène visible', 'scènes visibles')} · ${plural(counts.scene.locked, 'scène verrouillée', 'scènes verrouillées')}`
        : `${plural(counts.scene.total, 'scène')} · ${plural(project.acts.length, 'acte')}`;
  return (
    <div className="reader-page">
      <PageHead kicker="Trame narrative" title="La trame narrative" subtitle={subtitle} />
      {categoryLocked ? (
        <ReaderGate
          title="La trame narrative est verrouillée"
          text="Les actes et les scènes de l’histoire sont protégés par un code."
          onUnlock={onUnlock}
        />
      ) : index.chapters.length === 0 ? (
        <ReaderEmpty icon={GitBranch} text="Aucune scène n’a encore été ajoutée à ce projet." />
      ) : (
        project.acts.map((act) => {
          const scenes = index.chapters.filter((chapter) => chapter.actId === act.id);
          const visibleCount = scenes.filter((chapter) => !access.isCardLocked('scene', chapter.id)).length;
          return (
            <section key={act.id} className="reader-act">
              <header className="reader-act-head">
                <span className="reader-act-bar" style={{ background: act.color }} />
                <div>
                  <h3>{act.title}</h3>
                  <p>
                    {scenes.length === 0
                      ? 'Aucune scène'
                      : `${visibleCount} ${visibleCount > 1 ? 'scènes visibles' : 'scène visible'} sur ${scenes.length}`}
                  </p>
                </div>
              </header>
              {scenes.length === 0 ? (
                <p className="reader-muted">Aucune scène dans cet acte.</p>
              ) : (
                <div className="reader-scene-grid">
                  {scenes.map((chapter) =>
                    access.isCardLocked('scene', chapter.id) ? (
                      <LockedCard
                        key={chapter.id}
                        title={`Scène ${String(chapter.order).padStart(2, '0')} · verrouillée`}
                        hint="Entrez un code pour révéler cette scène."
                        onUnlock={onUnlock}
                      />
                    ) : (
                      <SceneCard key={chapter.id} chapter={chapter} act={act} index={index} access={access} onUnlock={onUnlock} />
                    ),
                  )}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Personnages                                                                */
/* -------------------------------------------------------------------------- */

function CharacterCard({
  character,
  access,
  onUnlock,
}: {
  character: Character;
  access: ReaderAccess;
  onUnlock: () => void;
}) {
  const role = ROLES[character.role];
  const fields: Array<{ field: string; label: string; value: string; emphasis?: boolean }> = [
    { field: 'description', label: 'Description', value: character.description },
    { field: 'motivation', label: 'Motivation', value: character.motivation },
    { field: 'secret', label: 'Secret', value: character.secret, emphasis: true },
    { field: 'arc', label: 'Arc', value: character.arc },
  ];
  const hasFields = fields.some(
    (item) => access.isFieldLocked('character', character.id, item.field) || item.value.trim(),
  );
  return (
    <article className="reader-char-card">
      <header className="reader-char-head">
        <ReaderAvatar character={character} size={72} />
        <div className="reader-char-id">
          <h3>{character.name}</h3>
          <div className="reader-char-sub">
            <span className="role-badge" style={{ color: role.color, background: role.bg }}>
              {role.label}
            </span>
            {character.age && <span className="reader-char-age">{character.age}</span>}
          </div>
          {character.tagline && <p className="reader-tagline">{character.tagline}</p>}
        </div>
      </header>
      {character.traits.length > 0 && (
        <div className="reader-traits">
          {character.traits.map((trait) => (
            <span key={trait}>{trait}</span>
          ))}
        </div>
      )}
      {hasFields && (
        <div className="reader-field-grid">
          {fields.map((item) => (
            <ReaderField
              key={item.field}
              label={item.label}
              value={item.value}
              locked={access.isFieldLocked('character', character.id, item.field)}
              onUnlock={onUnlock}
              emphasis={item.emphasis}
            />
          ))}
        </div>
      )}
    </article>
  );
}

function CharactersSection({ payload, index, access, onUnlock }: SectionProps) {
  const { project } = payload;
  const counts = readerCounts(index, access);
  const categoryLocked = access.isCategoryLocked('characters');
  const relations = project.relations.filter(
    (relation) =>
      !access.isCardLocked('character', relation.fromId) && !access.isCardLocked('character', relation.toId),
  );
  const subtitle =
    counts.character.total === 0
      ? 'Aucun personnage pour l’instant'
      : counts.character.locked > 0
        ? `${plural(counts.character.visible, 'personnage visible', 'personnages visibles')} · ${plural(counts.character.locked, 'personnage verrouillé', 'personnages verrouillés')}`
        : `${plural(counts.character.total, 'personnage')} · ${plural(project.relations.length, 'lien')}`;
  return (
    <div className="reader-page">
      <PageHead kicker="Personnages" title="Les personnages" subtitle={subtitle} />
      {categoryLocked ? (
        <ReaderGate
          title="Les personnages sont verrouillés"
          text="Les fiches, les secrets et les liens entre les personnages sont protégés par un code."
          onUnlock={onUnlock}
        />
      ) : (
        <>
          {relations.length > 0 && (
            <section className="reader-panel reader-relations-panel">
              <PanelHead kicker="Liens" title="Relations entre les personnages" />
              <ul className="reader-relations">
                {relations.map((relation) => {
                  const from = index.characterById.get(relation.fromId);
                  const to = index.characterById.get(relation.toId);
                  if (!from || !to) return null;
                  const meta = RELATION_TYPES[relation.type];
                  return (
                    <li key={relation.id}>
                      <span className="reader-relation-people">
                        <strong>{from.name}</strong>
                        <span className="reader-relation-arrow" aria-hidden="true">
                          ↔
                        </span>
                        <strong>{to.name}</strong>
                      </span>
                      <span className="reader-relation-type" style={{ color: meta.color, background: meta.bg }}>
                        {meta.label}
                      </span>
                      <span className="reader-relation-strength" title={`Intensité ${relation.strength} sur 3`} aria-label={`Intensité ${relation.strength} sur 3`}>
                        {'●'.repeat(relation.strength)}
                        <i>{'●'.repeat(3 - relation.strength)}</i>
                      </span>
                      {relation.label && <span className="reader-relation-label">« {relation.label} »</span>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
          {index.characters.length === 0 ? (
            <ReaderEmpty icon={Users} text="Aucun personnage n’a encore été ajouté à ce projet." />
          ) : (
            <div className="reader-char-grid">
              {index.characters.map((character) =>
                access.isCardLocked('character', character.id) ? (
                  <LockedCard
                    key={character.id}
                    title="Personnage verrouillé"
                    hint="Entrez un code pour révéler cette fiche."
                    onUnlock={onUnlock}
                    tall
                  />
                ) : (
                  <CharacterCard key={character.id} character={character} access={access} onUnlock={onUnlock} />
                ),
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Lieux                                                                      */
/* -------------------------------------------------------------------------- */

function PlaceCard({
  place,
  index,
  access,
  links,
  onUnlock,
}: {
  place: Place;
  index: ProjectIndex;
  access: ReaderAccess;
  links: Array<{ link: PlaceLink; other: Place }>;
  onUnlock: () => void;
}) {
  const meta = PLACE_TYPES[place.type];
  const characters = place.characterIds
    .map((id) => index.characterById.get(id))
    .filter((character): character is Character => character !== undefined && !access.isCardLocked('character', character.id));
  const sceneCount = index.chapters.filter(
    (chapter) => chapter.placeId === place.id && !access.isCardLocked('scene', chapter.id),
  ).length;
  const eventCount = index.events.filter(
    (event) => event.placeId === place.id && !access.isCardLocked('event', event.id),
  ).length;
  const descriptionLocked = access.isFieldLocked('place', place.id, 'description');
  const ambianceLocked = access.isFieldLocked('place', place.id, 'ambiance');
  return (
    <article className="reader-place-card" id={`reader-place-${place.id}`}>
      <div className="reader-place-art">
        <PlaceArt place={place} />
      </div>
      <div className="reader-place-body">
        <span className="reader-place-type" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <h3>{place.name}</h3>
        {place.tagline && <p className="reader-tagline">{place.tagline}</p>}
        <ReaderField label="Description" value={place.description} locked={descriptionLocked} onUnlock={onUnlock} />
        <ReaderField label="Ambiance" value={place.ambiance} locked={ambianceLocked} onUnlock={onUnlock} />
        <CharacterChips characters={characters} onUnlock={onUnlock} />
        {links.length > 0 && (
          <div className="reader-place-links">
            <span className="reader-place-links-title">Liens entre lieux</span>
            <ul>
              {links.map(({ link, other }) => (
                <li key={link.id}>
                  <button
                    type="button"
                    className="reader-place-link"
                    onClick={() => {
                      document
                        .getElementById(`reader-place-${other.id}`)
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    title={`Voir ${other.name}`}
                  >
                    <i
                      className={cx('reader-link-swatch', `type-${link.type}`)}
                      style={{ color: PLACE_LINK_TYPES[link.type].color }}
                      aria-hidden="true"
                    />
                    <span>{link.label || PLACE_LINK_TYPES[link.type].label}</span>
                    <em>{other.name}</em>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(sceneCount > 0 || eventCount > 0) && (
          <footer className="reader-place-foot">
            {sceneCount > 0 && <span>{plural(sceneCount, 'scène liée', 'scènes liées')}</span>}
            {sceneCount > 0 && eventCount > 0 && <span aria-hidden="true">·</span>}
            {eventCount > 0 && <span>{plural(eventCount, 'événement lié', 'événements liés')}</span>}
          </footer>
        )}
      </div>
    </article>
  );
}

const READER_LINK_DASH: Record<PlaceLinkType, string | undefined> = {
  route: undefined,
  proximite: '0.6 3',
  passage: '4 3',
  frontiere: '6 2 1.4 2',
  autre: '1.5 2.5',
};

function PlacesSection({ payload, index, access, onUnlock }: SectionProps) {
  const counts = readerCounts(index, access);
  const categoryLocked = access.isCategoryLocked('places');
  const visiblePlaces = index.places.filter((place) => !access.isCardLocked('place', place.id));
  const maps = payload.project.maps;
  const [activeMapId, setActiveMapId] = useState<string | null>(maps[0]?.id ?? null);
  const [activePinId, setActivePinId] = useState<string | null>(null);
  const activeMap = maps.find((map) => map.id === activeMapId) ?? maps[0] ?? null;
  const visibleIds = new Set(visiblePlaces.map((place) => place.id));
  const placeById = new Map(index.places.map((place) => [place.id, place] as const));
  const activeMapIndex = activeMap ? Math.max(0, maps.findIndex((map) => map.id === activeMap.id)) : 0;
  const activePins = (activeMap?.pins ?? []).filter((pin) => visibleIds.has(pin.placeId));
  const pinnedIds = new Set(activePins.map((pin) => pin.placeId));
  // Seuls les liens entre deux lieux visibles sont montrés (un lieu verrouillé reste secret).
  const visibleLinks = (payload.project.placeLinks ?? []).filter(
    (link) => visibleIds.has(link.fromId) && visibleIds.has(link.toId),
  );
  const linkDraw = visibleLinks
    .filter((link) => pinnedIds.has(link.fromId) && pinnedIds.has(link.toId))
    .map((link) => {
      const fromPin = activePins.find((pin) => pin.placeId === link.fromId);
      const toPin = activePins.find((pin) => pin.placeId === link.toId);
      const from = placeById.get(link.fromId);
      const to = placeById.get(link.toId);
      if (!fromPin || !toPin || !from || !to) return null;
      return { link, from, to, curve: placeLinkCurve(fromPin, toPin), meta: PLACE_LINK_TYPES[link.type] };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  const subtitle =
    counts.place.total === 0
      ? 'Aucun lieu pour l’instant'
      : counts.place.locked > 0
        ? `${plural(counts.place.visible, 'lieu visible', 'lieux visibles')} · ${plural(counts.place.locked, 'lieu verrouillé', 'lieux verrouillés')}`
        : `${plural(counts.place.total, 'lieu', 'lieux')} · ${plural(new Set(index.places.map((place) => place.type)).size, 'type', 'types')}`;

  return (
    <div className="reader-page">
      <PageHead kicker="Lieux" title="Les lieux de l’histoire" subtitle={subtitle} />
      {categoryLocked ? (
        <ReaderGate
          title="Les lieux sont verrouillés"
          text="La carte et les fiches de lieux sont protégées par un code."
          onUnlock={onUnlock}
        />
      ) : index.places.length === 0 ? (
        <ReaderEmpty icon={MapPin} text="Aucun lieu n’a encore été ajouté à ce projet." />
      ) : (
        <>
          {visiblePlaces.length > 0 && activeMap && (
            <section className="reader-panel reader-map-panel">
              <PanelHead
                kicker={maps.length > 1 ? `Carte ${activeMapIndex + 1} sur ${maps.length}` : 'Carte du récit'}
                title={activeMap.name}
              />
              {maps.length > 1 && (
                <div className="reader-map-tabs" role="tablist" aria-label="Cartes du récit">
                  {maps.map((map) => {
                    const count = map.pins.filter((pin) => visibleIds.has(pin.placeId)).length;
                    const active = activeMap.id === map.id;
                    return (
                      <button
                        key={map.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={cx('reader-map-tab', active && 'active')}
                        onClick={() => setActiveMapId(map.id)}
                      >
                        <MapPin size={12} />
                        <span>{map.name}</span>
                        <em>{count}</em>
                      </button>
                    );
                  })}
                </div>
              )}
              {activeMap.description && <p className="reader-map-desc">{activeMap.description}</p>}
              {activePins.length > 0 ? (
                <div
                  className={cx('reader-map', `theme-${activeMap.theme}`)}
                  role="group"
                  aria-label={`Carte ${activeMap.name}`}
                >
                  <MapBackdrop theme={activeMap.theme} />
                  <span className="reader-map-north" aria-hidden="true">
                    N
                  </span>
                  {linkDraw.length > 0 && (
                    <svg className="reader-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      {linkDraw.map(({ link, curve, meta }) => (
                        <path
                          key={link.id}
                          className="reader-link-line"
                          d={curve.path}
                          pathLength={100}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeDasharray={READER_LINK_DASH[link.type]}
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>
                  )}
                  {linkDraw.map(({ link, from, to, curve, meta }) => (
                    <span
                      key={link.id}
                      className="reader-link-label"
                      style={{ left: `${curve.labelX}%`, top: `${curve.labelY}%` } as CSSProperties}
                      title={`${from.name} — ${to.name} · ${meta.label}`}
                    >
                      <i
                        className={cx('reader-link-swatch', `type-${link.type}`)}
                        style={{ color: meta.color }}
                        aria-hidden="true"
                      />
                      <span>{link.label || meta.label}</span>
                    </span>
                  ))}
                  {activePins.map((pin) => {
                    const place = placeById.get(pin.placeId);
                    if (!place) return null;
                    const labelSide =
                      pin.x > 70
                        ? 'side-left'
                        : pin.x < 30
                          ? 'side-right'
                          : pin.y > 78
                            ? 'side-above'
                            : 'side-below';
                    const pinColor = place.color || PLACE_TYPES[place.type].color;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        className={cx('reader-pin', labelSide, activePinId === place.id && 'active')}
                        style={{ left: `${pin.x}%`, top: `${pin.y}%`, '--pin-color': pinColor } as CSSProperties}
                        onClick={() => {
                          setActivePinId(place.id);
                          document
                            .getElementById(`reader-place-${place.id}`)
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        title={`Voir ${place.name}`}
                      >
                        <span className="reader-pin-medallion">
                          <PlaceArt place={place} />
                        </span>
                        <span className="reader-pin-dot" />
                        <span className="reader-pin-label">{place.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="reader-panel-note reader-map-empty-note">
                  {counts.place.locked > 0
                    ? 'Aucun lieu visible sur cette carte pour l’instant : certains lieux sont encore verrouillés.'
                    : 'Aucun lieu n’est placé sur cette carte.'}
                </p>
              )}
              {counts.place.locked > 0 && (
                <p className="reader-panel-note">
                  {plural(counts.place.locked, 'lieu encore verrouillé', 'lieux encore verrouillés')} ·{' '}
                  <button type="button" className="reader-inline-btn" onClick={onUnlock}>
                    Entrer un code
                  </button>
                </p>
              )}
            </section>
          )}
          <div className="reader-place-grid">
            {index.places.map((place) =>
              access.isCardLocked('place', place.id) ? (
                <LockedCard
                  key={place.id}
                  title="Lieu verrouillé"
                  hint="Entrez un code pour révéler cette fiche."
                  onUnlock={onUnlock}
                  tall
                />
              ) : (
                <PlaceCard
                  key={place.id}
                  place={place}
                  index={index}
                  access={access}
                  links={visibleLinks.flatMap((link) => {
                    if (link.fromId !== place.id && link.toId !== place.id) return [];
                    const other = placeById.get(link.fromId === place.id ? link.toId : link.fromId);
                    return other ? [{ link, other }] : [];
                  })}
                  onUnlock={onUnlock}
                />
              ),
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Chronologie                                                                */
/* -------------------------------------------------------------------------- */

function EventCard({
  event,
  index,
  access,
  onUnlock,
}: {
  event: StoryEvent;
  index: ProjectIndex;
  access: ReaderAccess;
  onUnlock: () => void;
}) {
  const meta = EVENT_TYPES[event.type];
  const linkedPlace = event.placeId ? index.placeById.get(event.placeId) : undefined;
  const placeVisible = linkedPlace && !access.isCardLocked('place', linkedPlace.id) ? linkedPlace : null;
  const hideLocation = Boolean(linkedPlace) && !placeVisible;
  const chapter = event.chapterId ? index.chapterById.get(event.chapterId) : undefined;
  const chapterVisible = chapter && !access.isCardLocked('scene', chapter.id) ? chapter : null;
  const characters = event.characterIds
    .map((id) => index.characterById.get(id))
    .filter((character): character is Character => character !== undefined && !access.isCardLocked('character', character.id));
  const descriptionLocked = access.isFieldLocked('event', event.id, 'description');
  return (
    <article className="reader-tl-card">
      <ReaderFigure src={event.image} className="reader-tl-img" />
      <span className="reader-event-type" style={{ color: meta.color, background: meta.bg }}>
        {meta.label}
      </span>
      <h3>{event.title}</h3>
      {descriptionLocked ? (
        <ReaderLockedInline text="Description verrouillée." onUnlock={onUnlock} />
      ) : event.description ? (
        <p className="reader-tl-desc">{event.description}</p>
      ) : null}
      {(placeVisible || (!hideLocation && event.location) || chapterVisible || characters.length > 0) && (
        <div className="reader-tl-meta">
          {placeVisible && (
            <span className="reader-chip">
              <MapPin size={12} /> {placeVisible.name}
            </span>
          )}
          {!hideLocation && !linkedPlace && event.location && (
            <span className="reader-chip">
              <MapPin size={12} /> {event.location}
            </span>
          )}
          {chapterVisible && (
            <span className="reader-chip">
              <BookOpen size={12} /> Scène {String(chapterVisible.order).padStart(2, '0')} · {chapterVisible.title}
            </span>
          )}
        </div>
      )}
      <CharacterChips characters={characters} onUnlock={onUnlock} />
    </article>
  );
}

function TimelineSection({ payload, index, access, onUnlock }: SectionProps) {
  const { project } = payload;
  const counts = readerCounts(index, access);
  const categoryLocked = access.isCategoryLocked('timeline');
  const subtitle =
    counts.event.total === 0
      ? 'Aucun événement pour l’instant'
      : counts.event.locked > 0
        ? `${plural(counts.event.visible, 'événement visible', 'événements visibles')} · ${plural(counts.event.locked, 'événement verrouillé', 'événements verrouillés')}`
        : `${plural(counts.event.total, 'événement')} · ${plural(project.characters.length, 'personnage')}`;
  return (
    <div className="reader-page">
      <PageHead kicker="Chronologie" title="La chronologie" subtitle={subtitle} />
      {categoryLocked ? (
        <ReaderGate
          title="La chronologie est verrouillée"
          text="Les événements et leurs dates sont protégés par un code."
          onUnlock={onUnlock}
        />
      ) : index.events.length === 0 ? (
        <ReaderEmpty icon={CalendarDays} text="Aucun événement daté n’a encore été ajouté à ce projet." />
      ) : (
        <ol className="reader-timeline">
          {index.events.map((event) => {
            if (access.isCardLocked('event', event.id)) {
              return (
                <li key={event.id} className="reader-tl-item locked">
                  <span className="reader-tl-date">—</span>
                  <span className="reader-tl-dot" />
                  <LockedCard
                    title="Événement verrouillé"
                    hint="Entrez un code pour révéler cet événement."
                    onUnlock={onUnlock}
                  />
                </li>
              );
            }
            const color = EVENT_TYPES[event.type].color;
            return (
              <li key={event.id} className="reader-tl-item">
                <span className="reader-tl-date">{formatEventDate(event)}</span>
                <span className="reader-tl-dot" style={{ background: color }} />
                <EventCard event={event} index={index} access={access} onUnlock={onUnlock} />
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Carnet de notes                                                            */
/* -------------------------------------------------------------------------- */

function NoteCard({
  note,
  index,
  access,
  onUnlock,
}: {
  note: Note;
  index: ProjectIndex;
  access: ReaderAccess;
  onUnlock: () => void;
}) {
  const palette = NOTE_COLORS[note.color];
  const category = NOTE_CATEGORIES[note.category];
  const contentLocked = access.isFieldLocked('note', note.id, 'content');
  let linkedChapter: Chapter | null = null;
  let linkedCharacter: Character | null = null;
  if (note.linkedType === 'chapter' && note.linkedId) {
    const chapter = index.chapterById.get(note.linkedId);
    if (chapter && !access.isCardLocked('scene', chapter.id)) linkedChapter = chapter;
  } else if (note.linkedType === 'character' && note.linkedId) {
    const character = index.characterById.get(note.linkedId);
    if (character && !access.isCardLocked('character', character.id)) linkedCharacter = character;
  }
  return (
    <article className="reader-note" style={{ backgroundColor: palette.bg, borderColor: palette.border }}>
      <header className="reader-note-top">
        <span className="reader-note-cat" style={{ color: category.color }}>
          <i style={{ background: category.color }} /> {category.label}
        </span>
        {note.pinned && <span className="reader-note-pin">Épinglée</span>}
      </header>
      <h3>{note.title}</h3>
      {contentLocked ? (
        <ReaderLockedInline text="Contenu verrouillé." onUnlock={onUnlock} />
      ) : (
        <p className="reader-note-text">{note.content || 'Note vide.'}</p>
      )}
      <footer className="reader-note-foot">
        <span className="reader-note-links">
          {linkedChapter && (
            <span>
              <BookOpen size={12} /> Scène {String(linkedChapter.order).padStart(2, '0')} · {linkedChapter.title}
            </span>
          )}
          {linkedCharacter && (
            <span>
              <Users size={12} /> {linkedCharacter.name}
            </span>
          )}
        </span>
        <small>Modifiée le {formatDateShort(timestampToIso(note.updatedAt))}</small>
      </footer>
    </article>
  );
}

function NotesSection({ index, access, onUnlock }: SectionProps) {
  const counts = readerCounts(index, access);
  const categoryLocked = access.isCategoryLocked('notes');
  const pinned = index.notes.filter((note) => note.pinned).length;
  const subtitle =
    counts.note.total === 0
      ? 'Aucune note pour l’instant'
      : counts.note.locked > 0
        ? `${plural(counts.note.visible, 'note visible', 'notes visibles')} · ${plural(counts.note.locked, 'note verrouillée', 'notes verrouillées')}`
        : `${plural(counts.note.total, 'note')}${pinned ? ` · ${pinned} épinglée${pinned > 1 ? 's' : ''}` : ''}`;
  return (
    <div className="reader-page">
      <PageHead kicker="Carnet de notes" title="Le carnet de notes" subtitle={subtitle} />
      {categoryLocked ? (
        <ReaderGate
          title="Le carnet de notes est verrouillé"
          text="Les notes, les idées et les recherches de l’auteur sont protégées par un code."
          onUnlock={onUnlock}
        />
      ) : index.notes.length === 0 ? (
        <ReaderEmpty icon={NotebookPen} text="Aucune note n’a encore été ajoutée à ce projet." />
      ) : (
        <div className="reader-notes-grid">
          {index.notes.map((note) =>
            access.isCardLocked('note', note.id) ? (
              <LockedCard key={note.id} title="Note verrouillée" hint="Entrez un code pour révéler cette note." onUnlock={onUnlock} />
            ) : (
              <NoteCard key={note.id} note={note} index={index} access={access} onUnlock={onUnlock} />
            ),
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Fenêtre de déverrouillage                                                  */
/* -------------------------------------------------------------------------- */

function UnlockDialog({
  payload,
  unlocked,
  onUnlock,
  onReset,
  onClose,
}: {
  payload: ReaderPayload;
  unlocked: ReadonlySet<string>;
  onUnlock: (codeId: string) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState<{ labels: string[] } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const remaining = payload.codes.filter((code) => !unlocked.has(code.id)).length;

  // Écran court (téléphone à l'horizontale) : le compte rendu reste visible après le déverrouillage.
  useEffect(() => {
    if (success) successRef.current?.scrollIntoView({ block: 'nearest' });
  }, [success]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeReaderCode(value);
    if (!normalized) {
      setSuccess(null);
      setError('Entrez un code.');
      return;
    }
    const code = payload.codes.find((item) => normalizeReaderCode(item.value) === normalized);
    if (!code) {
      setSuccess(null);
      setError('Ce code ne correspond à aucun contenu.');
      return;
    }
    if (unlocked.has(code.id)) {
      setSuccess(null);
      setError('Ce code est déjà activé.');
      return;
    }
    const labels = describeUnlockedTargets(payload, code.id, unlocked);
    onUnlock(code.id);
    setError('');
    setValue('');
    setSuccess({ labels });
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  function handleReset() {
    onReset();
    setValue('');
    setError('');
    setSuccess(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  return (
    <Modal
      title="Déverrouiller un contenu"
      subtitle="Entrez le code fourni par l’auteur pour révéler de nouvelles informations."
      icon={<KeyRound size={18} />}
      onClose={onClose}
      size="sm"
      className="reader-unlock-modal"
      footer={
        <>
          {unlocked.size > 0 && (
            <button type="button" className="btn btn-ghost" onClick={handleReset}>
              <RotateCcw size={14} /> Tout reverrouiller
            </button>
          )}
          <span className="modal-foot-spacer" />
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Fermer
          </button>
        </>
      }
    >
      {payload.codes.length === 0 ? (
        <p className="reader-unlock-remaining">
          <Info size={14} /> Ce projet n’utilise aucun code : tout le contenu est visible.
        </p>
      ) : remaining > 0 ? (
        <p className="reader-unlock-remaining">
          <Lock size={13} /> Il reste {plural(remaining, 'code à trouver', 'codes à trouver')}.
        </p>
      ) : (
        <p className="reader-unlock-remaining done">
          <CheckCircle2 size={14} /> Tous les codes ont été trouvés.
        </p>
      )}

      <form className="reader-code-form" onSubmit={handleSubmit}>
        <label className="field-label" htmlFor="reader-code-input">
          Code de déverrouillage
        </label>
        <div className="reader-code-row">
          <input
            ref={inputRef}
            id="reader-code-input"
            className="input reader-code-input"
            value={value}
            onChange={(event) => {
              setValue(event.target.value.toUpperCase());
              if (error) setError('');
            }}
            placeholder="Ex. PHARE-1927"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            data-autofocus
          />
          <button type="submit" className="btn btn-primary" disabled={!value.trim()}>
            <Unlock size={15} /> Déverrouiller
          </button>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {success && (
        <div ref={successRef} className="reader-unlock-success" role="status">
          <span className="reader-unlock-success-icon">
            <CheckCircle2 size={18} />
          </span>
          <div>
            <strong>
              {success.labels.length === 0
                ? 'Code activé'
                : success.labels.length > 1
                  ? `${success.labels.length} contenus débloqués !`
                  : 'Contenu débloqué !'}
            </strong>
            {success.labels.length > 0 ? (
              <>
                <ul>
                  {success.labels.map((label, index) => (
                    <li key={index}>{label}</li>
                  ))}
                </ul>
                <p>
                  {success.labels.length > 1
                    ? 'Ils sont maintenant visibles dans la lecture.'
                    : 'Il est maintenant visible dans la lecture.'}
                </p>
              </>
            ) : (
              <p>Aucun contenu supplémentaire n’est débloqué pour l’instant.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Application de lecture                                                     */
/* -------------------------------------------------------------------------- */

const TABS: Array<{ id: ReaderCategory; label: string; icon: LucideIcon }> = [
  { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'story', label: 'Trame narrative', icon: GitBranch },
  { id: 'characters', label: 'Personnages', icon: Users },
  { id: 'places', label: 'Lieux', icon: MapPin },
  { id: 'timeline', label: 'Chronologie', icon: CalendarDays },
  { id: 'notes', label: 'Carnet de notes', icon: NotebookPen },
];

type LoadStatus = 'loading' | 'ready' | 'error';

export default function ReaderApp({
  initialPayload,
  initialFingerprint,
  onExit,
}: {
  /** Contenu d'un fichier de lecture importé (sinon, le lien est lu dans l'adresse #lecture=). */
  initialPayload?: ReaderPayload;
  initialFingerprint?: string;
  /** Fourni quand le lecteur est ouvert depuis l'application : permet de revenir sans rechargement. */
  onExit?: () => void;
} = {}) {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [payload, setPayload] = useState<ReaderPayload | null>(null);
  const [fingerprint, setFingerprint] = useState('');
  const [unlocked, setUnlocked] = useState<Set<string>>(() => new Set());
  const [section, setSection] = useState<ReaderCategory>('overview');
  const [unlockOpen, setUnlockOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const applyDecoded = (decoded: ReaderPayload, print: string) => {
      const stored = loadReaderUnlocks(print).filter((id) => decoded.codes.some((code) => code.id === id));
      setPayload(decoded);
      setFingerprint(print);
      setUnlocked(new Set(stored));
      setStatus('ready');
      document.title = `${decoded.project.title} — Lecture seule · Trame`;
    };
    if (initialPayload) {
      applyDecoded(initialPayload, initialFingerprint ?? fingerprintToken(JSON.stringify(initialPayload)));
      return;
    }
    const token = parseReaderHash(window.location.hash);
    if (token === null) {
      setStatus('error');
      setErrorMessage('Cette adresse ne contient pas de projet à lire.');
      return;
    }
    if (!token) {
      setStatus('error');
      setErrorMessage('Le lien de lecture est incomplet. Demandez à l’auteur de vous le renvoyer.');
      return;
    }
    decodeReaderPayload(token)
      .then((decoded) => {
        if (cancelled) return;
        applyDecoded(decoded, fingerprintToken(token));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorMessage(error instanceof Error ? error.message : 'Ce lien de lecture est illisible.');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [initialPayload, initialFingerprint]);

  useEffect(() => {
    if (status !== 'ready') return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [section, status]);

  const index = useMemo(() => (payload ? indexProject(payload.project) : null), [payload]);
  const access = useMemo(
    () => createReaderAccess(payload?.locks ?? [], unlocked),
    [payload, unlocked],
  );
  const counts = useMemo(() => (index ? readerCounts(index, access) : null), [index, access]);

  const handleUnlock = useCallback(
    (codeId: string) => {
      setUnlocked((previous) => {
        if (previous.has(codeId)) return previous;
        const next = new Set(previous);
        next.add(codeId);
        saveReaderUnlocks(fingerprint, [...next]);
        return next;
      });
    },
    [fingerprint],
  );

  const handleReset = useCallback(() => {
    setUnlocked(new Set());
    saveReaderUnlocks(fingerprint, []);
  }, [fingerprint]);

  const openUnlock = useCallback(() => setUnlockOpen(true), []);

  const remainingCodes = payload ? payload.codes.filter((code) => !unlocked.has(code.id)).length : 0;
  const allUnlocked = payload ? !hasLockedTargets(payload.locks, access) : false;
  const codesComplete = remainingCodes === 0 || allUnlocked;

  const tabCount = (id: ReaderCategory): number | null => {
    if (!counts) return null;
    switch (id) {
      case 'overview':
        return null;
      case 'story':
        return counts.scene.visible;
      case 'characters':
        return counts.character.visible;
      case 'places':
        return counts.place.visible;
      case 'timeline':
        return counts.event.visible;
      case 'notes':
        return counts.note.visible;
    }
  };

  return (
    <div className={cx('reader-root', onExit && 'has-exit')}>
      <header className="reader-top">
        <div className="reader-top-inner">
          <div className="reader-brand">
            <ReaderMark />
            <span className="reader-brand-name">Trame</span>
            <span className="reader-badge">
              <Lock size={11} /> Lecture seule
            </span>
          </div>
          {payload && <span className="reader-top-project">{payload.project.title}</span>}
          <div className="reader-top-right">
            {payload && payload.codes.length > 0 && (
              <button
                type="button"
                className={cx('reader-unlock-btn', codesComplete && 'done')}
                onClick={openUnlock}
              >
                {codesComplete ? <CheckCircle2 size={15} /> : <KeyRound size={15} />}
                <span>{codesComplete ? 'Codes' : 'Déverrouiller'}</span>
                {remainingCodes > 0 && <span className="reader-unlock-badge">{remainingCodes}</span>}
              </button>
            )}
            {onExit && (
              <button
                type="button"
                className="reader-exit-btn"
                onClick={onExit}
                title="Quitter la lecture et revenir à Trame"
                aria-label="Quitter la lecture et revenir à Trame"
              >
                <X size={15} /> <span>Quitter</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {status === 'loading' && (
        <div className="reader-state" role="status">
          <LoaderCircle size={26} className="spin" />
          <p>Ouverture de la lecture…</p>
        </div>
      )}

      {status === 'error' && (
        <div className="reader-state" role="alert">
          <span className="reader-state-icon">
            <AlertTriangle size={26} />
          </span>
          <h1>Impossible d’ouvrir ce lien de lecture</h1>
          <p>{errorMessage}</p>
          <a className="btn btn-primary" href="./">
            Ouvrir Trame
          </a>
        </div>
      )}

      {status === 'ready' && payload && index && counts && (
        <>
          <nav className="reader-tabs" aria-label="Sections du projet">
            <div className="reader-tabs-row">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const locked = access.isCategoryLocked(tab.id);
                const count = tabCount(tab.id);
                const active = section === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    className={cx('reader-tab', active && 'active')}
                    onClick={() => setSection(tab.id)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon size={15} />
                    {tab.label}
                    {locked ? (
                      <Lock size={11} className="reader-tab-lock" aria-label="Section verrouillée" />
                    ) : (
                      count !== null && <span className="reader-tab-count">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          <main className="reader-main">
            {section === 'overview' && (
              <OverviewSection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
            {section === 'story' && (
              <StorySection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
            {section === 'characters' && (
              <CharactersSection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
            {section === 'places' && (
              <PlacesSection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
            {section === 'timeline' && (
              <TimelineSection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
            {section === 'notes' && (
              <NotesSection
                payload={payload}
                index={index}
                access={access}
                unlocked={unlocked}
                onUnlock={openUnlock}
                setSection={setSection}
              />
            )}
          </main>

          <footer className="reader-foot">
            <span>
              Projet partagé en lecture seule avec <strong>Trame</strong> — Atelier de roman.
            </span>
            {onExit ? (
              <button type="button" className="reader-foot-link" onClick={onExit}>
                Ouvrir Trame
              </button>
            ) : (
              <a href="./">Ouvrir Trame</a>
            )}
          </footer>

          {unlockOpen && (
            <UnlockDialog
              payload={payload}
              unlocked={unlocked}
              onUnlock={handleUnlock}
              onReset={handleReset}
              onClose={() => setUnlockOpen(false)}
            />
          )}
        </>
      )}
    </div>
  );
}
