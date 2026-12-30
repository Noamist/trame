import { Fragment, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileDown,
  FileJson,
  GitBranch,
  KeyRound,
  Link2,
  LoaderCircle,
  MapPin,
  NotebookPen,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Project } from '../types';
import { useApp } from '../store';
import {
  EVENT_TYPES,
  NOTE_CATEGORIES,
  NOTE_COLORS,
  PLACE_TYPES,
  ROLES,
  STATUSES,
} from '../lib/constants';
import { cx, formatShortEventDate, plural, uid } from '../lib/utils';
import {
  READER_CATEGORIES,
  READER_FIELDS,
  READER_LINK_MAX_LENGTH,
  READER_LINK_TARGET_LENGTH,
  READER_LINK_TARGET_MARGIN,
  READER_LINK_WARN_LENGTH,
  buildReaderUrl,
  createReaderPayload,
  embeddedImageCount,
  embeddedImageSize,
  encodeReaderPayload,
  finalizeReaderConfig,
  generateReaderCode,
  indexProject,
  loadReaderShareConfig,
  normalizeReaderCode,
  readerFileName,
  saveReaderShareConfig,
  stripEmbeddedImages,
  targetKey,
  type ProjectIndex,
  type ReaderCategory,
  type ReaderCode,
  type ReaderFieldKind,
  type ReaderLock,
  type ReaderShareConfig,
  type ReaderTarget,
} from '../lib/reader';
import {
  READER_IMAGE_MIN_BUDGET,
  optimizeReaderProject,
  type ReaderImageOptimization,
} from '../lib/readerImages';
import { downloadBlob } from '../lib/share';

const CATEGORY_ICONS: Record<ReaderCategory, LucideIcon> = {
  overview: BookOpen,
  story: GitBranch,
  characters: Users,
  places: MapPin,
  timeline: CalendarDays,
  notes: NotebookPen,
};

const CATEGORY_ACCENTS: Record<ReaderCategory, string> = {
  overview: '#C55532',
  story: '#C4512F',
  characters: '#2E6658',
  places: '#3B6488',
  timeline: '#B17D26',
  notes: '#6C4472',
};

interface LockFieldItem {
  target: ReaderTarget;
  label: string;
}

interface LockCardItem {
  key: string;
  target: ReaderTarget;
  label: string;
  meta: string;
  accent: string;
  fields: LockFieldItem[];
}

interface LockGroup {
  id: ReaderCategory;
  label: string;
  meta: string;
  accent: string;
  icon: LucideIcon;
  fields: LockFieldItem[];
  cards: LockCardItem[];
}

function fieldTarget(kind: ReaderFieldKind, id: string, field: string): ReaderTarget {
  return { type: 'field', kind, id, field };
}

function collectFields(
  kind: ReaderFieldKind,
  id: string,
  values: Record<string, string>,
): LockFieldItem[] {
  return READER_FIELDS[kind]
    .filter((definition) => (values[definition.field] ?? '').trim().length > 0)
    .map((definition) => ({ target: fieldTarget(kind, id, definition.field), label: definition.label }));
}

