import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Act, Chapter, CreateIntent, Page, Project, ProjectInput } from './types';
import type { ShareTarget } from './lib/share';
import { ACT_COLORS } from './lib/constants';
import { createDemoProject } from './lib/demo';
import {
  SCHEMA_VERSION,
  STORAGE_KEY,
  createPartialExportPayload,
  parseImportPayload,
  restoreWorkspace,
  serializeWorkspace,
} from './lib/migrations';
import {
  EXPORT_SECTION_META,
  EXPORT_SECTION_ORDER,
  type ExportSection,
} from './lib/exportSections';
import { createStoryMap, downloadJson, slugify, sortedChapters, uid } from './lib/utils';
import {
  fingerprintToken,
  isReaderFilePayload,
  parseReaderPayload,
  type ReaderDocument,
  type ReaderPayload,
} from './lib/reader';
import {
  clearReaderDocument,
  hasStoredReaderDocument,
  loadReaderDocument,
  storeReaderDocument,
} from './lib/readerDocument';
import {
  EMPTY_SECTION_IMPORT_RESULT,
  mergeSectionsIntoProject,
  type SectionImportResult,
  type SectionImportSelection,
  type SectionImportSource,
} from './lib/sectionImport';

type SaveStatus = 'saving' | 'saved' | 'error';
type ToastTone = 'success' | 'error' | 'info';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface ShareRequest {
  target: ShareTarget;
  nonce: number;
}

