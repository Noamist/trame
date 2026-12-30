import { useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  FileText,
  GitBranch,
  LoaderCircle,
  MapPin,
  NotebookPen,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  EXPORT_SECTION_META,
  EXPORT_SECTION_ORDER,
  type ExportSection,
} from '../lib/exportSections';
import {
  parseSectionImportText,
  type SectionImportResult,
  type SectionImportSelection,
  type SectionImportSource,
} from '../lib/sectionImport';
import { cx, plural } from '../lib/utils';
import { useApp } from '../store';
import { Modal } from './ui';

interface SectionImportModalProps {
  /** Élément coché par défaut : la section de la page qui ouvre la modale. */
  initialKind: ExportSection;
  /** Carte du projet sur laquelle poser les lieux importés (facultative). */
  mapId?: string | null;
  onClose: () => void;
  onImported?: (result: SectionImportResult) => void;
}

const SECTION_ICONS: Record<ExportSection, LucideIcon> = {
  story: GitBranch,
  characters: Users,
  places: MapPin,
  timeline: CalendarDays,
  notes: NotebookPen,
};

const EMPTY_SELECTION: SectionImportSelection = {
  story: false,
  characters: false,
  places: false,
  timeline: false,
  notes: false,
};

function previewNames(names: string[]): string {
  const shown = names.slice(0, 6).join(' · ');
  if (names.length <= 6) return shown;
  const rest = names.length - 6;
  return `${shown} · +${rest} autre${rest > 1 ? 's' : ''}`;
}

function sectionCount(source: SectionImportSource, section: ExportSection): number {
  return source.counts[section];
}

function sectionDetails(source: SectionImportSource, section: ExportSection): { summary: string; preview: string } {
  if (section === 'story') {
    const titles = source.chapters.map((chapter) => chapter.title);
    return {
      summary: `${plural(source.acts.length, 'acte')} · ${plural(source.chapters.length, 'scène')}`,
      preview: titles.length > 0 ? previewNames(titles) : 'Aucune scène dans ce fichier.',
    };
  }
  if (section === 'characters') {
    return {
      summary: plural(source.characters.length, 'personnage'),
      preview: source.characters.length > 0 ? previewNames(source.characters.map((character) => character.name)) : 'Aucun personnage dans ce fichier.',
    };
  }
  if (section === 'places') {
    return {
      summary: plural(source.places.length, 'lieu', 'lieux'),
      preview: source.places.length > 0 ? previewNames(source.places.map((place) => place.name)) : 'Aucun lieu dans ce fichier.',
    };
  }
  if (section === 'timeline') {
    return {
      summary: plural(source.events.length, 'événement'),
      preview: source.events.length > 0 ? previewNames(source.events.map((event) => event.title)) : 'Aucun événement dans ce fichier.',
    };
  }
  return {
    summary: plural(source.notes.length, 'note'),
    preview: source.notes.length > 0 ? previewNames(source.notes.map((note) => note.title)) : 'Aucune note dans ce fichier.',
  };
}

