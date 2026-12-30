import { useRef, useState } from 'react';
import { Check, FileText, LoaderCircle, MapPin, Upload, Users } from 'lucide-react';
import type { CardImportResult, CardImportSelection, CardImportSource } from '../lib/cardImport';
import { parseCardImportText } from '../lib/cardImport';
import { cx, plural } from '../lib/utils';
import { useApp } from '../store';
import { Modal } from './ui';

interface CardImportModalProps {
  /** Case cochée par défaut : le type de fiche de la page qui ouvre la modale. */
  initialKind: 'characters' | 'places';
  /** Carte du projet sur laquelle poser les lieux importés (facultative). */
  mapId?: string | null;
  onClose: () => void;
  onImported?: (result: CardImportResult) => void;
}

function previewNames(names: string[]): string {
  const shown = names.slice(0, 6).join(' · ');
  if (names.length <= 6) return shown;
  const rest = names.length - 6;
  return `${shown} · +${rest} autre${rest > 1 ? 's' : ''}`;
}

function describeResult(result: CardImportResult, projectTitle: string): { message: string; tone: 'success' | 'info' } {
  const parts: string[] = [];
  if (result.charactersAdded > 0) parts.push(plural(result.charactersAdded, 'personnage'));
  if (result.placesAdded > 0) parts.push(plural(result.placesAdded, 'lieu', 'lieux'));
  const skipped = result.charactersSkipped + result.placesSkipped;
  if (parts.length === 0) {
    return {
      message: `Aucune nouvelle fiche : ${plural(skipped, 'doublon')} déjà présent${skipped > 1 ? 's' : ''} dans « ${projectTitle} ».`,
      tone: 'info',
    };
  }
  const total = result.charactersAdded + result.placesAdded;
  const added = parts.length > 1 ? `${parts[0]} et ${parts[1]}` : parts[0];
  const base = `${added} importé${total > 1 ? 's' : ''} dans « ${projectTitle} »`;
  if (skipped > 0) {
    return {
      message: `${base} · ${plural(skipped, 'doublon')} ignoré${skipped > 1 ? 's' : ''}.`,
      tone: 'success',
    };
  }
  return { message: `${base}.`, tone: 'success' };
}

export function CardImportModal({ initialKind, mapId = null, onClose, onImported }: CardImportModalProps) {
  const { activeProject, importCards, notify } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [source, setSource] = useState<CardImportSource | null>(null);
  const [selection, setSelection] = useState<CardImportSelection>({ characters: false, places: false });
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
      const nextSource = parseCardImportText(text);
      const hasCharacters = nextSource.characters.length > 0;
      const hasPlaces = nextSource.places.length > 0;
      setSource(nextSource);
      setFileName(file.name);
      if (initialKind === 'characters') {
        setSelection({ characters: hasCharacters, places: !hasCharacters && hasPlaces });
      } else {
        setSelection({ characters: !hasPlaces && hasCharacters, places: hasPlaces });
      }
    } catch (err) {
      setSource(null);
      setFileName('');
      setError(err instanceof Error ? err.message : 'Impossible de lire ce fichier.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function toggle(kind: keyof CardImportSelection) {
    setSelection((prev) => ({ ...prev, [kind]: !prev[kind] }));
  }

  const selectedCount = source
    ? (selection.characters ? source.characters.length : 0) + (selection.places ? source.places.length : 0)
    : 0;

  function handleImport() {
    if (!activeProject || !source || selectedCount === 0) return;
    const result = importCards(source, selection, mapId);
    const { message, tone } = describeResult(result, activeProject.title);
    notify(message, tone);
    onImported?.(result);
    onClose();
  }

  return (
    <Modal
      title="Importer des fiches"
      subtitle="Reprenez les personnages et les lieux d’un export Trame dans ce projet, sans importer le reste."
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
                Seules les fiches <strong>personnages</strong> et <strong>lieux</strong> sont reprises dans «{' '}
                {activeProject.title} ».
              </li>
              <li>Les scènes, événements, notes, cartes et liens du fichier ne sont pas importés.</li>
              <li>Les fiches qui portent déjà le même nom dans ce projet sont ignorées.</li>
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
                  {fileName} · {plural(source.characters.length, 'personnage')} ·{' '}
                  {plural(source.places.length, 'lieu', 'lieux')}
                </small>
              </div>
            </div>
            {error && (
              <p className="field-error card-import-error" role="alert">
                {error}
              </p>
            )}
            <div className="card-import-options" role="group" aria-label="Fiches à importer">
              <button
                type="button"
                className={cx('card-import-option', selection.characters && 'active')}
                onClick={() => toggle('characters')}
                aria-pressed={selection.characters}
                disabled={source.characters.length === 0}
              >
                <span className="card-import-check" aria-hidden="true">
                  {selection.characters && <Check size={12} strokeWidth={3.2} />}
                </span>
                <span className="card-import-option-icon" aria-hidden="true">
                  <Users size={17} />
                </span>
                <span className="card-import-option-text">
                  <strong>
                    Personnages <em>{source.characters.length}</em>
                  </strong>
                  <small>
                    {source.characters.length > 0
                      ? previewNames(source.characters.map((character) => character.name))
                      : 'Aucun personnage dans ce fichier.'}
                  </small>
                </span>
              </button>
              <button
                type="button"
                className={cx('card-import-option', selection.places && 'active')}
                onClick={() => toggle('places')}
                aria-pressed={selection.places}
                disabled={source.places.length === 0}
              >
                <span className="card-import-check" aria-hidden="true">
                  {selection.places && <Check size={12} strokeWidth={3.2} />}
                </span>
                <span className="card-import-option-icon" aria-hidden="true">
                  <MapPin size={17} />
                </span>
                <span className="card-import-option-text">
                  <strong>
                    Lieux <em>{source.places.length}</em>
                  </strong>
                  <small>
                    {source.places.length > 0
                      ? previewNames(source.places.map((place) => place.name))
                      : 'Aucun lieu dans ce fichier.'}
                  </small>
                </span>
              </button>
            </div>
            <p className="card-import-hint">
              Les fiches sont ajoutées à « {activeProject.title} », enregistrées dans le projet et comprises dans son
              export JSON. Les doublons (même nom) sont ignorés ; les nouveaux lieux sont posés sur la carte. Les
              scènes, événements, notes et liens du fichier ne sont pas importés.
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
