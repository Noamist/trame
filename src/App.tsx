import { lazy, Suspense, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Info,
  LoaderCircle,
  Menu,
  Plus,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type { Page } from './types';
import { AppProvider, useApp } from './store';
import { Sidebar, BrandMark } from './components/Sidebar';
import { BookCover } from './components/BookCover';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { ProjectModal } from './components/ProjectModal';
import { OverviewPage } from './pages/Overview';
import { StoryPage } from './pages/Story';
import { CharactersPage } from './pages/Characters';
import { PlacesPage } from './pages/Places';
import { TimelinePage } from './pages/Timeline';
import { NotesPage } from './pages/Notes';
import { cx } from './lib/utils';

// Le moteur d'images (canvas, ZIP, partage natif) n'est chargé qu'à l'ouverture de la modale.
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((module) => ({ default: module.ShareModal })),
);

// Le lecteur peut aussi s'ouvrir depuis un fichier de lecture importé.
const ReaderApp = lazy(() => import('./reader/ReaderApp'));

const PAGE_LABELS: Record<Page, string> = {
  overview: 'Vue d’ensemble',
  story: 'Trame narrative',
  characters: 'Personnages',
  places: 'Lieux',
  timeline: 'Chronologie',
  notes: 'Carnet de notes',
};

function WelcomeScreen() {
  const { importProjectFile, notify } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="welcome">
      <div className="welcome-copy">
        <span className="welcome-eyebrow">
          <BrandMark size={26} /> Trame · Atelier de roman
        </span>
        <h1>
          Votre histoire mérite
          <br />
          <em>une belle trame.</em>
        </h1>
        <p className="welcome-lead">
          Rassemblez enfin la structure de votre roman, ses personnages, sa chronologie et vos idées dans un seul
          atelier visuel, clair et vivant.
        </p>
        <div className="welcome-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => setModalOpen(true)}>
            <Plus size={18} /> Créer mon premier projet
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => fileRef.current?.click()}>
            <Upload size={17} /> Importer un projet
          </button>
        </div>
        <div className="welcome-features">
          <span>Tracez votre récit</span>
          <span>Reliez vos personnages</span>
          <span>Maîtrisez le temps</span>
          <span>Gardez vos idées</span>
        </div>
      </div>
      <div className="welcome-visual" aria-hidden="true">
        <div className="welcome-orbit orbit-one" />
        <div className="welcome-orbit orbit-two" />
        <div className="welcome-book welcome-book-back">
          <BookCover title="La Maison des Heures" genre="Roman littéraire" coverTheme="prune" size="md" />
        </div>
        <div className="welcome-book welcome-book-front">
          <BookCover title="Les Lanternes de Valmore" genre="Policier & mystère" coverTheme="nuit" size="md" />
        </div>
        <div className="welcome-book welcome-book-side">
          <BookCover title="Un Été à Rosaly" genre="Romance" coverTheme="aube" size="md" />
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            await importProjectFile(file);
          } catch (error) {
            notify(error instanceof Error ? error.message : 'Impossible d’importer ce fichier.', 'error');
          }
        }}
      />
      {modalOpen && <ProjectModal mode="create" onClose={() => setModalOpen(false)} />}
    </div>
  );
}

function Shell() {
  const {
    activeProject,
    page,
    saveStatus,
    sidebarOpen,
    setSidebarOpen,
    toast,
    dismissToast,
    pendingCreate,
    shareRequest,
    openShare,
    closeShare,
  } = useApp();

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn topbar-menu"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Ouvrir le menu"
            >
              <Menu size={20} />
            </button>
            <span className="topbar-project">{activeProject ? activeProject.title : 'Trame'}</span>
            {activeProject && (
              <>
                <ChevronRight size={14} className="topbar-sep" />
                <strong className="topbar-page">{PAGE_LABELS[page]}</strong>
              </>
            )}
          </div>
          <div className="topbar-right">
            {activeProject && (
              <button
                type="button"
                className="btn btn-soft btn-sm topbar-share"
                onClick={() => openShare()}
                title="Partager le projet"
                aria-label="Partager le projet"
              >
                <Share2 size={15} /> <span className="topbar-share-label">Partager</span>
              </button>
            )}
            <LanguageSwitcher />
            <div
              className={cx('save-indicator', saveStatus)}
              role="status"
              aria-live="polite"
              title={
                saveStatus === 'error'
                  ? 'Le stockage local du navigateur est plein.'
                  : 'Vos modifications sont enregistrées automatiquement sur cet appareil.'
              }
            >
              {saveStatus === 'saving' && <LoaderCircle size={15} className="spin" />}
              {saveStatus === 'saved' && <Check size={15} />}
              {saveStatus === 'error' && <AlertTriangle size={15} />}
              <span>
                {saveStatus === 'saving' ? 'Enregistrement…' : saveStatus === 'error' ? 'Stockage saturé' : 'Enregistré'}
              </span>
            </div>
          </div>
        </header>

        <main className="page-wrap">
          {saveStatus === 'error' && (
            <div className="storage-banner" role="alert">
              <AlertTriangle size={18} />
              <p>
                <strong>L’espace de stockage du navigateur est plein.</strong> Exportez votre projet pour le garder,
                puis retirez ou allégez quelques images.
              </p>
            </div>
          )}

          {!activeProject ? (
            <WelcomeScreen />
          ) : (
            <div className="page-enter" key={`${activeProject.id}-${page}`}>
              {page === 'overview' && <OverviewPage />}
              {page === 'story' && <StoryPage />}
              {page === 'characters' && <CharactersPage />}
              {page === 'places' && <PlacesPage />}
              {page === 'timeline' && <TimelinePage />}
              {page === 'notes' && <NotesPage />}
            </div>
          )}
        </main>
      </div>

      {toast && (
        <div className={cx('toast', toast.tone)} role="status" aria-live="polite">
          <span className="toast-icon">
            {toast.tone === 'success' && <CheckCircle2 size={17} />}
            {toast.tone === 'error' && <AlertTriangle size={17} />}
            {toast.tone === 'info' && <Info size={17} />}
          </span>
          <span className="toast-message">{toast.message}</span>
          <button type="button" className="toast-close" onClick={dismissToast} aria-label="Masquer la notification">
            <X size={15} />
          </button>
        </div>
      )}

      {shareRequest && activeProject && (
        <Suspense fallback={null}>
          <ShareModal
            key={shareRequest.nonce}
            project={activeProject}
            target={shareRequest.target}
            onClose={closeShare}
          />
        </Suspense>
      )}

      {pendingCreate === null ? null : <span className="sr-only" aria-live="polite" />}
    </div>
  );
}

function AppRoot() {
  const { readerDocument, readerRestoring, closeReaderDocument } = useApp();
  if (readerRestoring) {
    return (
      <div className="reader-state" role="status">
        <LoaderCircle size={26} className="spin" />
        <p>Ouverture de la lecture…</p>
      </div>
    );
  }
  if (!readerDocument) return <Shell />;
  return (
    <Suspense
      fallback={
        <div className="reader-state" role="status">
          <p>Ouverture de la lecture…</p>
        </div>
      }
    >
      <ReaderApp
        initialPayload={readerDocument.payload}
        initialFingerprint={readerDocument.fingerprint}
        onExit={closeReaderDocument}
      />
    </Suspense>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppRoot />
    </AppProvider>
  );
}
