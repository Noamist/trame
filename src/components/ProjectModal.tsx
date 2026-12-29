import { useState, type FormEvent } from 'react';
import { BookOpen, Check, Feather, Layers, Trash2 } from 'lucide-react';
import type { CoverTheme, Project, ProjectInput } from '../types';
import { COVER_THEMES, COVER_THEME_ORDER, GENRES } from '../lib/constants';
import { useApp } from '../store';
import { BookCover } from './BookCover';
import { ConfirmDialog, Field, ImagePicker, Modal } from './ui';
import { cx } from '../lib/utils';

interface ProjectModalProps {
  mode: 'create' | 'edit';
  project?: Project;
  onClose: () => void;
}

export function ProjectModal({ mode, project, onClose }: ProjectModalProps) {
  const { createProject, updateProjectDetails, deleteProject, notify } = useApp();
  const [title, setTitle] = useState(project?.title ?? '');
  const [genre, setGenre] = useState(project?.genre ?? GENRES[0]);
  const [synopsis, setSynopsis] = useState(project?.synopsis ?? '');
  const [coverTheme, setCoverTheme] = useState<CoverTheme>(project?.coverTheme ?? 'nuit');
  const [coverImage, setCoverImage] = useState(project?.coverImage ?? '');
  const [template, setTemplate] = useState<ProjectInput['template']>('canevas');
  const [titleError, setTitleError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError('Donnez un titre à votre projet, même provisoire.');
      return;
    }
    if (mode === 'create') {
      createProject({ title, genre, synopsis, coverTheme, coverImage, template });
      notify(`« ${title.trim()} » est prêt à être écrit.`);
    } else if (project) {
      updateProjectDetails(project.id, {
        title: title.trim(),
        genre,
        synopsis: synopsis.trim(),
        coverTheme,
        coverImage,
      });
      notify('Projet mis à jour.');
    }
    onClose();
  }

  const isEdit = mode === 'edit' && project;

  return (
    <>
      <Modal
        title={isEdit ? 'Modifier le projet' : 'Créer un nouveau projet'}
        subtitle={
          isEdit
            ? 'Ajustez la couverture et la présentation de votre roman.'
            : 'Quelques informations suffisent pour ouvrir votre atelier.'
        }
        icon={isEdit ? <BookOpen size={19} /> : <Feather size={19} />}
        onClose={onClose}
        size="xl"
        footer={
          <>
            {isEdit && (
              <button type="button" className="btn btn-danger-ghost" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={15} /> Supprimer le projet
              </button>
            )}
            <span className="modal-foot-spacer" />
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Annuler
            </button>
            <button type="submit" form="project-form" className="btn btn-primary">
              {isEdit ? <Check size={16} /> : null}
              {isEdit ? 'Enregistrer les modifications' : 'Créer le projet'}
            </button>
          </>
        }
      >
        <form id="project-form" className="project-form" onSubmit={handleSubmit} noValidate>
          <div className="project-form-grid">
            <div className="project-form-fields">
              <Field label="Titre du roman" required error={titleError}>
                <input
                  className={cx('input input-lg', titleError && 'has-error')}
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    if (titleError) setTitleError('');
                  }}
                  placeholder="Ex. Les Lanternes de Valmore"
                  data-autofocus
                  maxLength={90}
                />
              </Field>

              <div className="form-row">
                <Field label="Genre">
                  <select className="select" value={genre} onChange={(event) => setGenre(event.target.value)}>
                    {GENRES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <Field label="Synopsis" hint="Deux ou trois phrases pour garder le cap. Vous pourrez les modifier plus tard.">
                <textarea
                  className="textarea"
                  rows={4}
                  value={synopsis}
                  onChange={(event) => setSynopsis(event.target.value)}
                  placeholder="De quoi parle votre histoire ? Qui cherche quoi, et pourquoi maintenant ?"
                  maxLength={700}
                />
              </Field>

              <Field label="Ambiance de la couverture">
                <div className="theme-picker">
                  {COVER_THEME_ORDER.map((theme) => {
                    const palette = COVER_THEMES[theme];
                    const active = coverTheme === theme;
                    return (
                      <button
                        key={theme}
                        type="button"
                        className={cx('theme-option', active && 'active')}
                        onClick={() => setCoverTheme(theme)}
                        aria-pressed={active}
                        title={palette.label}
                      >
                        <span
                          className="theme-swatch"
                          style={{
                            background: `linear-gradient(160deg, ${palette.sky[0]} 0%, ${palette.sky[1]} 52%, ${palette.sky[2]} 100%)`,
                          }}
                        >
                          <i style={{ background: palette.orb }} />
                          <b style={{ background: palette.land }} />
                          {active && (
                            <em>
                              <Check size={13} />
                            </em>
                          )}
                        </span>
                        <span className="theme-name">{palette.label}</span>
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field
                label="Image de couverture"
                hint="Facultatif. L’image est redimensionnée automatiquement pour rester légère."
              >
                <ImagePicker value={coverImage} onChange={setCoverImage} compact />
              </Field>

              {!isEdit && (
                <Field label="Point de départ">
                  <div className="template-options">
                    <button
                      type="button"
                      className={cx('template-option', template === 'canevas' && 'active')}
                      onClick={() => setTemplate('canevas')}
                      aria-pressed={template === 'canevas'}
                    >
                      <span className="template-icon">
                        <Layers size={18} />
                      </span>
                      <span>
                        <strong>Canevas en 3 actes</strong>
                        <small>Trois actes et trois scènes de base à personnaliser.</small>
                      </span>
                      <span className="template-radio">{template === 'canevas' && <Check size={13} />}</span>
                    </button>
                    <button
                      type="button"
                      className={cx('template-option', template === 'vierge' && 'active')}
                      onClick={() => setTemplate('vierge')}
                      aria-pressed={template === 'vierge'}
                    >
                      <span className="template-icon">
                        <Feather size={18} />
                      </span>
                      <span>
                        <strong>Page blanche</strong>
                        <small>Un projet vierge pour composer votre propre structure.</small>
                      </span>
                      <span className="template-radio">{template === 'vierge' && <Check size={13} />}</span>
                    </button>
                  </div>
                </Field>
              )}
            </div>

            <aside className="project-preview">
              <span className="preview-label">Aperçu de la couverture</span>
              <div className="preview-stage">
                <BookCover
                  title={title.trim() || 'Votre titre'}
                  genre={genre}
                  coverTheme={coverTheme}
                  coverImage={coverImage}
                  size="lg"
                />
              </div>
              <p className="preview-caption">
                Le titre, le genre et l’ambiance s’appliquent immédiatement à votre atelier.
              </p>
              <div className="preview-note">
                <span className="preview-note-dot" />
                Tout est enregistré sur cet appareil, sans compte ni connexion.
              </div>
            </aside>
          </div>
        </form>
      </Modal>

      {isEdit && (
        <ConfirmDialog
          open={confirmDelete}
          title="Supprimer ce projet ?"
          message={
            <>
              <p>
                Le projet <strong>« {project.title} »</strong> et tout son contenu seront définitivement effacés de cet
                appareil.
              </p>
              <p className="confirm-hint">Pensez à l’exporter d’abord si vous voulez en garder une copie.</p>
            </>
          }
          confirmLabel="Supprimer définitivement"
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            deleteProject(project.id);
            notify('Projet supprimé.');
            onClose();
          }}
        />
      )}
    </>
  );
}