function buildLockGroups(project: Project, index: ProjectIndex): LockGroup[] {
  const groups: LockGroup[] = [];
  for (const category of READER_CATEGORIES) {
    const base: LockGroup = {
      id: category.id,
      label: category.label,
      meta: '',
      accent: CATEGORY_ACCENTS[category.id],
      icon: CATEGORY_ICONS[category.id],
      fields: [],
      cards: [],
    };
    switch (category.id) {
      case 'overview':
        base.meta = 'Synopsis et vue d’ensemble';
        base.fields = collectFields('project', 'project', { synopsis: project.synopsis });
        break;
      case 'story':
        base.meta = `${plural(index.chapters.length, 'scène')} · ${plural(project.acts.length, 'acte')}`;
        base.cards = index.chapters.map((chapter) => {
          const act = index.actById.get(chapter.actId);
          return {
            key: targetKey({ type: 'card', kind: 'scene', id: chapter.id }),
            target: { type: 'card', kind: 'scene', id: chapter.id },
            label: `Scène ${String(chapter.order).padStart(2, '0')} · ${chapter.title}`,
            meta: STATUSES[chapter.status].label,
            accent: act?.color ?? '#C4512F',
            fields: collectFields('scene', chapter.id, { summary: chapter.summary }),
          };
        });
        break;
      case 'characters':
        base.meta = `${plural(index.characters.length, 'personnage')} · ${plural(project.relations.length, 'lien')}`;
        base.cards = index.characters.map((character) => ({
          key: targetKey({ type: 'card', kind: 'character', id: character.id }),
          target: { type: 'card', kind: 'character', id: character.id },
          label: character.name,
          meta: ROLES[character.role].label,
          accent: character.color || ROLES[character.role].color,
          fields: collectFields('character', character.id, {
            description: character.description,
            motivation: character.motivation,
            secret: character.secret,
            arc: character.arc,
          }),
        }));
        break;
      case 'places':
        base.meta = `${plural(index.places.length, 'lieu', 'lieux')}${
          project.maps.length > 1 ? ` · ${plural(project.maps.length, 'carte', 'cartes')}` : ''
        }`;
        base.cards = index.places.map((place) => ({
          key: targetKey({ type: 'card', kind: 'place', id: place.id }),
          target: { type: 'card', kind: 'place', id: place.id },
          label: place.name,
          meta: PLACE_TYPES[place.type].label,
          accent: place.color || PLACE_TYPES[place.type].color,
          fields: collectFields('place', place.id, {
            description: place.description,
            ambiance: place.ambiance,
          }),
        }));
        break;
      case 'timeline':
        base.meta = plural(index.events.length, 'événement');
        base.cards = index.events.map((event) => ({
          key: targetKey({ type: 'card', kind: 'event', id: event.id }),
          target: { type: 'card', kind: 'event', id: event.id },
          label: event.title,
          meta: `${EVENT_TYPES[event.type].label} · ${formatShortEventDate(event)}`,
          accent: EVENT_TYPES[event.type].color,
          fields: collectFields('event', event.id, { description: event.description }),
        }));
        break;
      case 'notes':
        base.meta = plural(index.notes.length, 'note');
        base.cards = index.notes.map((note) => ({
          key: targetKey({ type: 'card', kind: 'note', id: note.id }),
          target: { type: 'card', kind: 'note', id: note.id },
          label: note.title,
          meta: `${NOTE_CATEGORIES[note.category].label}${note.pinned ? ' · épinglée' : ''}`,
          accent: NOTE_COLORS[note.color].accent,
          fields: collectFields('note', note.id, { content: note.content }),
        }));
        break;
    }
    groups.push(base);
  }
  return groups;
}

const EMPTY_LOCK_CODES: string[] = [];

function codeName(code: ReaderCode): string {
  return code.label.trim() || code.value.trim() || 'Code';
}

/** Résumé affiché sur le bouton d'une ligne : Visible, un code, ou « premier code +N ». */
function lockSummary(selectedIds: string[], codes: ReaderCode[]): string {
  const selected = codes.filter((code) => selectedIds.includes(code.id));
  if (selected.length === 0) return 'Visible';
  if (selected.length === 1) return codeName(selected[0]);
  return `${codeName(selected[0])} +${selected.length - 1}`;
}

/**
 * Une ligne verrouillable : son contenu, un bouton qui résume les codes
 * associés, et une liste dépliante à cases à cocher pour en choisir plusieurs.
 */
