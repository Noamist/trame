import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileArchive,
  GitBranch,
  Image as ImageIcon,
  ImageDown,
  LoaderCircle,
  LockKeyhole,
  MapPin,
  NotebookPen,
  Share2,
  Users,
} from 'lucide-react';
import type { Project } from '../types';
import { useApp } from '../store';
import { Modal } from './ui';
import { ReaderSharePanel } from './ReaderSharePanel';
import { cx, slugify } from '../lib/utils';
import {
  SHARE_CARD_KINDS,
  buildShareItems,
  countSharePages,
  createZipBlob,
  downloadBlob,
  renderShareItem,
  shareItemsForTarget,
  type ShareCardKind,
  type ShareCategory,
  type ShareImage,
  type ShareItem,
  type ShareTarget,
} from '../lib/share';

const CATEGORY_ICONS: Record<ShareCategory, typeof BookOpen> = {
  overview: BookOpen,
  story: GitBranch,
  characters: Users,
  places: MapPin,
  timeline: CalendarDays,
  notes: NotebookPen,
};

interface ShareCapableNavigator {
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
}

interface FocusState {
  key: string;
  status: 'loading' | 'ready' | 'error';
  images: ShareImage[];
  urls: string[];
  error?: string;
}

interface ZippingState {
  done: number;
  total: number;
}

