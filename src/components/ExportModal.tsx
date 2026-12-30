import { useState } from 'react';
import {
  CalendarDays,
  Check,
  Download,
  GitBranch,
  MapPin,
  NotebookPen,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Project } from '../types';
import { EXPORT_SECTION_META, EXPORT_SECTION_ORDER, type ExportSection } from '../lib/exportSections';
import { cx, plural } from '../lib/utils';
import { useApp } from '../store';
import { Modal } from './ui';

const SECTION_ICONS: Record<ExportSection, LucideIcon> = {
  story: GitBranch,
  characters: Users,
  places: MapPin,
  timeline: CalendarDays,
  notes: NotebookPen,
};

function previewNames(names: string[]): string {
  const shown = names.slice(0, 6).join(' · ');
  if (names.length <= 6) return shown;
  const rest = names.length - 6;
  return `${shown} · +${rest} autre${rest > 1 ? 's' : ''}`;
}

function sectionDetails(project: Project, section: ExportSection): { summary: string; preview: string } {
  if (section === 'story') {
    const titles = [...project.chapters].sort((a, b) => a.order - b.order).map((chapter) => chapter.title);
    return {
      summary: `${plural(project.acts.length, 'acte')} · ${plural(project.chapters.length, 'scène')}`,
      preview: titles.length > 0 ? previewNames(titles) : 'Aucune scène dans ce projet.',
    };
  }
  if (section === 'characters') {
    const names = project.characters.map((character) => character.name);
    return {
      summary: plural(project.characters.length, 'personnage'),
      preview: names.length > 0 ? previewNames(names) : 'Aucun personnage dans ce projet.',
    };
  }
  if (section === 'places') {
    const names = project.places.map((place) => place.name);
    return {
      summary: plural(project.places.length, 'lieu', 'lieux'),
      preview: names.length > 0 ? previewNames(names) : 'Aucun lieu dans ce projet.',
    };
  }
  if (section === 'timeline') {
    const titles = project.events.map((event) => event.title);
    return {
      summary: plural(project.events.length, 'événement'),
      preview: titles.length > 0 ? previewNames(titles) : 'Aucun événement dans ce projet.',
    };
  }
  const titles = project.notes.map((note) => note.title);
  return {
    summary: plural(project.notes.length, 'note'),
    preview: titles.length > 0 ? previewNames(titles) : 'Aucune note dans ce projet.',
  };
}

function countFor(project: Project, section: ExportSection): number {
  if (section === 'story') return project.chapters.length;
  if (section === 'characters') return project.characters.length;
  if (section === 'places') return project.places.length;
  if (section === 'timeline') return project.events.length;
  return project.notes.length;
}

export function ExportModal({ onClose }: { onClose: () => void }) {
  const { activeProject, exportProjectSections } = useApp();
  const [selected, setSelected] = useState<Record<ExportSection, boolean>>({
    story: true,
    characters: true,
    places: true,
    timeline: true,
    notes: true,
  });

  if (!activeProject) return null;

  const chosen = EXPORT_SECTION_ORDER.filter((section) => selected[section]);
  const all = chosen.length === EXPORT_SECTION_ORDER.length;

  function toggle(section: ExportSection) {
    setSelected((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  function toggleAll() {
    const next = !all;
    setSelected({ story: next, characters: next, places: next, timeline: next, notes: next });
  }

  function handleExport() {
    if (chosen.length === 0) return;
    exportProjectSections(chosen);
    onClose();
  }

  return (
    <Modal
      title="Exporter en JSON"
      subtitle="Choisissez ce que le fichier doit contenir. Tout est coché pour exporter le projet complet."
      icon={<Download size={19} />}
      onClose={onClose}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={toggleAll}>
            {all ? 'Tout décocher' : 'Tout cocher'}
          </button>
          <span className="modal-foot-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="button" className="btn btn-primary" onClick={handleExport} disabled={chosen.length === 0}>
            <Download size={16} /> Exporter le JSON
          </button>
        </>
      }
    >
      <div className="card-import">
        <div className="card-import-options" role="group" aria-label="Éléments à exporter">
          {EXPORT_SECTION_ORDER.map((section) => {
            const active = selected[section];
            const Icon = SECTION_ICONS[section];
            const count = countFor(activeProject, section);
            const details = sectionDetails(activeProject, section);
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
                    {EXPORT_SECTION_META[section].label} <em>{count}</em>
                  </strong>
                  <small>
                    {details.summary} · {details.preview}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="card-import-hint">
          {all
            ? 'Le fichier contient tout le projet, y compris les liens entre personnages, les cartes des lieux et les liens entre lieux. Il se réimporte tel quel.'
            : chosen.length === 0
              ? 'Cochez au moins un élément à exporter.'
              : 'Le fichier ne contient que les éléments cochés, avec le titre, le genre, le résumé et la couverture. Réimportez-le avec « Importer » : les liens sont rattachés par nom aux éléments du projet.'}
        </p>
      </div>
    </Modal>
  );
}