function LockRow({
  pickerKey,
  rowClassName,
  depth,
  label,
  codes,
  selected,
  open,
  onToggleOpen,
  onClose,
  onChange,
  onCreateCode,
  children,
}: {
  pickerKey: string;
  rowClassName: string;
  depth: 0 | 1 | 2;
  label: string;
  codes: ReaderCode[];
  selected: string[];
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onChange: (nextCodeIds: string[]) => void;
  onCreateCode: () => void;
  children: ReactNode;
}) {
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const selectedCodes = codes.filter((code) => selected.includes(code.id));
  const summary = lockSummary(selected, codes);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  function toggleCode(codeId: string) {
    onChange(selected.includes(codeId) ? selected.filter((id) => id !== codeId) : [...selected, codeId]);
  }

  return (
    <div
      className="rc-lock-item"
      data-rc-picker={pickerKey}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          triggerRef.current?.focus();
        }
      }}
    >
      <div className={rowClassName}>
        {children}
        <button
          ref={triggerRef}
          type="button"
          className={cx('rc-lock-btn', selectedCodes.length > 0 && 'locked', open && 'open')}
          onClick={onToggleOpen}
          aria-label={`${label} : ${summary}`}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          title={selectedCodes.length > 1 ? selectedCodes.map(codeName).join(', ') : undefined}
        >
          <span className="rc-lock-btn-text">{summary}</span>
          <ChevronDown size={13} className="rc-lock-btn-chevron" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          className={cx('rc-picker-panel', `depth-${depth}`)}
          role="group"
          aria-label={`Codes pour : ${label}`}
        >
          <div className="rc-picker-head">
            <span>Débloqué par</span>
            <small>
              {selectedCodes.length === 0
                ? 'Visible'
                : selectedCodes.length === 1
                  ? '1 code'
                  : `${selectedCodes.length} codes · un seul suffit`}
            </small>
          </div>
          {codes.length === 0 ? (
            <p className="rc-picker-empty">Aucun code pour l’instant. Créez-en un pour verrouiller ce contenu.</p>
          ) : (
            <div ref={listRef} className="rc-picker-list">
              {codes.map((code) => {
                const checked = selected.includes(code.id);
                return (
                  <label key={code.id} className={cx('rc-picker-option', checked && 'checked')}>
                    <input type="checkbox" checked={checked} onChange={() => toggleCode(code.id)} />
                    <span className="rc-picker-option-text">
                      <strong>{code.label.trim() || 'Code'}</strong>
                      <small>{code.value.trim() || 'sans code'}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
          <div className="rc-picker-foot">
            {selected.length > 0 ? (
              <button type="button" className="rc-picker-link" onClick={() => onChange([])}>
                Tout décocher
              </button>
            ) : (
              <span className="rc-picker-foot-note">Aucun code : visible</span>
            )}
            <button
              type="button"
              className="rc-picker-link primary"
              onClick={() => {
                onCreateCode();
                window.setTimeout(() => {
                  const list = listRef.current;
                  if (list) list.scrollTop = list.scrollHeight;
                }, 0);
              }}
            >
              <Plus size={12} /> Nouveau code…
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatNumber(value: number): string {
  return value.toLocaleString('fr-FR');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1_000) return `${bytes} octets`;
  if (bytes < 1_000_000) return `${formatNumber(Math.round(bytes / 1_000))} Ko`;
  return `${(bytes / 1_000_000).toFixed(1).replace('.', ',')} Mo`;
}

export function ReaderSharePanel({ project, onClose }: { project: Project; onClose: () => void }) {
  const { notify } = useApp();
  const [initial] = useState<ReaderShareConfig>(() => loadReaderShareConfig(project));
  const [codes, setCodes] = useState<ReaderCode[]>(initial.codes);
  const [locks, setLocks] = useState<ReaderLock[]>(initial.locks);
  const [openPicker, setOpenPicker] = useState<string | null>(null);

  // Ferme la liste de codes ouverte quand on clique ailleurs (autre ligne, code, bouton…).
  useEffect(() => {
    if (!openPicker) return;
    const handlePointerDown = (event: PointerEvent) => {
      const holder = event.target instanceof Element ? event.target.closest('[data-rc-picker]') : null;
      if (!holder || holder.getAttribute('data-rc-picker') !== openPicker) setOpenPicker(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openPicker]);

  const embeddedSize = useMemo(() => embeddedImageSize(project), [project]);
  // Deux moyens de partage : le lien (images allégées) ou le fichier (images d’origine).
  const [shareMode, setShareMode] = useState<'link' | 'file'>('link');
  const fileMode = shareMode === 'file';
  // Les images importées font partie du partage ; l’auteur peut les retirer pour alléger le lien.
  const [includeImages, setIncludeImages] = useState(true);
  const [link, setLink] = useState<{ url: string; loading: boolean; error: string }>({
    url: '',
    loading: true,
    error: '',
  });
  const [copied, setCopied] = useState(false);
  const [sharedImages, setSharedImages] = useState<{
    count: number;
    originalSize: number;
    sharedSize: number;
    optimized: boolean;
  } | null>(null);
  // Dernière optimisation d'images : réutilisée tant que le projet et le budget ne changent pas.
  const imageCacheRef = useRef<{ key: string; result: ReaderImageOptimization } | null>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(() => indexProject(project), [project]);
  const groups = useMemo(() => buildLockGroups(project, index), [project, index]);
  const finalConfig = useMemo(() => finalizeReaderConfig(project, { codes, locks }), [project, codes, locks]);
  // Fichier de lecture : même colis que le lien, en JSON, avec les images telles quelles.
  const readerFile = useMemo(() => {
    if (!fileMode) return null;
    const payload = createReaderPayload(project, { codes, locks });
    const json = JSON.stringify(payload);
    return {
      filename: readerFileName(project.title),
      json,
      bytes: new TextEncoder().encode(json).length,
      imageCount: embeddedImageCount(project),
    };
  }, [fileMode, project, codes, locks]);

  // Codes associés à chaque contenu (plusieurs entrées de verrou pour une même cible).
  const lockCodesByTarget = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const lock of locks) {
      const key = targetKey(lock.target);
      const codeIds = map.get(key);
      if (codeIds) {
        if (!codeIds.includes(lock.codeId)) codeIds.push(lock.codeId);
      } else {
        map.set(key, [lock.codeId]);
      }
    }
    return map;
  }, [locks]);

  // Contenus verrouillés distincts par code (un contenu associé à plusieurs codes compte une fois pour chacun).
  const targetsByCode = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const lock of locks) {
      const set = map.get(lock.codeId) ?? new Set<string>();
      set.add(targetKey(lock.target));
      map.set(lock.codeId, set);
    }
    return map;
  }, [locks]);

  const codeIssues = useMemo(() => {
    const duplicates = new Set<string>();
    const empties = new Set<string>();
    const seen = new Set<string>();
    for (const code of codes) {
      const normalized = normalizeReaderCode(code.value);
      if (!normalized) {
        empties.add(code.id);
        continue;
      }
      if (seen.has(normalized)) duplicates.add(code.id);
      else seen.add(normalized);
    }
    return { duplicates, empties };
  }, [codes]);

  const totalLockable = useMemo(
    () =>
      groups.reduce(
        (sum, group) => sum + 1 + group.fields.length + group.cards.reduce((cardSum, card) => cardSum + 1 + card.fields.length, 0),
        0,
      ),
    [groups],
  );

  // Mémorise la configuration par projet sur cet appareil.
  useEffect(() => {
    const timer = window.setTimeout(() => saveReaderShareConfig(project.id, { codes, locks }), 220);
    return () => window.clearTimeout(timer);
  }, [project.id, codes, locks]);

  // Reconstruit le lien (compression) après chaque modification, avec un court délai.
  useEffect(() => {
    if (shareMode !== 'link') return;
    let cancelled = false;
    setLink((previous) => ({ url: previous.url, loading: true, error: '' }));
    setCopied(false);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const buildUrl = async (source: Project) => {
            const payload = createReaderPayload(source, { codes, locks });
            const token = await encodeReaderPayload(payload);
            return buildReaderUrl(token, window.location.href);
          };
          let source: Project = project;
          let images: { count: number; originalSize: number; sharedSize: number; optimized: boolean } | null = null;
          if (!includeImages) {
            source = stripEmbeddedImages(project);
          } else if (embeddedSize > 0) {
            // Longueur du lien sans les images importées : c'est la place laissée aux images.
            const baseLength = (await buildUrl(stripEmbeddedImages(project))).length;
            const rawBudget = READER_LINK_TARGET_LENGTH - baseLength - READER_LINK_TARGET_MARGIN;
            // Budget arrondi par paliers de 2 000 caractères : stable quand seuls les codes changent.
            const budget = Math.max(READER_IMAGE_MIN_BUDGET, Math.floor(rawBudget / 2000) * 2000);
            const key = `${project.id}|${project.updatedAt}|${embeddedSize}|${budget}`;
            let result = imageCacheRef.current?.key === key ? imageCacheRef.current.result : null;
            if (!result) {
              result = await optimizeReaderProject(project, { budget });
              imageCacheRef.current = { key, result };
            }
            source = result.project;
            images = {
              count: result.count,
              originalSize: result.originalSize,
              sharedSize: result.sharedSize,
              optimized: result.optimized,
            };
          }
          const url = await buildUrl(source);
          if (!cancelled) {
            setSharedImages(images);
            setLink({ url, loading: false, error: '' });
          }
        } catch (error) {
          if (!cancelled) {
            setLink({
              url: '',
              loading: false,
              error: error instanceof Error ? error.message : 'Impossible de préparer le lien de lecture.',
            });
          }
        }
      })();
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [project, codes, locks, includeImages, embeddedSize, shareMode]);

  function makeCode(): ReaderCode {
    const labels = new Set(codes.map((code) => code.label.trim().toLowerCase()).filter(Boolean));
    let number = codes.length + 1;
    while (labels.has(`code ${number}`)) number += 1;
    return {
      id: uid('code'),
      value: generateReaderCode(codes.map((code) => code.value)),
      label: `Code ${number}`,
    };
  }

  function addCode() {
    setCodes((previous) => [...previous, makeCode()]);
  }

  function updateCode(id: string, patch: Partial<Pick<ReaderCode, 'label' | 'value'>>) {
    setCodes((previous) => previous.map((code) => (code.id === id ? { ...code, ...patch } : code)));
  }

  function regenerateCode(id: string) {
    setCodes((previous) =>
      previous.map((code) =>
        code.id === id
          ? { ...code, value: generateReaderCode(previous.filter((other) => other.id !== id).map((other) => other.value)) }
          : code,
      ),
    );
  }

  function removeCode(id: string) {
    setCodes((previous) => previous.filter((code) => code.id !== id));
    setLocks((previous) => previous.filter((lock) => lock.codeId !== id));
  }

  function togglePicker(key: string) {
    setOpenPicker((current) => (current === key ? null : key));
  }

  function setTargetCodes(target: ReaderTarget, nextCodeIds: string[]) {
    const key = targetKey(target);
    const unique = [...new Set(nextCodeIds)];
    setLocks((previous) => {
      const rest = previous.filter((lock) => targetKey(lock.target) !== key);
      return [...rest, ...unique.map((codeId) => ({ target, codeId }))];
    });
  }

  function createCodeForTarget(target: ReaderTarget) {
    const code = makeCode();
    setCodes((previous) => [...previous, code]);
    setTargetCodes(target, [...(lockCodesByTarget.get(targetKey(target)) ?? []), code.id]);
  }

  /** Associe ce code à tous les contenus déjà verrouillés : il devient un code majeur. */
  function associateCodeEverywhere(code: ReaderCode) {
    const targets = new Map<string, ReaderTarget>();
    for (const lock of locks) targets.set(targetKey(lock.target), lock.target);
    const covered = new Set(
      locks.filter((lock) => lock.codeId === code.id).map((lock) => targetKey(lock.target)),
    );
    const missing = [...targets.entries()]
      .filter(([key]) => !covered.has(key))
      .map(([, target]) => target);
    if (missing.length === 0) return;
    setLocks((previous) => [...previous, ...missing.map((target) => ({ target, codeId: code.id }))]);
    notify(`« ${codeName(code)} » est associé à ${plural(missing.length, 'contenu verrouillé', 'contenus verrouillés')}.`, 'success');
  }

  async function copyLink() {
    if (!link.url || link.loading) return;
    let done = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link.url);
        done = true;
      }
    } catch {
      done = false;
    }
    if (!done) {
      try {
        linkInputRef.current?.focus();
        linkInputRef.current?.select();
        done = document.execCommand('copy');
      } catch {
        done = false;
      }
    }
    if (done) {
      setCopied(true);
      notify('Lien de lecture copié.', 'success');
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
      notify('Copie automatique impossible : sélectionnez le lien puis copiez-le.', 'error');
    }
  }

  function downloadReaderFile() {
    if (!readerFile) return;
    downloadBlob(new Blob([readerFile.json], { type: 'application/json' }), readerFile.filename);
    notify('Fichier de lecture téléchargé.', 'success');
  }

  const linkLength = link.url.length;
  // Un contenu associé à plusieurs codes reste un seul contenu verrouillé.
  const finalLockCount = new Set(finalConfig.locks.map((lock) => targetKey(lock.target))).size;
  const finalCodeCount = finalConfig.codes.length;
  const lockedTargetCount = lockCodesByTarget.size;

  return (
    <div className="share-panel">
      <div className="share-layout rc-layout">
        <aside className="share-side rc-side">
          <div className="share-side-scroll rc-side-scroll">
            <div className="rc-side-head">
              <div>
                <span className="section-kicker">Codes d’accès</span>
                <h3>Vos codes</h3>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={addCode}>
                <Plus size={14} /> Nouveau code
              </button>
            </div>
            <p className="rc-side-help">
              Cochez un ou plusieurs codes sur chaque contenu : le premier code trouvé par le lecteur suffit à le révéler.
              Un même code coché sur beaucoup de contenus, ou « Tout associer », devient un code majeur. Donnez les codes
              à vos lecteurs au moment opportun pour éviter les spoilers.
            </p>

            {codes.length === 0 ? (
              <div className="rc-codes-empty">
                <span className="rc-codes-empty-icon">
                  <KeyRound size={20} />
                </span>
                <strong>Aucun code pour l’instant</strong>
                <p>
                  Tout le projet sera visible. Créez un ou plusieurs codes, puis cochez-les à droite sur les sections,
                  cartes ou champs à verrouiller.
                </p>
              </div>
            ) : (
              <ul className="rc-codes">
                {codes.map((code, position) => {
                  const count = targetsByCode.get(code.id)?.size ?? 0;
                  const duplicate = codeIssues.duplicates.has(code.id);
                  const empty = codeIssues.empties.has(code.id);
                  const canAssociate = !duplicate && !empty && lockedTargetCount > count;
                  return (
                    <li key={code.id} className={cx('rc-code', (duplicate || empty) && 'has-issue')}>
                      <div className="rc-code-top">
                        <input
                          className="input input-sm rc-code-label"
                          value={code.label}
                          placeholder={`Code ${position + 1}`}
                          aria-label={`Nom du code ${position + 1}`}
                          maxLength={40}
                          onChange={(event) => updateCode(code.id, { label: event.target.value })}
                        />
                        <button
                          type="button"
                          className="rc-icon-btn"
                          onClick={() => regenerateCode(code.id)}
                          title="Générer un autre code"
                          aria-label="Générer un autre code"
                        >
                          <RefreshCw size={14} />
                        </button>
                        <button
                          type="button"
                          className="rc-icon-btn danger"
                          onClick={() => removeCode(code.id)}
                          title="Supprimer ce code"
                          aria-label="Supprimer ce code"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <div className="rc-code-value-wrap">
                        <KeyRound size={13} className="rc-code-key" aria-hidden="true" />
                        <input
                          className={cx('input input-sm rc-code-value', (duplicate || empty) && 'has-error')}
                          value={code.value}
                          placeholder="Ex. PHARE-1927"
                          aria-label={`Code ${position + 1}`}
                          maxLength={32}
                          autoComplete="off"
                          spellCheck={false}
                          onChange={(event) => updateCode(code.id, { value: event.target.value.toUpperCase() })}
                        />
                      </div>
                      <div className="rc-code-foot">
                        {duplicate ? (
                          <span className="rc-code-warn">Ce code est déjà utilisé plus haut.</span>
                        ) : empty ? (
                          <span className="rc-code-warn">Entrez un code non vide.</span>
                        ) : count === 0 ? (
                          <span className="rc-code-count muted">Aucun contenu associé</span>
                        ) : (
                          <span className="rc-code-count">
                            {count} contenu{count > 1 ? 's' : ''} verrouillé{count > 1 ? 's' : ''}
                          </span>
                        )}
                        {canAssociate && (
                          <button
                            type="button"
                            className="rc-picker-link"
                            onClick={() => associateCodeEverywhere(code)}
                            title="Associer ce code à tous les contenus déjà verrouillés : il les débloquera tous."
                          >
                            Tout associer
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rc-linkblock">
            <div className="rc-share-switch" role="tablist" aria-label="Moyen de partage">
              <button
                type="button"
                role="tab"
                aria-selected={!fileMode}
                className={cx('rc-share-switch-btn', !fileMode && 'active')}
                onClick={() => setShareMode('link')}
              >
                <Link2 size={14} /> Lien
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={fileMode}
                className={cx('rc-share-switch-btn', fileMode && 'active')}
                onClick={() => setShareMode('file')}
              >
                <FileDown size={14} /> Fichier
              </button>
            </div>
            <div className="rc-linkblock-head">
              <span className="section-kicker">{fileMode ? 'Fichier de lecture' : 'Lien de lecture'}</span>
              {!fileMode &&
                (link.url && !link.loading ? (
                  <a className="text-link" href={link.url} target="_blank" rel="noreferrer">
                    <ExternalLink size={12} /> Ouvrir l’aperçu
                  </a>
                ) : (
                  <span className="text-link is-disabled">
                    <ExternalLink size={12} /> Ouvrir l’aperçu
                  </span>
                ))}
            </div>
            {fileMode && readerFile ? (
              <>
                <div className="rc-file-card">
                  <span className="rc-file-icon" aria-hidden="true">
                    <FileJson size={18} />
                  </span>
                  <span className="rc-file-info">
                    <strong>{readerFile.filename}</strong>
                    <small>
                      {formatFileSize(readerFile.bytes)}
                      {readerFile.imageCount > 0
                        ? ` · ${plural(readerFile.imageCount, 'image importée', 'images importées')} sans recompression`
                        : ' · aucune image importée'}
                    </small>
                  </span>
                </div>
                <p className="rc-link-note">
                  Tout le projet est dans ce fichier, avec les images importées telles quelles (sans recompression). Pour
                  lire : ouvrez Trame, cliquez sur « Importer » puis choisissez ce fichier ; la lecture seule s’ouvre avec
                  les mêmes codes.
                </p>
                {finalLockCount > 0 && (
                  <p className="rc-link-note warn">
                    Comme pour le lien, le fichier contient les contenus verrouillés : les codes les cachent à l’affichage.
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="rc-link-input-wrap">
                  <Link2 size={14} className="rc-link-icon" aria-hidden="true" />
                  <input
                    ref={linkInputRef}
                    className="input input-sm rc-link-input"
                    readOnly
                    value={link.url}
                    placeholder={link.loading ? 'Préparation du lien…' : ''}
                    aria-label="Lien de lecture seule"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  {link.loading && <LoaderCircle size={14} className="spin rc-link-spin" aria-hidden="true" />}
                </div>
                <div className="rc-link-meta">
                  <span className={cx('rc-link-size', linkLength > READER_LINK_WARN_LENGTH && 'warn')}>
                    {link.loading
                      ? 'Mise à jour…'
                      : link.url
                        ? `${formatNumber(linkLength)} caractères`
                        : ''}
                  </span>
                  {embeddedSize > 0 && (
                    <label className="rc-images-toggle">
                      <input
                        type="checkbox"
                        checked={includeImages}
                        onChange={(event) => setIncludeImages(event.target.checked)}
                      />
                      Inclure les images importées
                    </label>
                  )}
                </div>
                {!includeImages && embeddedSize > 0 && (
                  <p className="rc-link-note">
                    Images importées retirées pour garder un lien court : le lecteur ne les verra pas. Les lieux et les
                    personnages sans image gardent leur illustration de remplacement (dessin ou initiales).
                  </p>
                )}
                {includeImages && sharedImages?.optimized && !link.loading && (
                  <p className="rc-link-note">
                    Images allégées pour le lien : {formatNumber(sharedImages.sharedSize)} caractères au lieu de{' '}
                    {formatNumber(sharedImages.originalSize)}. Le projet d’origine n’est pas modifié. Pour garder les
                    images d’origine, choisissez « Fichier ».
                  </p>
                )}
                {includeImages && embeddedSize > 0 && linkLength > READER_LINK_MAX_LENGTH && (
                  <p className="rc-link-note danger" role="alert">
                    Lien trop long ({formatNumber(linkLength)} caractères) : au-delà de 2 millions de caractères, les
                    navigateurs ne peuvent plus l’ouvrir. Décochez « Inclure les images importées » ou utilisez le fichier
                    de lecture.
                  </p>
                )}
                {includeImages &&
                  embeddedSize > 0 &&
                  linkLength > READER_LINK_WARN_LENGTH &&
                  linkLength <= READER_LINK_MAX_LENGTH && (
                    <p className="rc-link-note warn">
                      {sharedImages?.optimized
                        ? `Lien long (${formatNumber(linkLength)} caractères) : malgré des images allégées, certaines messageries ou navigateurs peuvent le couper. Décochez les images ou utilisez le fichier de lecture.`
                        : `Lien long (${formatNumber(linkLength)} caractères) : certaines messageries ou navigateurs peuvent le couper. Décochez les images ou utilisez le fichier de lecture.`}
                    </p>
                  )}
                {link.error && (
                  <p className="field-error" role="alert">
                    {link.error}
                  </p>
                )}
              </>
            )}
          </div>
        </aside>

        <section className="share-preview rc-pane">
          <header className="share-preview-head">
            <div>
              <span className="section-kicker">Contenus verrouillables</span>
              <h3>Choisissez ce qui reste caché</h3>
            </div>
            <span className="share-preview-meta">
              {finalLockCount === 0
                ? 'Aucun contenu verrouillé'
                : `${finalLockCount} sur ${totalLockable} verrouillé${finalLockCount > 1 ? 's' : ''}`}
            </span>
          </header>
          <div className="rc-scroll">
            <p className="rc-hint">
              Chaque ligne est soit <strong>visible</strong>, soit associée à un ou plusieurs codes : un contenu associé à
              plusieurs codes s’ouvre dès que le lecteur en trouve un. Les champs sensibles (secret, résumé,
              description…) se verrouillent séparément de leur carte.
            </p>
            {groups.map((group) => {
              const Icon = group.icon;
              const groupTarget: ReaderTarget = { type: 'category', category: group.id };
              return (
                <div key={group.id} className="rc-group">
                  <LockRow
                    pickerKey={targetKey(groupTarget)}
                    rowClassName="rc-cat-row"
                    depth={0}
                    label={`Accès à la section ${group.label}`}
                    codes={codes}
                    selected={lockCodesByTarget.get(targetKey(groupTarget)) ?? EMPTY_LOCK_CODES}
                    open={openPicker === targetKey(groupTarget)}
                    onToggleOpen={() => togglePicker(targetKey(groupTarget))}
                    onClose={() => setOpenPicker(null)}
                    onChange={(next) => setTargetCodes(groupTarget, next)}
                    onCreateCode={() => createCodeForTarget(groupTarget)}
                  >
                    <span
                      className="rc-cat-icon"
                      style={{ color: group.accent, background: `${group.accent}1c` }}
                      aria-hidden="true"
                    >
                      <Icon size={16} />
                    </span>
                    <div className="rc-row-main">
                      <strong>{group.label}</strong>
                      <small>
                        {group.meta} · toute la section
                      </small>
                    </div>
                  </LockRow>

                  {group.fields.map((field) => (
                    <LockRow
                      key={targetKey(field.target)}
                      pickerKey={targetKey(field.target)}
                      rowClassName="rc-row depth-1"
                      depth={1}
                      label={`Accès au champ ${field.label} du projet`}
                      codes={codes}
                      selected={lockCodesByTarget.get(targetKey(field.target)) ?? EMPTY_LOCK_CODES}
                      open={openPicker === targetKey(field.target)}
                      onToggleOpen={() => togglePicker(targetKey(field.target))}
                      onClose={() => setOpenPicker(null)}
                      onChange={(next) => setTargetCodes(field.target, next)}
                      onCreateCode={() => createCodeForTarget(field.target)}
                    >
                      <div className="rc-row-main">
                        <strong>{field.label}</strong>
                      </div>
                    </LockRow>
                  ))}

                  {group.cards.length === 0 && group.fields.length === 0 && (
                    <p className="rc-group-empty">Aucun contenu dans cette catégorie.</p>
                  )}

                  {group.cards.map((card) => (
                    <Fragment key={card.key}>
                      <LockRow
                        pickerKey={card.key}
                        rowClassName="rc-row depth-1"
                        depth={1}
                        label={`Accès à ${card.label}`}
                        codes={codes}
                        selected={lockCodesByTarget.get(card.key) ?? EMPTY_LOCK_CODES}
                        open={openPicker === card.key}
                        onToggleOpen={() => togglePicker(card.key)}
                        onClose={() => setOpenPicker(null)}
                        onChange={(next) => setTargetCodes(card.target, next)}
                        onCreateCode={() => createCodeForTarget(card.target)}
                      >
                        <span className="rc-row-dot" style={{ background: card.accent }} aria-hidden="true" />
                        <div className="rc-row-main">
                          <strong>{card.label}</strong>
                          <small>{card.meta}</small>
                        </div>
                      </LockRow>
                      {card.fields.map((field) => (
                        <LockRow
                          key={targetKey(field.target)}
                          pickerKey={targetKey(field.target)}
                          rowClassName="rc-row depth-2"
                          depth={2}
                          label={`Accès au champ ${field.label} de ${card.label}`}
                          codes={codes}
                          selected={lockCodesByTarget.get(targetKey(field.target)) ?? EMPTY_LOCK_CODES}
                          open={openPicker === targetKey(field.target)}
                          onToggleOpen={() => togglePicker(targetKey(field.target))}
                          onClose={() => setOpenPicker(null)}
                          onChange={(next) => setTargetCodes(field.target, next)}
                          onCreateCode={() => createCodeForTarget(field.target)}
                        >
                          <div className="rc-row-main">
                            <strong>{field.label}</strong>
                            <small>champ de « {card.label} »</small>
                          </div>
                        </LockRow>
                      ))}
                    </Fragment>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="modal-foot rc-foot">
        <div className="share-foot-count">
          <strong>
            {finalLockCount === 0
              ? 'Lecture seule, sans code'
              : `${plural(finalCodeCount, 'code')} · ${plural(finalLockCount, 'contenu verrouillé', 'contenus verrouillés')}`}
          </strong>
          <small>
            {finalLockCount === 0
              ? 'Tout le projet sera visible par le lecteur. Aucune modification n’est possible.'
              : 'Les lecteurs découvrent le reste en entrant les codes, sans jamais modifier le projet.'}
          </small>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Fermer
        </button>
        {fileMode ? (
          <button type="button" className="btn btn-primary" onClick={downloadReaderFile} disabled={!readerFile}>
            <FileDown size={15} /> Télécharger le fichier
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void copyLink()} disabled={!link.url || link.loading}>
            {copied ? (
              <>
                <Check size={15} /> Lien copié
              </>
            ) : (
              <>
                <Copy size={15} /> Copier le lien
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
