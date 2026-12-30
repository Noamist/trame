import { useEffect, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import type { Note, NoteCategory, NoteColor } from '../types';
import {
  NOTE_CATEGORIES,
  NOTE_COLORS,
  NOTE_COLOR_ORDER,
} from '../lib/constants';
import { useApp } from '../store';
import { SectionImportModal } from '../components/SectionImportModal';
import {
  countWords,
  cx,
  plural,
  relativeTime,
  sortedChapters,
  truncate,
  uid,
} from '../lib/utils';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
} from '../components/ui';

const CATEGORY_ORDER: NoteCategory[] = ['idee', 'recherche', 'personnage', 'intrigue', 'ambiance', 'autre'];

function linkedSelectValue(note: Note | null): string {
  if (!note || !note.linkedType || !note.linkedId) return '';
  return `${note.linkedType}:${note.linkedId}`;
}

/* ------------------------------------------------------------------ */
/* Note modal                                                          */
/* ------------------------------------------------------------------ */

function NoteModal({ note, onClose }: { note: Note | null; onClose: () => void }) {
  const { activeProject, updateProject, notify } = useApp();
  const formId = 'note-form';
  const notes = activeProject?.notes ?? [];
  const characters = activeProject?.characters ?? [];
  const chapters = sortedChapters(activeProject?.chapters ?? []);

  const [title, setTitle] = useState(note?.title ?? '');
  const [content, setContent] = useState(note?.content ?? '');
  const [category, setCategory] = useState<NoteCategory>(note?.category ?? 'idee');
  const [color, setColor] = useState<NoteColor>(
    note?.color ?? NOTE_COLOR_ORDER[notes.length % NOTE_COLOR_ORDER.length],
  );
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [linkValue, setLinkValue] = useState(linkedSelectValue(note));
  const [titleError, setTitleError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!activeProject) return null;

  function handleLinkChange(value: string) {
    if (!value) {
      setLinkValue('');
      return;
    }
    const separator = value.indexOf(':');
    const kind = value.slice(0, separator);
    const id = value.slice(separator + 1);
    const exists =
      (kind === 'chapter' && chapters.some((chapter) => chapter.id === id)) ||
      (kind === 'character' && characters.some((character) => character.id === id));
    setLinkValue(exists ? value : '');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError('Donnez un titre à cette note, même un simple mot-clé.');
      return;
    }
    const now = Date.now();
    const separator = linkValue.indexOf(':');
    const linkedType: Note['linkedType'] =
      separator > 0 ? (linkValue.slice(0, separator) as 'chapter' | 'character') : '';
    const linkedId = separator > 0 ? linkValue.slice(separator + 1) : '';
    const data = {
      title: title.trim(),
      content: content.trim(),
      category,
      color,
      pinned,
      linkedType,
      linkedId,
      updatedAt: now,
    };
    if (note) {
      updateProject((project) => ({
        ...project,
        notes: project.notes.map((item) => (item.id === note.id ? { ...item, ...data } : item)),
      }));
      notify('Note mise à jour.');
    } else {
      const newNote: Note = {
        ...data,
        id: uid('note'),
        createdAt: now,
      };
      updateProject((project) => ({ ...project, notes: [newNote, ...project.notes] }));
      notify('Note ajoutée au carnet.');
    }
    onClose();
  }

  function handleDelete() {
    if (!note) return;
    updateProject((project) => ({
      ...project,
      notes: project.notes.filter((item) => item.id !== note.id),
    }));
    notify('Note supprimée.');
    onClose();
  }

  const words = countWords(content);

  return (
    <>
      <Modal
        title={note ? 'Modifier la note' : 'Nouvelle note'}
        subtitle={
          note
            ? 'Relisez, complétez ou rattachez cette note à votre histoire.'
            : 'Capturez une idée, une recherche, une scène ou une phrase avant qu’elle ne s’envole.'
        }
        icon={<NotebookPen size={19} />}
        onClose={onClose}
        size="lg"
        footer={
          <>
            {note && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form={formId} className="btn btn-primary">
              <Check size={16} /> {note ? 'Enregistrer la note' : 'Ajouter la note'}
            </button>
          </>
        }
      >
        <form id={formId} className="form-stack" onSubmit={handleSubmit} noValidate>
          <Field label="Titre de la note" required error={titleError}>
            <input
              className={cx('input input-lg', titleError && 'has-error')}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (titleError) setTitleError('');
              }}
              placeholder="Ex. Ambiance de Valmore"
              maxLength={100}
              data-autofocus
            />
          </Field>

          <Field label="Catégorie">
            <div className="filter-chips note-cat-chips">
              {CATEGORY_ORDER.map((key) => {
                const meta = NOTE_CATEGORIES[key];
                const active = category === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('filter-chip', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setCategory(key)}
                    aria-pressed={active}
                  >
                    <i style={{ background: meta.color }} /> {meta.label}
                  </button>
                );
              })}
            </div>
          </Field>

          <div className="note-options-row">
            <Field label="Couleur du papier">
              <div className="note-color-picker">
                {NOTE_COLOR_ORDER.map((key) => {
                  const palette = NOTE_COLORS[key];
                  const active = color === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={cx('note-color-swatch', active && 'active')}
                      style={{
                        background: palette.bg,
                        borderColor: active ? palette.accent : palette.border,
                      }}
                      onClick={() => setColor(key)}
                      title={palette.label}
                      aria-label={`Papier ${palette.label}`}
                      aria-pressed={active}
                    >
                      {active && <Check size={14} style={{ color: palette.accent }} />}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Mise en avant">
              <button
                type="button"
                className={cx('pin-toggle', pinned && 'active')}
                onClick={() => setPinned((value) => !value)}
                aria-pressed={pinned}
              >
                {pinned ? <PinOff size={15} /> : <Pin size={15} />}
                {pinned ? 'Épinglée en haut du carnet' : 'Épingler cette note'}
              </button>
            </Field>
          </div>

          <Field label="Contenu" hint={`${words} mot${words > 1 ? 's' : ''}`}>
            <textarea
              className="textarea note-textarea"
              rows={11}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder="Écrivez librement : idées, descriptions, questions à trancher, répliques…"
            />
          </Field>

          <Field label="Associer à un élément du récit" hint="Facultatif. La note affichera un raccourci vers cet élément.">
            <select className="select" value={linkValue} onChange={(event) => handleLinkChange(event.target.value)}>
              <option value="">Aucune association</option>
              {chapters.length > 0 && (
                <optgroup label="Chapitres">
                  {chapters.map((chapter) => (
                    <option key={chapter.id} value={`chapter:${chapter.id}`}>
                      {String(chapter.order).padStart(2, '0')} · {chapter.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {characters.length > 0 && (
                <optgroup label="Personnages">
                  {characters.map((character) => (
                    <option key={character.id} value={`character:${character.id}`}>
                      {character.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Field>
        </form>
      </Modal>

      {note && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer cette note ?"
          message={
            <p>
              La note <strong>« {note.title} »</strong> sera définitivement retirée de votre carnet.
            </p>
          }
          confirmLabel="Supprimer la note"
          onClose={() => setConfirmDelete(false)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Notes page                                                          */
/* ------------------------------------------------------------------ */

export function NotesPage() {
  const { activeProject, updateProject, notify, pendingCreate, consumeCreate, openShare } = useApp();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<NoteCategory | 'all'>('all');
  const [noteModal, setNoteModal] = useState<{ note: Note | null } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (pendingCreate === 'note' && activeProject) {
      setNoteModal({ note: null });
      consumeCreate();
    }
  }, [pendingCreate, consumeCreate, activeProject]);

  if (!activeProject) return null;

  const { notes, chapters, characters } = activeProject;
  const pinnedCount = notes.filter((note) => note.pinned).length;
  const query = search.trim().toLowerCase();

  const filtered = notes
    .filter((note) => {
      if (categoryFilter !== 'all' && note.category !== categoryFilter) return false;
      if (!query) return true;
      return `${note.title} ${note.content} ${NOTE_CATEGORIES[note.category].label}`
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  const pinned = filtered.filter((note) => note.pinned);
  const unpinned = filtered.filter((note) => !note.pinned);
  const hasFilters = Boolean(query) || categoryFilter !== 'all';

  function resetFilters() {
    setSearch('');
    setCategoryFilter('all');
  }

  function togglePin(note: Note) {
    updateProject((project) => ({
      ...project,
      notes: project.notes.map((item) =>
        item.id === note.id ? { ...item, pinned: !item.pinned } : item,
      ),
    }));
    notify(note.pinned ? 'Note retirée des épinglées.' : 'Note épinglée en haut du carnet.', 'info');
  }

  function linkedLabel(note: Note): { icon: typeof BookOpen; text: string } | null {
    if (note.linkedType === 'chapter') {
      const chapter = chapters.find((item) => item.id === note.linkedId);
      if (chapter) {
        return {
          icon: BookOpen,
          text: `${String(chapter.order).padStart(2, '0')} · ${truncate(chapter.title, 26)}`,
        };
      }
    }
    if (note.linkedType === 'character') {
      const character = characters.find((item) => item.id === note.linkedId);
      if (character) {
        return { icon: Users, text: character.name };
      }
    }
    return null;
  }

  function renderNoteCard(note: Note) {
    const category = NOTE_CATEGORIES[note.category];
    const link = linkedLabel(note);
    const LinkIcon = link?.icon;
    return (
      <article
        key={note.id}
        className="note-card"
        data-color={note.color}
        onClick={() => setNoteModal({ note })}
      >
        <header className="note-top">
          <span className="note-category" style={{ color: category.color }}>
            <i style={{ background: category.color }} /> {category.label}
          </span>
          <div className="note-top-actions">
            <button
              type="button"
              className="note-pin-btn note-share-btn"
              onClick={(clickEvent) => {
                clickEvent.stopPropagation();
                openShare({ type: 'card', kind: 'note', id: note.id });
              }}
              aria-label={`Partager la note ${note.title} en image`}
              title="Partager cette note en image"
            >
              <Share2 size={14} />
            </button>
            <button
              type="button"
              className={cx('note-pin-btn', note.pinned && 'active')}
              onClick={(event) => {
                event.stopPropagation();
                togglePin(note);
              }}
              aria-label={note.pinned ? `Désépingler la note ${note.title}` : `Épingler la note ${note.title}`}
              title={note.pinned ? 'Désépingler' : 'Épingler'}
            >
              {note.pinned ? <PinOff size={15} /> : <Pin size={15} />}
            </button>
          </div>
        </header>
        <h3>{note.title}</h3>
        <p className={cx('note-content', !note.content && 'empty')}>
          {note.content || 'Note vide. Cliquez pour commencer à écrire.'}
        </p>
        <footer className="note-foot">
          <div className="note-foot-meta">
            {link && LinkIcon && (
              <span className="note-link-chip">
                <LinkIcon size={12} /> {link.text}
              </span>
            )}
            <span className="note-time">{relativeTime(note.updatedAt)}</span>
          </div>
          <button
            type="button"
            className="note-open-btn"
            onClick={(event) => {
              event.stopPropagation();
              setNoteModal({ note });
            }}
            aria-label={`Ouvrir la note ${note.title}`}
          >
            <Pencil size={13} /> Ouvrir
          </button>
        </footer>
      </article>
    );
  }

  return (
    <div className="notes-page">
      <header className="page-head">
        <div className="page-head-text">
          <span className="eyebrow">Carnet de notes</span>
          <h1>Vos idées, en lieu sûr</h1>
          <p>Rassemblez vos recherches, vos intuitions et les phrases qui ne doivent pas s’échapper.</p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setImportOpen(true)}
            title="Importer des éléments depuis un export Trame"
          >
            <Upload size={16} /> Importer
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setNoteModal({ note: null })}>
            <Plus size={17} /> Nouvelle note
          </button>
        </div>
      </header>

      {notes.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={NotebookPen}
            title="Votre carnet vous tend les bras"
            text="Notez une idée de départ, une ambiance, un détail de recherche ou une réplique. Classez ensuite vos notes par catégorie, épinglez les plus importantes et rattachez-les à un chapitre ou à un personnage."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setNoteModal({ note: null })}>
                <Plus size={16} /> Écrire une première note
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="notes-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher dans le carnet…"
                aria-label="Rechercher dans les notes"
              />
            </div>
            <div className="filter-chips" role="group" aria-label="Filtrer les notes par catégorie">
              <button
                type="button"
                className={cx('filter-chip', categoryFilter === 'all' && 'active')}
                onClick={() => setCategoryFilter('all')}
              >
                Toutes <span>{notes.length}</span>
              </button>
              {CATEGORY_ORDER.filter((key) => notes.some((note) => note.category === key)).map((key) => {
                const meta = NOTE_CATEGORIES[key];
                const count = notes.filter((note) => note.category === key).length;
                const active = categoryFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx('filter-chip', active && 'active')}
                    style={active ? { borderColor: meta.color, background: meta.bg, color: meta.color } : undefined}
                    onClick={() => setCategoryFilter(key)}
                  >
                    <i style={{ background: meta.color }} /> {meta.label} <span>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="notes-summary">
            <span>
              {hasFilters
                ? `${filtered.length} note${filtered.length > 1 ? 's' : ''} sur ${notes.length}`
                : `${plural(notes.length, 'note')} · ${pinnedCount} épinglée${pinnedCount > 1 ? 's' : ''}`}
            </span>
            {hasFilters && (
              <button type="button" className="text-link" onClick={resetFilters}>
                Réinitialiser les filtres
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="panel">
              <EmptyState
                compact
                icon={Search}
                title="Aucune note trouvée"
                text="Essayez un autre mot-clé ou une autre catégorie."
                action={
                  <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </button>
                }
              />
            </div>
          ) : (
            <>
              {pinned.length > 0 && (
                <section className="notes-section">
                  <div className="notes-section-head">
                    <h2>
                      <Pin size={15} /> Épinglées
                    </h2>
                    <span>{pinned.length}</span>
                  </div>
                  <div className="notes-columns">{pinned.map(renderNoteCard)}</div>
                </section>
              )}

              <section className="notes-section">
                {pinned.length > 0 && (
                  <div className="notes-section-head">
                    <h2>{hasFilters ? 'Autres résultats' : 'Toutes les notes'}</h2>
                    <span>{unpinned.length}</span>
                  </div>
                )}
                {(unpinned.length > 0 || pinned.length === 0) && (
                  <div className="notes-columns">
                    {unpinned.map(renderNoteCard)}
                    {!hasFilters && (
                      <button
                        type="button"
                        className="note-add-card"
                        onClick={() => setNoteModal({ note: null })}
                      >
                        <span>
                          <Plus size={20} />
                        </span>
                        <strong>Nouvelle note</strong>
                        <small>Idée, recherche, scène, ambiance…</small>
                      </button>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {noteModal && <NoteModal note={noteModal.note} onClose={() => setNoteModal(null)} />}

      {importOpen && <SectionImportModal initialKind="notes" onClose={() => setImportOpen(false)} />}
    </div>
  );
}
