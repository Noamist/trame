import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  GitBranch,
  LayoutDashboard,
  Map,
  NotebookPen,
  Plus,
  Share2,
  Upload,
  Users,
} from 'lucide-react';
import type { Page, Project } from '../types';
import { useApp } from '../store';
import { cx, getProgress } from '../lib/utils';
import { BookCover } from './BookCover';
import { ExportModal } from './ExportModal';
import { ProjectModal } from './ProjectModal';

const NAV_ITEMS: Array<{ id: Page; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'story', label: 'Trame narrative', icon: GitBranch },
  { id: 'characters', label: 'Personnages', icon: Users },
  { id: 'places', label: 'Lieux', icon: Map },
  { id: 'timeline', label: 'Chronologie', icon: CalendarDays },
  { id: 'notes', label: 'Carnet de notes', icon: NotebookPen },
];

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width={size} height={size} fill="none">
        <path
          d="M9.5 25.5C15 12 24 12 31 22"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="9.5" cy="26" r="4" fill="#F5EFE2" />
        <circle cx="31" cy="22.5" r="4" fill="#E9835A" />
        <circle cx="20.5" cy="12.5" r="3.4" fill="#F5EFE2" />
      </svg>
    </span>
  );
}

export function Sidebar() {
  const {
    projects,
    activeProject,
    activeProjectId,
    page,
    setPage,
    saveStatus,
    sidebarOpen,
    setSidebarOpen,
    connectProject,
    importProjectFile,
    openShare,
    notify,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectModal, setProjectModal] = useState<{ mode: 'create' | 'edit'; project?: Project } | null>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointer(event: MouseEvent) {
      if (switcherRef.current && !switcherRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const counts: Record<Page, number | null> = {
    overview: null,
    story: activeProject?.chapters.length ?? null,
    characters: activeProject?.characters.length ?? null,
    places: activeProject?.places.length ?? null,
    timeline: activeProject?.events.length ?? null,
    notes: activeProject?.notes.length ?? null,
  };
  const progress = activeProject ? getProgress(activeProject.chapters) : null;

  async function handleImport(file: File | undefined) {
    if (!file) return;
    try {
      await importProjectFile(file);
      setMenuOpen(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Impossible d’importer ce fichier.', 'error');
    }
  }

  return (
    <>
      <aside className={cx('sidebar', sidebarOpen && 'open')}>
        <div className="brand">
          <BrandMark size={38} />
          <div className="brand-text">
            <span className="brand-name">Trame</span>
            <span className="brand-sub">Atelier de roman</span>
          </div>
        </div>

        <div className="project-switcher" ref={switcherRef}>
          <button
            type="button"
            className={cx('project-trigger', menuOpen && 'open')}
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            {activeProject ? (
              <BookCover
                title={activeProject.title}
                genre={activeProject.genre}
                coverTheme={activeProject.coverTheme}
                coverImage={activeProject.coverImage}
                size="xs"
              />
            ) : (
              <span className="project-trigger-empty">
                <BookOpen size={18} />
              </span>
            )}
            <span className="project-trigger-text">
              <span className="project-trigger-label">Projet en cours</span>
              <strong>{activeProject?.title ?? 'Aucun projet'}</strong>
            </span>
            <ChevronDown size={16} className={cx('project-trigger-chevron', menuOpen && 'open')} />
          </button>

          {menuOpen && (
            <div className="project-menu" role="menu">
              <span className="project-menu-caption">Mes projets</span>
              <div className="project-menu-list">
                {projects.map((project) => {
                  const active = project.id === activeProjectId;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      role="menuitem"
                      className={cx('project-menu-item', active && 'active')}
                      onClick={() => {
                        connectProject(project.id);
                        setMenuOpen(false);
                      }}
                    >
                      <BookCover
                        title={project.title}
                        genre={project.genre}
                        coverTheme={project.coverTheme}
                        coverImage={project.coverImage}
                        size="xs"
                      />
                      <span className="project-menu-item-text">
                        <strong>{project.title}</strong>
                        <small>
                          {project.genre} · {project.chapters.length} scènes
                        </small>
                      </span>
                      {active && <Check size={16} className="project-menu-check" />}
                    </button>
                  );
                })}
                {projects.length === 0 && (
                  <p className="project-menu-empty">Aucun projet pour le moment. Créez le premier !</p>
                )}
              </div>
              <div className="project-menu-footer">
                <button
                  type="button"
                  onClick={() => {
                    setProjectModal({ mode: 'create' });
                    setMenuOpen(false);
                  }}
                >
                  <Plus size={15} /> Nouveau projet
                </button>
                {activeProject && (
                  <button
                    type="button"
                    onClick={() => {
                      setProjectModal({ mode: 'edit', project: activeProject });
                      setMenuOpen(false);
                    }}
                  >
                    <BookOpen size={15} /> Modifier
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {activeProject && progress && (
          <div className="sidebar-progress">
            <div className="sidebar-progress-top">
              <span>Avancement</span>
              <strong>{progress.percent}%</strong>
            </div>
            <div className="progress-track">
              <span style={{ width: `${progress.percent}%` }} />
            </div>
            <p>
              {progress.total === 0
                ? 'Aucune scène pour l’instant'
                : `${progress.done} scène${progress.done > 1 ? 's' : ''} terminée${progress.done > 1 ? 's' : ''} sur ${progress.total}`}
            </p>
          </div>
        )}

        <nav className="side-nav" aria-label="Navigation principale">
          <span className="side-label">Explorer</span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.id && Boolean(activeProject);
            return (
              <button
                key={item.id}
                type="button"
                className={cx('nav-item', active && 'active')}
                onClick={() => setPage(item.id)}
                disabled={!activeProject}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.9} />
                <span className="nav-item-label">{item.label}</span>
                {counts[item.id] !== null && <span className="nav-count">{counts[item.id]}</span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-quote">
          <span className="sidebar-quote-mark">“</span>
          <p>Une histoire se voit plus clair quand on la regarde en entier.</p>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-actions">
            <button type="button" onClick={() => openShare()} disabled={!activeProject} title="Partager le projet">
              <Share2 size={15} /> Partager
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              disabled={!activeProject}
              title="Exporter le projet ou une partie en JSON"
            >
              <Download size={15} /> Exporter
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} title="Importer un projet ou un fichier de lecture Trame">
              <Upload size={15} /> Importer
            </button>
          </div>
          <div className="sidebar-local">
            <span className={cx('save-dot', saveStatus)} />
            {saveStatus === 'error' ? 'Stockage local saturé' : 'Sauvegarde sur cet appareil'}
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            void handleImport(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </aside>

      {sidebarOpen && <button type="button" className="sidebar-scrim" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)} />}

      {projectModal && (
        <ProjectModal
          mode={projectModal.mode}
          project={projectModal.project}
          onClose={() => setProjectModal(null)}
        />
      )}

      {exportOpen && activeProject && <ExportModal onClose={() => setExportOpen(false)} />}
    </>
  );
}
