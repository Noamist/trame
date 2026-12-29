import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Image as ImageIcon,
  LoaderCircle,
  UploadCloud,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { ChapterStatus, Character, Role } from '../types';
import { ROLES, STATUSES } from '../lib/constants';
import { compressImage, cx, getInitials } from '../lib/utils';

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

const modalStack: symbol[] = [];

interface ModalProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function Modal({ title, subtitle, icon, onClose, children, footer, size = 'md', className }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const idRef = useRef<symbol>(Symbol('modal'));

  useEffect(() => {
    const modalId = idRef.current;
    modalStack.push(modalId);
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      const root = dialogRef.current;
      if (!root) return;
      if (root.contains(document.activeElement)) return;
      const target =
        root.querySelector<HTMLElement>('[data-autofocus]') ??
        root.querySelector<HTMLElement>('.modal-body input:not([type="hidden"]):not([type="file"]), .modal-body textarea, .modal-body select') ??
        root.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    }, 40);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== modalId) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key === 'Tab') {
        const root = dialogRef.current;
        if (!root) return;
        const nodes = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !root.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      const index = modalStack.indexOf(modalId);
      if (index >= 0) modalStack.splice(index, 1);
      document.body.style.overflow = previousOverflow;
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeRef.current();
      }}
    >
      <div
        ref={dialogRef}
        className={cx('modal', `modal-${size}`, className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="modal-head">
          <div className="modal-head-text">
            {icon && <span className="modal-head-icon">{icon}</span>}
            <div>
              <h2 id={titleId}>{title}</h2>
              {subtitle && <p>{subtitle}</p>}
            </div>
          </div>
          <button type="button" className="icon-btn modal-close" onClick={() => closeRef.current()} aria-label="Fermer">
            <X size={18} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Supprimer',
  cancelLabel = 'Annuler',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            data-autofocus
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="confirm-body">
        <span className="confirm-icon">
          <AlertTriangle size={21} />
        </span>
        <div>{typeof message === 'string' ? <p>{message}</p> : message}</div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Form primitives                                                     */
/* ------------------------------------------------------------------ */

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('field', className)}>
      {label && (
        <span className="field-label">
          {label}
          {required && <span className="req"> *</span>}
        </span>
      )}
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

export function CharacterChips({
  characters,
  selected,
  onToggle,
  emptyText = 'Aucun personnage créé pour le moment.',
}: {
  characters: Character[];
  selected: string[];
  onToggle: (id: string) => void;
  emptyText?: string;
}) {
  if (characters.length === 0) return <p className="inline-empty">{emptyText}</p>;
  return (
    <div className="chip-select">
      {characters.map((character) => {
        const active = selected.includes(character.id);
        return (
          <button
            key={character.id}
            type="button"
            className={cx('char-chip', active && 'active')}
            onClick={() => onToggle(character.id)}
            aria-pressed={active}
          >
            <Avatar character={character} size={22} />
            <span>{character.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Avatar({
  character,
  size = 36,
  className,
}: {
  character: Pick<Character, 'name' | 'image' | 'color'>;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(character.image) && !failed;
  return (
    <span
      className={cx('avatar', className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, size * 0.34),
        background: showImage ? undefined : character.color,
      }}
      title={character.name}
      aria-hidden="true"
    >
      {showImage ? (
        <img src={character.image} alt="" onError={() => setFailed(true)} draggable={false} />
      ) : (
        getInitials(character.name)
      )}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const meta = ROLES[role];
  return (
    <span className="role-badge" style={{ color: meta.color, background: meta.bg }}>
      {meta.label}
    </span>
  );
}

export function StatusPill({ status }: { status: ChapterStatus }) {
  const meta = STATUSES[status];
  return (
    <span className="status-pill" style={{ color: meta.color, background: meta.bg }}>
      <i style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  compact,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx('empty-state', compact && 'compact')}>
      <span className="empty-icon">
        <Icon size={compact ? 22 : 28} strokeWidth={1.7} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function ViewToggle<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: LucideIcon }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="segmented" role="tablist" aria-label={ariaLabel}>
      {options.map((option) => {
        const Icon = option.icon;
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={cx('segmented-btn', active && 'active')}
            onClick={() => onChange(option.value)}
          >
            {Icon && <Icon size={15} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ImagePicker                                                         */
/* ------------------------------------------------------------------ */

export function ImagePicker({
  value,
  onChange,
  compact,
  maxSize = 1200,
}: {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
  maxSize?: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [url, setUrl] = useState(value.startsWith('http') ? value : '');
  const [dragging, setDragging] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const data = await compressImage(file, maxSize, 0.82);
      onChange(data);
      setUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter cette image.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function applyUrl() {
    const clean = url.trim();
    if (!/^(https?:\/\/|data:image\/)/i.test(clean)) {
      setError('Le lien doit commencer par http:// ou https://.');
      return;
    }
    setError('');
    onChange(clean);
  }

  return (
    <div className="image-picker">
      {value ? (
        <div className={cx('image-preview', compact && 'compact')}>
          <img src={value} alt="Aperçu de l’image" />
          <div className="image-preview-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
              <UploadCloud size={14} /> Changer
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')}>
              <X size={14} /> Retirer
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={cx('image-drop', compact && 'compact', dragging && 'dragging')}
          onClick={() => fileRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void handleFile(event.dataTransfer.files?.[0]);
          }}
        >
          {uploading ? <LoaderCircle size={22} className="spin" /> : <UploadCloud size={22} />}
          <span>
            <strong>{uploading ? 'Optimisation de l’image…' : 'Ajouter une image'}</strong>
            <small>Glissez un fichier ou cliquez · JPG, PNG, WebP</small>
          </span>
        </button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <div className="image-url-row">
        <span className="image-url-icon">
          <ImageIcon size={14} />
        </span>
        <input
          className="input input-sm"
          type="url"
          placeholder="… ou collez une adresse d’image"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              applyUrl();
            }
          }}
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={applyUrl} disabled={!url.trim()}>
          Utiliser
        </button>
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export function SectionLabel({ children }: { children: ReactNode }) {
  return <span className="section-kicker">{children}</span>;
}