interface AppContextValue {
  projects: Project[];
  activeProject: Project | null;
  activeProjectId: string | null;
  page: Page;
  setPage: (page: Page) => void;
  saveStatus: SaveStatus;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  pendingCreate: CreateIntent;
  requestCreate: (intent: Exclude<CreateIntent, null>) => void;
  consumeCreate: () => void;
  toast: ToastState | null;
  notify: (message: string, tone?: ToastTone) => void;
  dismissToast: () => void;
  updateProject: (updater: (project: Project) => Project) => void;
  createProject: (input: ProjectInput) => string;
  updateProjectDetails: (id: string, patch: Partial<Pick<Project, 'title' | 'genre' | 'synopsis' | 'coverTheme' | 'coverImage'>>) => void;
  deleteProject: (id: string) => void;
  connectProject: (id: string) => void;
  /** Exporte tout le projet ou seulement les sections cochées. */
  exportProjectSections: (sections: ExportSection[]) => void;
  importProjectFile: (file: File) => Promise<void>;
  /** Ajoute au projet actif les éléments cochés d'un export Trame (fiches, trame, chronologie, notes). */
  importSections: (
    source: SectionImportSource,
    selection: SectionImportSelection,
    mapId?: string | null,
  ) => SectionImportResult;
  readerDocument: ReaderDocument | null;
  /** Vrai pendant la relecture du fichier de lecture conservé au démarrage. */
  readerRestoring: boolean;
  closeReaderDocument: () => void;
  shareRequest: ShareRequest | null;
  openShare: (target?: ShareTarget) => void;
  closeShare: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function defaultActs(): Act[] {
  return [
    { id: uid('acte'), title: 'Acte I — Les débuts', color: ACT_COLORS[0] },
    { id: uid('acte'), title: 'Acte II — Les épreuves', color: ACT_COLORS[1] },
    { id: uid('acte'), title: 'Acte III — La résolution', color: ACT_COLORS[2] },
  ];
}

interface LoadedState {
  projects: Project[];
  activeProjectId: string | null;
}

function loadInitialState(): LoadedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const restored = restoreWorkspace(JSON.parse(raw));
      if (restored) return restored;
    }
  } catch {
    // Corrupted storage falls through to a fresh demo workspace.
  }
  const demo = createDemoProject();
  return { projects: [demo], activeProjectId: demo.id };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(loadInitialState);
  const [projects, setProjects] = useState<Project[]>(initial.projects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initial.activeProjectId);
  const [page, setPageState] = useState<Page>('overview');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingCreate, setPendingCreate] = useState<CreateIntent>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [shareRequest, setShareRequest] = useState<ShareRequest | null>(null);
  const [readerDocument, setReaderDocument] = useState<ReaderDocument | null>(null);
  const [readerRestoring, setReaderRestoring] = useState(() => hasStoredReaderDocument());
  const toastTimer = useRef<number | null>(null);

  // Rouvre le fichier de lecture importé qui était ouvert avant le rechargement.
  useEffect(() => {
    if (!readerRestoring) return;
    let cancelled = false;
    loadReaderDocument()
      .then((stored) => {
        if (!cancelled && stored) setReaderDocument(stored);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReaderRestoring(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  useEffect(() => {
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeWorkspace(projects, activeProjectId)));
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [projects, activeProjectId]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const notify = useCallback((message: string, tone: ToastTone = 'success') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 4600 : 3000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const openShare = useCallback((target: ShareTarget = { type: 'project' }) => {
    setShareRequest({ target, nonce: Date.now() });
  }, []);

  const closeShare = useCallback(() => setShareRequest(null), []);

  const closeReaderDocument = useCallback(() => {
    setReaderDocument(null);
    void clearReaderDocument();
  }, []);

  const navigate = useCallback((next: Page) => {
    setPageState(next);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const requestCreate = useCallback(
    (intent: Exclude<CreateIntent, null>) => {
      setPendingCreate(intent);
      const target: Page =
        intent === 'chapter'
          ? 'story'
          : intent === 'character' || intent === 'relation'
            ? 'characters'
            : intent === 'place'
              ? 'places'
              : intent === 'event'
                ? 'timeline'
                : 'notes';
      navigate(target);
    },
    [navigate],
  );

  const consumeCreate = useCallback(() => setPendingCreate(null), []);

  const updateProject = useCallback(
    (updater: (project: Project) => Project) => {
      setProjects((prev) =>
        prev.map((project) =>
          project.id === activeProjectId ? { ...updater(project), updatedAt: Date.now() } : project,
        ),
      );
    },
    [activeProjectId],
  );

  const createProject = useCallback((input: ProjectInput): string => {
    const now = Date.now();
    const acts = defaultActs();
    const chapters: Chapter[] =
      input.template === 'canevas'
        ? [
            {
              id: uid('scene'),
              actId: acts[0].id,
              order: 1,
              title: 'Incident déclencheur',
              summary: 'Quel événement vient bouleverser la vie de votre personnage principal ?',
              status: 'idee',
              tension: 3,
              povId: '',
              characterIds: [],
              location: '',
              placeId: '',
              image: '',
              createdAt: now,
              updatedAt: now,
            },
            {
              id: uid('scene'),
              actId: acts[1].id,
              order: 2,
              title: 'Premier obstacle',
              summary: 'Qu’est-ce qui complique la situation et fait monter la tension ?',
              status: 'idee',
              tension: 3,
              povId: '',
              characterIds: [],
              location: '',
              placeId: '',
              image: '',
              createdAt: now,
              updatedAt: now,
            },
            {
              id: uid('scene'),
              actId: acts[2].id,
              order: 3,
              title: 'Climax',
              summary: 'Le moment où tout bascule et où le personnage doit faire un choix décisif.',
              status: 'idee',
              tension: 4,
              povId: '',
              characterIds: [],
              location: '',
              placeId: '',
              image: '',
              createdAt: now,
              updatedAt: now,
            },
          ]
        : [];
    const project: Project = {
      id: uid('projet'),
      schemaVersion: SCHEMA_VERSION,
      title: input.title.trim(),
      genre: input.genre,
      synopsis: input.synopsis.trim(),
      coverTheme: input.coverTheme,
      coverImage: input.coverImage,
      createdAt: now,
      updatedAt: now,
      acts,
      chapters,
      characters: [],
      places: [],
      maps: [createStoryMap()],
      placeLinks: [],
      relations: [],
      events: [],
      notes: [],
      graph: {},
    };
    setProjects((prev) => [...prev, project]);
    setActiveProjectId(project.id);
    setPageState('overview');
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
    return project.id;
  }, []);

  const updateProjectDetails = useCallback(
    (id: string, patch: Partial<Pick<Project, 'title' | 'genre' | 'synopsis' | 'coverTheme' | 'coverImage'>>) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)),
      );
    },
    [],
  );

  const deleteProject = useCallback(
    (id: string) => {
      const remaining = projects.filter((p) => p.id !== id);
      setProjects(remaining);
      if (activeProjectId === id) {
        setActiveProjectId(remaining[0]?.id ?? null);
        setPageState('overview');
      }
    },
    [projects, activeProjectId],
  );

  const connectProject = useCallback((id: string) => {
    setActiveProjectId(id);
    setPageState('overview');
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const exportProjectSections = useCallback(
    (sections: ExportSection[]) => {
      if (!activeProject) return;
      let payload;
      try {
        payload = createPartialExportPayload(activeProject, sections);
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Impossible d’exporter ce projet.', 'error');
        return;
      }
      const ordered = EXPORT_SECTION_ORDER.filter((section) => sections.includes(section));
      const full = ordered.length === EXPORT_SECTION_ORDER.length;
      const suffix = full ? '' : `-${ordered.map((section) => EXPORT_SECTION_META[section].fileSlug).join('-')}`;
      downloadJson(`trame-${slugify(activeProject.title)}${suffix}.json`, payload);
      if (full) {
        notify('Projet exporté en JSON.');
      } else {
        const labels = ordered.map((section) => EXPORT_SECTION_META[section].label.toLowerCase());
        notify(`Export JSON créé : ${labels.join(', ')}.`);
      }
    },
    [activeProject, notify],
  );

  const importProjectFile = useCallback(
    async (file: File) => {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('Ce fichier n’est pas un export Trame valide.');
      }
      if (isReaderFilePayload(parsed)) {
        // Fichier de lecture partagé : il s'ouvre en lecture seule, avec les images d'origine.
        let payload: ReaderPayload;
        try {
          payload = parseReaderPayload(parsed);
        } catch {
          throw new Error('Ce fichier de lecture ne contient pas de projet Trame lisible.');
        }
        const nextDocument: ReaderDocument = { payload, fingerprint: fingerprintToken(text) };
        // Conservé dans le navigateur pour rouvrir la lecture après un rechargement.
        await storeReaderDocument(nextDocument).catch(() => {});
        setReaderDocument(nextDocument);
        setSidebarOpen(false);
        return;
      }
      const outcome = parseImportPayload(parsed);
      const project = outcome.project;
      project.id = uid('projet');
      project.createdAt = Date.now();
      project.updatedAt = Date.now();
      setProjects((prev) => [...prev, project]);
      setActiveProjectId(project.id);
      setPageState('overview');
      setSidebarOpen(false);
      window.scrollTo({ top: 0 });
      if (outcome.migratedFrom !== null) {
        notify(`« ${project.title} » a été importé et mis à niveau depuis la version ${outcome.migratedFrom}.`);
      } else if (outcome.future) {
        notify(
          `« ${project.title} » a été importé : l’export venait d’une version plus récente (${outcome.sourceVersion}) et a été adapté.`,
          'info',
        );
      } else {
        notify(`« ${project.title} » a été importé.`);
      }
    },
    [notify],
  );

  const importSections = useCallback(
    (
      source: SectionImportSource,
      selection: SectionImportSelection,
      mapId: string | null = null,
    ): SectionImportResult => {
      if (!activeProject) return { ...EMPTY_SECTION_IMPORT_RESULT };
      const { project, result } = mergeSectionsIntoProject(activeProject, source, selection, mapId);
      if (
        result.charactersAdded > 0 ||
        result.placesAdded > 0 ||
        result.chaptersAdded > 0 ||
        result.eventsAdded > 0 ||
        result.notesAdded > 0
      ) {
        const updated = { ...project, updatedAt: Date.now() };
        setProjects((prev) => prev.map((item) => (item.id === activeProject.id ? updated : item)));
      }
      return result;
    },
    [activeProject],
  );

  const value: AppContextValue = {
    projects,
    activeProject,
    activeProjectId,
    page,
    setPage: navigate,
    saveStatus,
    sidebarOpen,
    setSidebarOpen,
    pendingCreate,
    requestCreate,
    consumeCreate,
    toast,
    notify,
    dismissToast,
    updateProject,
    createProject,
    updateProjectDetails,
    deleteProject,
    connectProject,
    exportProjectSections,
    importProjectFile,
    importSections,
    readerDocument,
    readerRestoring,
    closeReaderDocument,
    shareRequest,
    openShare,
    closeShare,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider.');
  return ctx;
}

export function sortChaptersByOrder(chapters: Chapter[]): Chapter[] {
  return sortedChapters(chapters);
}
