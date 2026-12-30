import { useEffect, useId, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react';
import {
  Activity,
  Check,
  Clapperboard,
  GitBranch,
  GripVertical,
  LayoutGrid,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Act, Chapter, ChapterStatus } from '../types';
import { ACT_COLORS, STATUSES, STATUS_ORDER } from '../lib/constants';
import { useApp } from '../store';
import { cx, findPlaceByName, plural, sortedChapters, truncate, uid } from '../lib/utils';
import { TensionChart } from '../components/TensionChart';
import { SectionImportModal } from '../components/SectionImportModal';
import {
  Avatar,
  CharacterChips,
  ConfirmDialog,
  EmptyState,
  Field,
  ImagePicker,
  Modal,
  StatusPill,
  ViewToggle,
} from '../components/ui';

const TENSION_LABELS = ['', 'Calme', 'Doux', 'Relance', 'Fort', 'Pic'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

interface DropTarget {
  actId: string;
  chapterId?: string;
  position?: 'before' | 'after';
}

interface EditingState {
  chapter: Chapter | null;
  actId: string;
}

/* ------------------------------------------------------------------ */
/* Chapter modal                                                       */
/* ------------------------------------------------------------------ */

function ChapterModal({
  chapter,
  defaultActId,
  onClose,
}: {
  chapter: Chapter | null;
  defaultActId: string;
  onClose: () => void;
}) {
  const { activeProject, updateProject, notify } = useApp();
  if (!activeProject) return null;
  const { acts, characters, places } = activeProject;
  const existingChapters = activeProject.chapters;
  const formId = useId();
  const placeListId = useId();

  const [title, setTitle] = useState(chapter?.title ?? '');
  const [summary, setSummary] = useState(chapter?.summary ?? '');
  const [actId, setActId] = useState(chapter?.actId ?? defaultActId ?? acts[0]?.id ?? '');
  const [status, setStatus] = useState<ChapterStatus>(chapter?.status ?? 'idee');
  const [tension, setTension] = useState(chapter?.tension ?? 3);
  const [povId, setPovId] = useState(chapter?.povId ?? '');
  const [characterIds, setCharacterIds] = useState<string[]>(chapter?.characterIds ?? []);
  const [location, setLocation] = useState(chapter?.location ?? '');
  const [image, setImage] = useState(chapter?.image ?? '');
  const [titleError, setTitleError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  function toggleCharacter(id: string) {
    setCharacterIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError('Donnez un titre à cette scène.');
      return;
    }
    const now = Date.now();
    const data = {
      actId: acts.some((act) => act.id === actId) ? actId : acts[0].id,
      title: title.trim(),
      summary: summary.trim(),
      status,
      tension,
      povId: povId && characters.some((c) => c.id === povId) ? povId : '',
      characterIds: characterIds.filter((id) => characters.some((c) => c.id === id)),
      location: location.trim(),
      placeId: findPlaceByName(places, location)?.id ?? '',
      image,
      updatedAt: now,
    };
    if (chapter) {
      updateProject((project) => ({
        ...project,
        chapters: project.chapters.map((item) => (item.id === chapter.id ? { ...item, ...data } : item)),
      }));
      notify('Scène mise à jour.');
    } else {
      const nextOrder = Math.max(0, ...existingChapters.map((item) => item.order)) + 1;
      const newChapter: Chapter = {
        ...data,
        id: uid('scene'),
        order: nextOrder,
        createdAt: now,
      };
      updateProject((project) => ({ ...project, chapters: [...project.chapters, newChapter] }));
      notify('Scène ajoutée à la trame.');
    }
    onClose();
  }

  function handleDelete() {
    if (!chapter) return;
    updateProject((project) => ({
      ...project,
      chapters: project.chapters.filter((item) => item.id !== chapter.id),
    }));
    notify('Scène supprimée.');
    onClose();
  }

  return (
    <>
      <Modal
        title={chapter ? 'Modifier la scène' : 'Nouvelle scène'}
        subtitle={
          chapter
            ? 'Ajustez son contenu, son intensité et les personnages présents.'
            : 'Posez ce qui se passe, qui est là et quelle tension monte.'
        }
        icon={<Clapperboard size={19} />}
        onClose={onClose}
        size="lg"
        footer={
          <>
            {chapter && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {chapter ? 'Enregistrer la scène' : 'Ajouter la scène'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="Titre de la scène" required error={titleError}>
            <input
              className={cx('input input-lg', titleError && 'has-error')}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (titleError) setTitleError('');
              }}
              placeholder="Ex. La lanterne sans gardien"
              maxLength={120}
              data-autofocus
            />
          </Field>

          <Field label="Résumé" hint="Ce qui se passe, ce qui change, ce que le lecteur découvre.">
            <textarea
              className="textarea"
              rows={4}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              placeholder="Racontez la scène en quelques phrases…"
              maxLength={900}
            />
          </Field>

          <div className="form-row">
            <Field label="Acte">
              <select className="select" value={actId} onChange={(event) => setActId(event.target.value)}>
                {acts.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.title}
                  </option>
                ))}
              </select>
            </Field>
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
                onChange={(event) => setLocation(event.target.value)}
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
          </div>

          <div className="form-row">
            <Field label="Statut d’écriture">
              <div className="option-picker status-options">
                {STATUS_ORDER.map((item) => {
                  const meta = STATUSES[item];
                  const active = status === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      className={cx('option-pill', active && 'active')}
                      style={active ? { color: meta.color, background: meta.bg, borderColor: meta.color } : undefined}
                      onClick={() => setStatus(item)}
                      aria-pressed={active}
                    >
                      <i style={{ background: meta.color }} /> {meta.label}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>

          <Field label={`Intensité dramatique — ${tension}/5 · ${TENSION_LABELS[tension]}`}>
            <div className="tension-picker" role="group" aria-label="Intensité dramatique">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={cx('tension-choice', value <= tension && 'filled', value === tension && 'current')}
                  onClick={() => setTension(value)}
                  aria-pressed={value === tension}
                  aria-label={`Tension ${value} sur 5, ${TENSION_LABELS[value]}`}
                >
                  <strong>{value}</strong>
                  <small>{TENSION_LABELS[value]}</small>
                </button>
              ))}
            </div>
          </Field>

          <div className="form-row">
            <Field label="Point de vue" hint="Le personnage par qui le lecteur vit la scène.">
              <select className="select" value={povId} onChange={(event) => setPovId(event.target.value)}>
                <option value="">Non défini</option>
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Personnages présents">
            <CharacterChips
              characters={characters}
              selected={characterIds}
              onToggle={toggleCharacter}
              emptyText="Créez d’abord des personnages pour les rattacher à cette scène."
            />
          </Field>

          <Field label="Image d’ambiance" hint="Facultatif. Une image pour garder le ton visuel de la scène.">
            <ImagePicker value={image} onChange={setImage} compact maxSize={1000} />
          </Field>
        </form>
      </Modal>

      {chapter && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer cette scène ?"
          message={
            <>
              <p>
                La scène <strong>« {chapter.title} »</strong> sera retirée de votre trame. Les événements et notes qui
                y font référence seront simplement détachés.
              </p>
            </>
          }
          confirmLabel="Supprimer la scène"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Story page                                                          */
/* ------------------------------------------------------------------ */

export function StoryPage() {
  const { activeProject, updateProject, notify, pendingCreate, consumeCreate, openShare } = useApp();
  const [view, setView] = useState<'board' | 'curve'>('board');
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [editingActId, setEditingActId] = useState<string | null>(null);
  const [actDraft, setActDraft] = useState('');
  const [actToDelete, setActToDelete] = useState<Act | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (pendingCreate === 'chapter' && activeProject) {
      setEditing({ chapter: null, actId: activeProject.acts[0]?.id ?? '' });
      consumeCreate();
    }
  }, [pendingCreate, consumeCreate, activeProject]);

  if (!activeProject) return null;
  const { acts, chapters } = activeProject;
  const sorted = sortedChapters(chapters);

  function openNew(actId?: string) {
    setEditing({ chapter: null, actId: actId ?? acts[0]?.id ?? '' });
  }

  function startEditAct(act: Act) {
    setEditingActId(act.id);
    setActDraft(act.title);
  }

  function commitActRename() {
    if (!editingActId) return;
    const clean = actDraft.trim();
    if (clean) {
      const current = acts.find((act) => act.id === editingActId);
      if (current && current.title !== clean) {
        updateProject((project) => ({
          ...project,
          acts: project.acts.map((act) => (act.id === editingActId ? { ...act, title: clean } : act)),
        }));
      }
    }
    setEditingActId(null);
  }

  function addAct() {
    const title = `Acte ${ROMAN[acts.length] ?? acts.length + 1} — Nouvel acte`;
    const newAct: Act = {
      id: uid('acte'),
      title,
      color: ACT_COLORS[acts.length % ACT_COLORS.length],
    };
    updateProject((project) => ({ ...project, acts: [...project.acts, newAct] }));
    setEditingActId(newAct.id);
    setActDraft(title);
    notify('Nouvel acte ajouté.');
  }

  function deleteAct(act: Act) {
    if (acts.length <= 1) return;
    const remaining = acts.filter((item) => item.id !== act.id);
    const fallback = remaining[0];
    updateProject((project) => {
      const rest = project.acts.filter((item) => item.id !== act.id);
      const fallbackId = rest[0].id;
      const base = sortedChapters(project.chapters).map((chapter) =>
        chapter.actId === act.id ? { ...chapter, actId: fallbackId } : chapter,
      );
      const ordered = rest.flatMap((item) => base.filter((chapter) => chapter.actId === item.id));
      return {
        ...project,
        acts: rest,
        chapters: ordered.map((chapter, index) => ({ ...chapter, order: index + 1 })),
      };
    });
    notify(`Acte supprimé. Ses scènes ont rejoint « ${fallback.title} ».`, 'info');
  }

  function moveChapter(chapterId: string, target: DropTarget) {
    updateProject((project) => {
      const dragged = project.chapters.find((chapter) => chapter.id === chapterId);
      if (!dragged) return project;
      const groups = new Map<string, Chapter[]>();
      project.acts.forEach((act) => groups.set(act.id, []));
      sortedChapters(project.chapters).forEach((chapter) => {
        if (chapter.id === chapterId) return;
        const list = groups.get(chapter.actId) ?? groups.get(project.acts[0].id);
        if (list) list.push(chapter);
      });
      const targetActId = groups.has(target.actId) ? target.actId : project.acts[0].id;
      const list = groups.get(targetActId);
      if (!list) return project;
      const moved: Chapter = { ...dragged, actId: targetActId, updatedAt: Date.now() };
      if (target.chapterId) {
        const index = list.findIndex((chapter) => chapter.id === target.chapterId);
        if (index >= 0) {
          const insertAt = target.position === 'after' ? index + 1 : index;
          list.splice(insertAt, 0, moved);
        } else {
          list.push(moved);
        }
      } else {
        list.push(moved);
      }
      const ordered = project.acts.flatMap((act) => groups.get(act.id) ?? []);
      return {
        ...project,
        chapters: ordered.map((chapter, index) => ({ ...chapter, order: index + 1 })),
      };
    });
  }

  function handleDragStart(event: DragEvent<HTMLElement>, chapterId: string) {
    setDraggedId(chapterId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', chapterId);
  }

  function handleDragEnd() {
    setDraggedId(null);
    setDropTarget(null);
  }

  function handleColumnDragOver(event: DragEvent<HTMLElement>, actId: string) {
    if (!draggedId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropTarget?.actId !== actId || dropTarget.chapterId) {
      setDropTarget({ actId });
    }
  }

  function handleCardDragOver(event: DragEvent<HTMLElement>, chapter: Chapter) {
    if (!draggedId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    if (draggedId === chapter.id) {
      setDropTarget({ actId: chapter.actId, chapterId: chapter.id, position: 'before' });
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const position = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
    if (
      dropTarget?.chapterId !== chapter.id ||
      dropTarget?.actId !== chapter.actId ||
      dropTarget?.position !== position
    ) {
      setDropTarget({ actId: chapter.actId, chapterId: chapter.id, position });
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const id = draggedId || event.dataTransfer.getData('text/plain');
    const target = dropTarget;
    setDraggedId(null);
    setDropTarget(null);
    if (!id || !target) return;
    if (target.chapterId === id) return;
    moveChapter(id, target);
  }

  const peak = sorted.reduce<Chapter | null>(
    (best, chapter) => (!best || chapter.tension > best.tension ? chapter : best),
    null,
  );
  const low = sorted.reduce<Chapter | null>(
    (rest, chapter) => (!rest || chapter.tension < rest.tension ? chapter : rest),
    null,
  );
  const average = sorted.length ? sorted.reduce((sum, chapter) => sum + chapter.tension, 0) / sorted.length : 0;

  return (
    <div className="story-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Trame narrative</span>
          <h1>Le fil de votre histoire</h1>
          <p>Construisez vos actes, déplacez vos scènes et suivez la tension du récit.</p>
        </div>
        <div className="page-actions">
          <ViewToggle
            ariaLabel="Mode d’affichage de la trame"
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: 'Plateau', icon: LayoutGrid },
              { value: 'curve', label: 'Courbe narrative', icon: Activity },
            ]}
          />
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setImportOpen(true)}
            title="Importer des éléments depuis un export Trame"
          >
            <Upload size={16} /> Importer
          </button>
          <button type="button" className="btn btn-primary" onClick={() => openNew()}>
            <Plus size={17} /> Nouvelle scène
          </button>
        </div>
      </header>

      {sorted.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={GitBranch}
            title="Votre trame commence ici"
            text="Ajoutez une première scène : donnez-lui un titre, un résumé et une intensité. Vous pourrez ensuite la déplacer entre les actes, à la main."
            action={
              <>
                <button type="button" className="btn btn-primary" onClick={() => openNew()}>
                  <Plus size={16} /> Créer ma première scène
                </button>
                <button type="button" className="btn btn-ghost" onClick={addAct}>
                  <Plus size={16} /> Ajouter un acte
                </button>
              </>
            }
          />
        </div>
      ) : view === 'board' ? (
        <>
          <div className="story-toolbar">
            <p className="toolbar-hint">
              <GripVertical size={15} /> Glissez-déposez les scènes pour les réorganiser ou changer d’acte. Cliquez pour
              les modifier.
            </p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={addAct}>
              <Plus size={15} /> Ajouter un acte
            </button>
          </div>

          <div className="board-scroll">
            <div
              className={cx('board', acts.length === 1 && 'single')}
              style={{ gridTemplateColumns: `repeat(${acts.length}, minmax(300px, 1fr))` }}
            >
              {acts.map((act) => {
                const items = sorted.filter((chapter) => chapter.actId === act.id);
                const done = items.filter((chapter) => chapter.status === 'termine').length;
                const ratio = items.length ? (done / items.length) * 100 : 0;
                return (
                  <section
                    key={act.id}
                    className={cx(
                      'act-column',
                      draggedId && 'is-drop-zone',
                      dropTarget?.actId === act.id && !dropTarget.chapterId && 'column-over',
                    )}
                    style={{ '--act-color': act.color } as CSSProperties}
                    onDragOver={(event) => handleColumnDragOver(event, act.id)}
                    onDrop={handleDrop}
                    aria-label={act.title}
                  >
                    <header className="act-head">
                      {editingActId === act.id ? (
                        <input
                          className="act-title-input"
                          value={actDraft}
                          autoFocus
                          onChange={(event) => setActDraft(event.target.value)}
                          onBlur={commitActRename}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              commitActRename();
                            }
                            if (event.key === 'Escape') setEditingActId(null);
                          }}
                          aria-label="Nom de l’acte"
                          maxLength={70}
                        />
                      ) : (
                        <button
                          type="button"
                          className="act-title"
                          onClick={() => startEditAct(act)}
                          title="Cliquer pour renommer l’acte"
                        >
                          <span className="act-dot" />
                          <span>{act.title}</span>
                          <Pencil size={12} className="act-pencil" />
                        </button>
                      )}
                      <div className="act-tools">
                        <span className="act-count">{items.length}</span>
                        {acts.length > 1 && (
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm act-delete"
                            onClick={() => setActToDelete(act)}
                            aria-label={`Supprimer ${act.title}`}
                            title="Supprimer l’acte"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </header>
                    <div className="act-progress">
                      <span style={{ width: `${ratio}%`, background: act.color }} />
                    </div>

                    <div className="act-cards">
                      {items.map((chapter) => {
                        const chapterChars = chapter.characterIds
                          .map((id) => activeProject.characters.find((character) => character.id === id))
                          .filter(Boolean)
                          .slice(0, 3) as typeof activeProject.characters;
                        const extraChars = Math.max(0, chapter.characterIds.length - chapterChars.length);
                        const dropClass =
                          dropTarget?.chapterId === chapter.id && draggedId !== chapter.id
                            ? dropTarget.position === 'before'
                              ? 'drop-before'
                              : 'drop-after'
                            : '';
                        return (
                          <article
                            key={chapter.id}
                            className={cx(
                              'scene-card',
                              draggedId === chapter.id && 'is-dragging',
                              dropClass,
                            )}
                            style={{ '--act-color': act.color } as CSSProperties}
                            draggable
                            onDragStart={(event) => handleDragStart(event, chapter.id)}
                            onDragEnd={handleDragEnd}
                            onDragOver={(event) => handleCardDragOver(event, chapter)}
                            onClick={() => setEditing({ chapter, actId: chapter.actId })}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                setEditing({ chapter, actId: chapter.actId });
                              }
                            }}
                            tabIndex={0}
                            role="button"
                            aria-label={`Ouvrir la scène ${chapter.title}`}
                          >
                            <div className="scene-top">
                              <span className="scene-num">{String(chapter.order).padStart(2, '0')}</span>
                              <StatusPill status={chapter.status} />
                              <span className="scene-grip" aria-hidden="true">
                                <GripVertical size={16} />
                              </span>
                            </div>
                            <h4>{chapter.title}</h4>
                            <p className="scene-summary">{chapter.summary || 'Pas encore de résumé.'}</p>
                            {chapter.image && (
                              <div className="scene-thumb">
                                <img src={chapter.image} alt="" draggable={false} />
                              </div>
                            )}
                            <div className="scene-info-row">
                              {chapter.location && (
                                <span className="scene-location">
                                  <MapPin size={12} /> {truncate(chapter.location, 22)}
                                </span>
                              )}
                            </div>
                            <div className="scene-foot">
                              <div className="scene-avatars">
                                {chapterChars.map((character) => (
                                  <Avatar key={character.id} character={character} size={24} />
                                ))}
                                {extraChars > 0 && <span className="avatar-more">+{extraChars}</span>}
                                {chapterChars.length === 0 && <span className="scene-no-char">Sans personnage</span>}
                              </div>
                              <div className="scene-foot-right">
                                <div className="scene-tension" title={`Tension ${chapter.tension} sur 5`}>
                                  <span className="tension-bars" aria-hidden="true">
                                    {[1, 2, 3, 4, 5].map((value) => (
                                      <i
                                        key={value}
                                        className={value <= chapter.tension ? 'on' : ''}
                                        style={value <= chapter.tension ? { background: act.color } : undefined}
                                      />
                                    ))}
                                  </span>
                                  <strong>{chapter.tension}/5</strong>
                                </div>
                                <button
                                  type="button"
                                  className="icon-btn icon-btn-xs card-share-btn"
                                  onClick={(clickEvent) => {
                                    clickEvent.stopPropagation();
                                    openShare({ type: 'card', kind: 'scene', id: chapter.id });
                                  }}
                                  onKeyDown={(keyEvent) => keyEvent.stopPropagation()}
                                  aria-label={`Partager la scène ${chapter.title} en image`}
                                  title="Partager cette scène en image"
                                >
                                  <Share2 size={14} />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                      {items.length === 0 && (
                        <div className={cx('act-empty', dropTarget?.actId === act.id && !dropTarget.chapterId && 'drop-active')}>
                          <span>Déposez une scène ici</span>
                          <small>ou créez-en une nouvelle ci-dessous</small>
                        </div>
                      )}
                    </div>

                    <button type="button" className="act-add" onClick={() => openNew(act.id)}>
                      <Plus size={15} /> Ajouter une scène
                    </button>
                  </section>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <section className="panel curve-panel">
          <div className="card-head curve-head">
            <div>
              <span className="section-kicker">Intensité dramatique</span>
              <h2 className="section-title">La courbe narrative</h2>
              <p className="panel-sub">
                Chaque point est une scène. Survolez pour lire, cliquez pour ouvrir et ajuster la scène.
              </p>
            </div>
            <div className="curve-legend">
              {acts.map((act) => (
                <span key={act.id}>
                  <i style={{ background: act.color }} /> {truncate(act.title, 26)}
                </span>
              ))}
            </div>
          </div>

          <TensionChart
            chapters={sorted}
            acts={acts}
            onSelect={(chapterId) => {
              const chapter = sorted.find((item) => item.id === chapterId);
              if (chapter) setEditing({ chapter, actId: chapter.actId });
            }}
          />

          <div className="curve-stats">
            <div className="curve-stat">
              <span className="curve-stat-label">Pic de tension</span>
              <strong>{peak ? `${peak.tension}/5` : '—'}</strong>
              <small>{peak ? truncate(peak.title, 34) : 'Aucune scène'}</small>
            </div>
            <div className="curve-stat">
              <span className="curve-stat-label">Point de repos</span>
              <strong>{low ? `${low.tension}/5` : '—'}</strong>
              <small>{low ? truncate(low.title, 34) : 'Aucune scène'}</small>
            </div>
            <div className="curve-stat">
              <span className="curve-stat-label">Tension moyenne</span>
              <strong>{average.toFixed(1)}/5</strong>
              <small>{plural(sorted.length, 'scène')} analysée{sorted.length > 1 ? 's' : ''}</small>
            </div>
            <div className="curve-stat">
              <span className="curve-stat-label">Densité narrative</span>
              <strong>{acts.length} acte{acts.length > 1 ? 's' : ''}</strong>
              <small>{sorted.length} scène{sorted.length > 1 ? 's' : ''} au total</small>
            </div>
          </div>
        </section>
      )}

      {editing && (
        <ChapterModal
          chapter={editing.chapter}
          defaultActId={editing.actId}
          onClose={() => setEditing(null)}
        />
      )}

      {importOpen && <SectionImportModal initialKind="story" onClose={() => setImportOpen(false)} />}

      <ConfirmDialog
        open={actToDelete !== null}
        title="Supprimer cet acte ?"
        message={
          actToDelete ? (
            <p>
              L’acte <strong>« {actToDelete.title} »</strong> sera supprimé. Ses{' '}
              {plural(chapters.filter((chapter) => chapter.actId === actToDelete.id).length, 'scène')} seront déplacées
              dans votre premier acte.
            </p>
          ) : null
        }
        confirmLabel="Supprimer l’acte"
        onClose={() => setActToDelete(null)}
        onConfirm={() => {
          if (actToDelete) deleteAct(actToDelete);
        }}
      />
    </div>
  );
}