function ShareImagesPanel({ project, target, onClose }: { project: Project; target: ShareTarget; onClose: () => void }) {
  const { notify } = useApp();
  const items = useMemo(() => buildShareItems(project), [project]);
  const initial = useMemo(() => shareItemsForTarget(project, target), [project, target]);
  const pageCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) map.set(item.key, countSharePages(project, item));
    return map;
  }, [items, project]);
  const categoryItems = useMemo(() => items.filter((item) => item.group === 'category'), [items]);
  const cardItems = useMemo(() => items.filter((item) => item.group === 'card'), [items]);
  const kindCounts = useMemo(() => {
    const counts: Record<ShareCardKind, number> = { scene: 0, character: 0, place: 0, event: 0, note: 0 };
    for (const item of cardItems) if (item.cardKind) counts[item.cardKind] += 1;
    return counts;
  }, [cardItems]);

  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.selected));
  const [focusKey, setFocusKey] = useState(initial.focusKey);
  const [cardFilter, setCardFilter] = useState<ShareCardKind | 'all'>(initial.filter);
  const [page, setPage] = useState(0);
  const [retryTick, setRetryTick] = useState(0);
  const [zipping, setZipping] = useState<ZippingState | null>(null);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [focusState, setFocusState] = useState<FocusState>({ key: '', status: 'loading', images: [], urls: [] });

  const imagesCache = useRef(new Map<string, Promise<ShareImage[]>>());
  const readyImages = useRef(new Map<string, ShareImage[]>());
  const urlsCache = useRef(new Map<string, string[]>());
  const allUrls = useRef<string[]>([]);

  const focusItem = useMemo(
    () => items.find((item) => item.key === focusKey) ?? categoryItems[0],
    [items, focusKey, categoryItems],
  );
  const selectedItems = useMemo(() => items.filter((item) => selected.has(item.key)), [items, selected]);
  const totalImages = useMemo(
    () => selectedItems.reduce((sum, item) => sum + (pageCounts.get(item.key) ?? 1), 0),
    [selectedItems, pageCounts],
  );
  const checkedCards = cardItems.filter((item) => selected.has(item.key)).length;
  const visibleCards = cardFilter === 'all' ? cardItems : cardItems.filter((item) => item.cardKind === cardFilter);

  function getImages(item: ShareItem): Promise<ShareImage[]> {
    let promise = imagesCache.current.get(item.key);
    if (!promise) {
      promise = renderShareItem(project, item);
      imagesCache.current.set(item.key, promise);
      promise.catch(() => imagesCache.current.delete(item.key));
    }
    return promise;
  }

  function getUrls(itemKey: string, images: ShareImage[]): string[] {
    let urls = urlsCache.current.get(itemKey);
    if (!urls) {
      urls = images.map((image) => URL.createObjectURL(image.blob));
      urlsCache.current.set(itemKey, urls);
      allUrls.current.push(...urls);
    }
    return urls;
  }

  // Détection du partage natif de fichiers (surtout mobile).
  useEffect(() => {
    try {
      const nav = navigator as unknown as ShareCapableNavigator;
      if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return;
      const probe = new File([new Uint8Array([137, 80, 78, 71])], 'trame.png', { type: 'image/png' });
      setCanShareFiles(Boolean(nav.canShare({ files: [probe] })));
    } catch {
      setCanShareFiles(false);
    }
  }, []);

  // Génération (ou lecture du cache) de l'image affichée dans l'aperçu.
  const activeFocusKey = focusItem?.key ?? '';
  useEffect(() => {
    if (!focusItem) return;
    const item = focusItem;
    let cancelled = false;
    setPage(0);
    const ready = readyImages.current.get(item.key);
    const cachedUrls = urlsCache.current.get(item.key);
    if (ready && cachedUrls) {
      setFocusState({ key: item.key, status: 'ready', images: ready, urls: cachedUrls });
      return;
    }
    setFocusState({ key: item.key, status: 'loading', images: [], urls: [] });
    getImages(item)
      .then((images) => {
        if (cancelled) return;
        readyImages.current.set(item.key, images);
        const urls = getUrls(item.key, images);
        setFocusState({ key: item.key, status: 'ready', images, urls });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFocusState({
          key: item.key,
          status: 'error',
          images: [],
          urls: [],
          error: error instanceof Error ? error.message : 'Impossible de créer cette image.',
        });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFocusKey, project.updatedAt, retryTick]);

  // Libère les URL d'aperçu à la fermeture.
  useEffect(
    () => () => {
      for (const url of allUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  function toggleKey(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function selectCategories() {
    setSelected(new Set(categoryItems.map((item) => item.key)));
  }

  function selectAll() {
    setSelected(new Set(items.map((item) => item.key)));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  async function downloadFocused() {
    if (!focusItem || focusState.status !== 'ready' || focusState.images.length === 0) return;
    try {
      if (focusState.images.length === 1) {
        downloadBlob(focusState.images[0].blob, focusState.images[0].filename);
        notify(`Image téléchargée : ${focusState.images[0].filename}`, 'success');
        return;
      }
      const zip = await createZipBlob(focusState.images.map((image) => ({ name: image.filename, blob: image.blob })));
      const base = focusState.images[0].filename.replace(/-\d+-sur-\d+\.png$/, '');
      const filename = `${base}.zip`;
      downloadBlob(zip, filename);
      notify(`${focusState.images.length} images téléchargées dans ${filename}.`, 'success');
    } catch {
      notify('Impossible de télécharger cette image.', 'error');
    }
  }

  async function shareFocused() {
    if (!focusItem || focusState.status !== 'ready' || focusState.images.length === 0) return;
    const nav = navigator as unknown as ShareCapableNavigator;
    if (typeof nav.share !== 'function') return;
    try {
      const files = focusState.images.map((image) => new File([image.blob], image.filename, { type: 'image/png' }));
      await nav.share({ files, title: project.title, text: `${project.title} — ${focusItem.label}` });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      notify('Le partage natif n’a pas abouti. Téléchargez l’image à la place.', 'info');
    }
  }

  async function downloadSelection() {
    if (zipping || selectedItems.length === 0) return;
    const total = totalImages;
    setZipping({ done: 0, total });
    try {
      const files: Array<{ name: string; blob: Blob }> = [];
      let done = 0;
      for (const item of selectedItems) {
        const images = await getImages(item);
        for (const image of images) files.push({ name: image.filename, blob: image.blob });
        done += images.length;
        setZipping({ done, total });
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
      if (files.length === 1) {
        downloadBlob(files[0].blob, files[0].name);
        notify(`Image téléchargée : ${files[0].name}`, 'success');
      } else {
        const zip = await createZipBlob(files);
        const filename = `trame-${slugify(project.title)}-images.zip`;
        downloadBlob(zip, filename);
        notify(`${files.length} images téléchargées dans ${filename}.`, 'success');
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Impossible de créer le fichier ZIP.', 'error');
    } finally {
      setZipping(null);
    }
  }

  function renderRow(item: ShareItem) {
    const checked = selected.has(item.key);
    const focused = focusItem?.key === item.key;
    const pages = pageCounts.get(item.key) ?? 1;
    const Icon = item.group === 'category' ? CATEGORY_ICONS[item.category] : null;
    return (
      <li key={item.key}>
        <div className={cx('share-row', focused && 'focused', checked && 'checked')}>
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            className="share-row-check"
            onClick={() => toggleKey(item.key)}
            aria-label={`${checked ? 'Retirer' : 'Inclure'} ${item.label} ${checked ? 'de' : 'dans'} la sélection`}
          >
            {checked && <Check size={13} strokeWidth={3.2} />}
          </button>
          {Icon ? (
            <span className="share-row-icon" aria-hidden="true">
              <Icon size={15} />
            </span>
          ) : (
            <span className="share-row-icon card" aria-hidden="true">
              <span className="share-row-dot" style={{ background: item.accent }} />
            </span>
          )}
          <button
            type="button"
            className="share-row-main"
            onClick={() => setFocusKey(item.key)}
            aria-pressed={focused}
            title="Afficher l’aperçu de cette image"
          >
            <strong>{item.label}</strong>
            <small>
              {item.meta}
              {pages > 1 ? ` · ${pages} images` : ''}
            </small>
          </button>
          {focused && (
            <span className="share-row-eye" aria-hidden="true">
              <ImageIcon size={14} />
            </span>
          )}
        </div>
      </li>
    );
  }

  const safePage =
    focusState.status === 'ready' && focusState.urls.length > 0
      ? Math.min(page, focusState.urls.length - 1)
      : 0;
  const currentImage = focusState.status === 'ready' ? focusState.images[safePage] : undefined;

  const footer = (
    <>
      <div className="share-foot-count">
        <strong>
          {totalImages === 0
            ? 'Aucune image sélectionnée'
            : `${totalImages} image${totalImages > 1 ? 's' : ''} sélectionnée${totalImages > 1 ? 's' : ''}`}
        </strong>
        <small>
          {totalImages > 1
            ? 'Fichiers PNG 1200 × 1500 px, réunis dans une archive ZIP.'
            : 'Fichier PNG 1200 × 1500 px.'}
        </small>
      </div>
      <button type="button" className="btn btn-ghost" onClick={onClose} disabled={Boolean(zipping)}>
        Fermer
      </button>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => void downloadSelection()}
        disabled={selectedItems.length === 0 || Boolean(zipping)}
      >
        {zipping ? (
          <>
            <LoaderCircle size={16} className="spin" /> Création {zipping.done}/{zipping.total}…
          </>
        ) : totalImages > 1 ? (
          <>
            <FileArchive size={16} /> Télécharger la sélection ({totalImages})
          </>
        ) : (
          <>
            <ImageDown size={16} /> Télécharger l’image
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="share-panel">
      <div className="share-layout">
        <aside className="share-side">
          <div className="share-side-scroll">
            <div className="share-group-head">
              <span className="section-kicker">Par catégorie</span>
              <button type="button" className="text-link" onClick={selectCategories}>
                Toutes
              </button>
            </div>
            <ul className="share-list">{categoryItems.map(renderRow)}</ul>

            <div className="share-group-head">
              <span className="section-kicker">Par carte</span>
              <span className="share-group-count">
                {checkedCards} / {cardItems.length} sélectionnée{checkedCards > 1 ? 's' : ''}
              </span>
            </div>
            <div className="share-filters" role="group" aria-label="Filtrer les cartes par type">
              <button
                type="button"
                className={cx('share-filter', cardFilter === 'all' && 'active')}
                onClick={() => setCardFilter('all')}
                aria-pressed={cardFilter === 'all'}
              >
                Toutes <span>{cardItems.length}</span>
              </button>
              {SHARE_CARD_KINDS.map((kind) => (
                <button
                  key={kind.id}
                  type="button"
                  className={cx('share-filter', cardFilter === kind.id && 'active')}
                  onClick={() => setCardFilter(kind.id)}
                  aria-pressed={cardFilter === kind.id}
                >
                  {kind.plural} <span>{kindCounts[kind.id]}</span>
                </button>
              ))}
            </div>
            {visibleCards.length === 0 ? (
              <p className="share-empty">Aucune carte dans cette catégorie pour l’instant.</p>
            ) : (
              <ul className="share-list">{visibleCards.map(renderRow)}</ul>
            )}
          </div>
          <div className="share-side-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={selectAll}>
              Tout sélectionner
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearSelection} disabled={selected.size === 0}>
              Tout désélectionner
            </button>
          </div>
        </aside>

        <section className="share-preview" aria-live="polite" aria-busy={focusState.status === 'loading'}>
          <header className="share-preview-head">
            <div>
              <span className="section-kicker">{focusItem?.group === 'category' ? 'Catégorie' : 'Carte'}</span>
              <h3>{focusItem?.label ?? 'Aperçu'}</h3>
            </div>
            {focusState.status === 'ready' && focusState.images.length > 0 && (
              <span className="share-preview-meta">
                {focusState.images.length > 1
                  ? `${focusState.images.length} images · ${safePage + 1}/${focusState.images.length}`
                  : 'PNG · 1200 × 1500 px'}
              </span>
            )}
          </header>

          <div className="share-stage">
            {focusState.status === 'loading' && (
              <div className="share-loading">
                <LoaderCircle size={26} className="spin" />
                <span>Création de l’image…</span>
              </div>
            )}
            {focusState.status === 'error' && (
              <div className="share-error">
                <strong>Impossible de créer cette image.</strong>
                <span>{focusState.error}</span>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => setRetryTick((value) => value + 1)}>
                  Réessayer
                </button>
              </div>
            )}
            {focusState.status === 'ready' && focusState.urls.length > 0 && (
              <>
                <div className="share-stage-main">
                  <img
                    className="share-stage-img"
                    src={focusState.urls[safePage]}
                    alt={`${focusItem?.label ?? 'Image'} — aperçu ${safePage + 1}`}
                  />
                </div>
                {focusState.urls.length > 1 && (
                  <div className="share-pager">
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => setPage(Math.max(0, safePage - 1))}
                      disabled={safePage === 0}
                      aria-label="Image précédente"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <div className="share-thumbs">
                      {focusState.urls.map((url, index) => (
                        <button
                          key={url}
                          type="button"
                          className={cx('share-thumb', index === safePage && 'active')}
                          onClick={() => setPage(index)}
                          aria-label={`Voir l’image ${index + 1} sur ${focusState.urls.length}`}
                          aria-current={index === safePage ? 'true' : undefined}
                        >
                          <img src={url} alt="" />
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => setPage(Math.min(focusState.urls.length - 1, safePage + 1))}
                      disabled={safePage === focusState.urls.length - 1}
                      aria-label="Image suivante"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {focusState.status === 'ready' && currentImage && (
            <div className="share-preview-foot">
              <span className="share-filename" title={currentImage.filename}>
                {currentImage.filename}
              </span>
              <div className="share-preview-actions">
                {canShareFiles && (
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => void shareFocused()}>
                    <Share2 size={15} /> Partager…
                  </button>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void downloadFocused()}>
                  {focusState.images.length > 1 ? (
                    <>
                      <FileArchive size={15} /> Télécharger ces {focusState.images.length} images
                    </>
                  ) : (
                    <>
                      <ImageDown size={15} /> Télécharger l’image
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
      <div className="modal-foot">{footer}</div>
    </div>
  );
}

export function ShareModal({ project, target, onClose }: { project: Project; target: ShareTarget; onClose: () => void }) {
  const [mode, setMode] = useState<'images' | 'reader'>('images');
  const readerMode = mode === 'reader';
  return (
    <Modal
      title={readerMode ? 'Partager en lecture seule' : 'Partager en images'}
      subtitle={
        readerMode
          ? 'Un lien vers le site ou un fichier à importer qui affiche le projet sans modification, avec des contenus à débloquer par codes.'
          : 'Une image par catégorie et une image par carte, prêtes à publier ou à envoyer.'
      }
      icon={readerMode ? <LockKeyhole size={18} /> : <Share2 size={18} />}
      onClose={onClose}
      size="xl"
      className="share-modal"
    >
      <div className="share-tabs" role="tablist" aria-label="Mode de partage">
        <button
          type="button"
          role="tab"
          aria-selected={!readerMode}
          className={cx('share-tab', !readerMode && 'active')}
          onClick={() => setMode('images')}
        >
          <ImageIcon size={15} /> En images
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={readerMode}
          className={cx('share-tab', readerMode && 'active')}
          onClick={() => setMode('reader')}
        >
          <LockKeyhole size={15} /> Lecture seule <span className="share-tab-badge">Codes</span>
        </button>
      </div>
      {readerMode ? (
        <ReaderSharePanel project={project} onClose={onClose} />
      ) : (
        <ShareImagesPanel project={project} target={target} onClose={onClose} />
      )}
    </Modal>
  );
}
