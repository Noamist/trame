/** Éléments d'un projet que l'on peut exporter et réimporter séparément. */
export const EXPORT_SECTION_ORDER = ['story', 'characters', 'places', 'timeline', 'notes'] as const;

export type ExportSection = (typeof EXPORT_SECTION_ORDER)[number];

export const EXPORT_SECTION_META: Record<ExportSection, { label: string; fileSlug: string }> = {
  story: { label: 'Trame narrative', fileSlug: 'trame' },
  characters: { label: 'Personnages', fileSlug: 'personnages' },
  places: { label: 'Lieux', fileSlug: 'lieux' },
  timeline: { label: 'Chronologie', fileSlug: 'chronologie' },
  notes: { label: 'Carnet de notes', fileSlug: 'notes' },
};