function describeResult(result: SectionImportResult, projectTitle: string): { message: string; tone: 'success' | 'info' } {
  const parts: string[] = [];
  if (result.charactersAdded > 0) parts.push(plural(result.charactersAdded, 'personnage'));
  if (result.placesAdded > 0) parts.push(plural(result.placesAdded, 'lieu', 'lieux'));
  if (result.chaptersAdded > 0) parts.push(plural(result.chaptersAdded, 'scène'));
  if (result.eventsAdded > 0) parts.push(plural(result.eventsAdded, 'événement'));
  if (result.notesAdded > 0) parts.push(plural(result.notesAdded, 'note'));
  const skipped =
    result.charactersSkipped +
    result.placesSkipped +
    result.chaptersSkipped +
    result.eventsSkipped +
    result.notesSkipped;
  if (parts.length === 0) {
    return {
      message: `Aucun nouvel élément : ${plural(skipped, 'doublon')} déjà présent${skipped > 1 ? 's' : ''} dans « ${projectTitle} ».`,
      tone: 'info',
    };
  }
  const joined = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}` : parts[0];
  const base = `${joined} de plus dans « ${projectTitle} »`;
  if (skipped > 0) {
    return {
      message: `${base} · ${plural(skipped, 'doublon')} ignoré${skipped > 1 ? 's' : ''}.`,
      tone: 'success',
    };
  }
  return { message: `${base}.`, tone: 'success' };
}

export function SectionImportModal({ initialKind, mapId = null, onClose, onImported }: SectionImportModalProps) {
  const { activeProject, importSections, notify } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [source, setSource] = useState<SectionImportSource | null>(null);
  const [selection, setSelection] = useState<SectionImportSelection>(EMPTY_SELECTION);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  if (!activeProject) return null;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const nextSource = parseSectionImportText(text);
      const pick: SectionImportSelection = { ...EMPTY_SELECTION };
      if (nextSource.available[initialKind]) {
        pick[initialKind] = true;
      } else {
        const first = EXPORT_SECTION_ORDER.find((section) => nextSource.available[section]);
        if (first) pick[first] = true;
      }
      setSource(nextSource);
      setFileName(file.name);
      setSelection(pick);
    } catch (err) {
      setSource(null);
      setFileName('');
      setError(err instanceof Error ? err.message : 'Impossible de lire ce fichier.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function toggle(section: ExportSection) {
    setSelection((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  const availableSections = source
    ? EXPORT_SECTION_ORDER.filter((section) => source.available[section])
    : [];
  const selectedCount = source
    ? EXPORT_SECTION_ORDER.reduce(
        (sum, section) => sum + (selection[section] ? sectionCount(source, section) : 0),
        0,
      )
    : 0;

  function handleImport() {
    if (!activeProject || !source || selectedCount === 0) return;
    const result = importSections(source, selection, mapId);
    const { message, tone } = describeResult(result, activeProject.title);
    notify(message, tone);
    onImported?.(result);
    onClose();
  }

  const sourceSummary = source
    ? availableSections.map((section) => sectionDetails(source, section).summary).join(' · ')
    : '';

  return (
    <Modal
      title="Importer des éléments"
      subtitle="Reprenez des fiches, la trame, la chronologie ou les notes d’un export Trame dans ce projet, sans importer le reste."
      icon={<Upload size={19} />}
      onClose={onClose}
      size="md"
      footer={
        <>
          {source && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Upload size={15} /> Changer de fichier
            </button>
          )}
          <span className="modal-foot-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          {source ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleImport}
              disabled={busy || selectedCount === 0}
            >
              <Check size={16} /> Importer la sélection
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
            >
              <Upload size={16} /> Choisir un fichier
            </button>
          )}
        </>
      }
    >
      <div className="card-import">
        {!source ? (
          <>
            <button
              type="button"
              className={cx('image-drop card-import-drop', dragging && 'dragging')}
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
              {busy ? <LoaderCircle size={22} className="spin" /> : <Upload size={22} />}
              <span>
                <strong>{busy ? 'Lecture du fichier…' : 'Choisir un export Trame (.json)'}</strong>
                <small>Glissez le fichier ici ou cliquez pour le parcourir</small>
              </span>
            </button>
            {error && (
              <p className="field-error card-import-error" role="alert">
                {error}
              </p>
            )}
            <ul className="card-import-notes">
              <li>
                Choisissez ensuite ce qui entre dans « {activeProject.title} » : trame narrative, personnages, lieux,
                chronologie ou carnet de notes.
              </li>
              <li>Les éléments non cochés et les autres projets du fichier ne sont pas repris.</li>
              <li>Les doublons (même nom ou même titre) sont ignorés.</li>
            </ul>
          </>
        ) : (
          <>
            <div className="card-import-file">
              <span className="card-import-file-icon" aria-hidden="true">
                <FileText size={18} />
              </span>
              <div>
                <strong>{source.title}</strong>
                <small>
                  {fileName} · {sourceSummary}
                </small>
              </div>
            </div>
            {error && (
              <p className="field-error card-import-error" role="alert">
                {error}
              </p>
            )}
            <div className="card-import-options" role="group" aria-label="Éléments à importer">
              {availableSections.map((section) => {
                const active = selection[section];
                const Icon = SECTION_ICONS[section];
                const details = sectionDetails(source, section);
                return (
                  <button
                    key={section}
                    type="button"
                    className={cx('card-import-option', active && 'active')}
                    onClick={() => toggle(section)}
                    aria-pressed={active}
                  >
                    <span className="card-import-check" aria-hidden="true">
                      {active && <Check size={12} strokeWidth={3.2} />}
                    </span>
                    <span className="card-import-option-icon" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <span className="card-import-option-text">
                      <strong>
                        {EXPORT_SECTION_META[section].label} <em>{sectionCount(source, section)}</em>
                      </strong>
                      <small>{details.preview}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="card-import-hint">
              Les éléments cochés sont ajoutés à « {activeProject.title} », enregistrés dans le projet et compris dans
              son export JSON. Les doublons (même nom ou même titre) sont ignorés ; les nouveaux lieux sont posés sur la
              carte. Les liens sont rattachés par nom aux personnages, lieux et scènes du projet.
            </p>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
    </Modal>
  );
}
