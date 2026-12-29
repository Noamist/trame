import type { Chapter, ChapterStatus, PlacePin, StoryEvent, StoryMap } from '../types';

export function uid(prefix = 'id'): string {
  const raw =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  return `${prefix}_${raw.replace(/-/g, '').slice(0, 10)}`;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

interface DateParts {
  year: number;
  month: number;
  day: number;
}

export function parseIsoDate(iso: string): DateParts | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatDateLong(iso: string): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

export function formatDateShort(iso: string, year = true): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  return `${p.day} ${MONTHS_SHORT[p.month - 1]}${year ? ` ${p.year}` : ''}`;
}

export function formatDayNumber(iso: string): string {
  const p = parseIsoDate(iso);
  return p ? String(p.day).padStart(2, '0') : '—';
}

export function formatMonthYear(iso: string): string {
  const p = parseIsoDate(iso);
  if (!p) return iso;
  return `${MONTHS[p.month - 1]} ${p.year}`;
}

export function formatEventDate(event: Pick<StoryEvent, 'date' | 'dateLabel' | 'endDate'>): string {
  const start = event.dateLabel.trim() || formatDateLong(event.date);
  if (event.endDate) return `${start} → ${formatDateLong(event.endDate)}`;
  return start;
}

export function formatShortEventDate(event: Pick<StoryEvent, 'date' | 'dateLabel'>): string {
  return event.dateLabel.trim() || formatDateShort(event.date);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function relativeTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  if (hours < 48) return 'hier';
  const days = Math.floor(hours / 24);
  if (days < 7) return `il y a ${days} j`;
  return formatDateShort(timestampToIso(timestamp));
}

export function timestampToIso(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function truncate(text: string, max: number): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'projet'
  );
}

export function sortedChapters(chapters: Chapter[]): Chapter[] {
  return [...chapters].sort((a, b) => a.order - b.order);
}

export interface ProgressInfo {
  percent: number;
  total: number;
  counts: Record<ChapterStatus, number>;
  done: number;
}

export function getProgress(chapters: Chapter[]): ProgressInfo {
  const counts: Record<ChapterStatus, number> = { idee: 0, brouillon: 0, 'en-cours': 0, termine: 0 };
  chapters.forEach((c) => {
    counts[c.status] += 1;
  });
  const total = chapters.length;
  const done = counts.termine;
  const score = counts.termine + counts['en-cours'] * 0.5 + counts.brouillon * 0.25;
  const percent = total ? Math.round((score / total) * 100) : 0;
  return { percent, total, counts, done };
}

export function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

export function compressImage(file: File, maxSize = 1100, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Ce fichier n’est pas une image.'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('L’image dépasse 12 Mo. Choisissez un fichier plus léger.'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Impossible de préparer l’image.');
        ctx.fillStyle = '#F4F0E7';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL('image/webp', quality);
        const data = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(url);
        resolve(data);
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error instanceof Error ? error : new Error('Impossible de lire l’image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossible de lire cette image.'));
    };
    img.src = url;
  });
}

export interface Point {
  x: number;
  y: number;
}

export function smoothPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/** Compare deux noms de lieux sans tenir compte des accents, des majuscules ni de la ponctuation. */
export function normalizePlaceName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function findPlaceByName<T extends { name: string }>(places: T[], name: string): T | undefined {
  const target = normalizePlaceName(name);
  if (!target) return undefined;
  return places.find((place) => normalizePlaceName(place.name) === target);
}

/** Emplacements proposés par défaut sur la carte (en % de la largeur et de la hauteur). */
export const PLACE_POSITION_SLOTS: Point[] = [
  { x: 50, y: 50 },
  { x: 22, y: 28 },
  { x: 78, y: 28 },
  { x: 28, y: 74 },
  { x: 74, y: 72 },
  { x: 50, y: 16 },
  { x: 14, y: 52 },
  { x: 86, y: 52 },
  { x: 50, y: 86 },
  { x: 36, y: 36 },
  { x: 64, y: 38 },
  { x: 36, y: 64 },
  { x: 64, y: 62 },
];

/** Propose un emplacement libre sur une carte à partir des épingles déjà posées. */
export function suggestMapPinPosition(points: Array<Pick<PlacePin, 'x' | 'y'>>): Point {
  let best = PLACE_POSITION_SLOTS[0];
  let bestDistance = -1;
  for (const candidate of PLACE_POSITION_SLOTS) {
    const minDistance = points.length
      ? Math.min(...points.map((point) => Math.hypot(point.x - candidate.x, (point.y - candidate.y) * 1.3)))
      : 1000;
    if (minDistance > bestDistance) {
      bestDistance = minDistance;
      best = candidate;
    }
    if (minDistance > 30) break;
  }
  return { ...best };
}

/** Crée une carte vide avec des valeurs par défaut. */
export function createStoryMap(patch: Partial<StoryMap> = {}): StoryMap {
  const now = Date.now();
  return {
    id: uid('carte'),
    name: 'Carte du récit',
    description: '',
    theme: 'cote',
    pins: [],
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

export interface PlaceLinkCurve {
  /** Chemin SVG (coordonnées en pourcentage de 0 à 100). */
  path: string;
  labelX: number;
  labelY: number;
}

/** Courbe douce entre deux épingles, avec la position de son étiquette. */
export function placeLinkCurve(from: Point, to: Point): PlaceLinkCurve {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = Math.min(6.5, len * 0.14);
  const cx = (from.x + to.x) / 2 + nx * bend;
  const cy = (from.y + to.y) / 2 + ny * bend;
  const labelX = 0.25 * from.x + 0.5 * cx + 0.25 * to.x;
  const labelY = 0.25 * from.y + 0.5 * cy + 0.25 * to.y;
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    path: `M ${round(from.x)} ${round(from.y)} Q ${round(cx)} ${round(cy)} ${round(to.x)} ${round(to.y)}`,
    labelX: round(labelX),
    labelY: round(labelY),
  };
}

export function autoLayoutPositions(count: number): Array<Point> {
  if (count <= 0) return [];
  if (count === 1) return [{ x: 500, y: 320 }];
  if (count === 2) {
    return [
      { x: 340, y: 320 },
      { x: 660, y: 320 },
    ];
  }
  const cx = 500;
  const cy = 322;
  const rx = count > 6 ? 352 : 328;
  const ry = count > 6 ? 222 : 208;
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
    return {
      x: Math.round(cx + Math.cos(angle) * rx),
      y: Math.round(cy + Math.sin(angle) * ry),
    };
  });
}

export function suggestNodePosition(positions: Array<Point>): Point {
  const candidates: Point[] = [
    { x: 500, y: 550 },
    { x: 150, y: 190 },
    { x: 850, y: 190 },
    { x: 150, y: 475 },
    { x: 850, y: 475 },
    { x: 500, y: 90 },
    { x: 500, y: 320 },
    { x: 320, y: 120 },
    { x: 680, y: 520 },
  ];
  let best = candidates[0];
  let bestDistance = -1;
  for (const candidate of candidates) {
    const minDistance = positions.length
      ? Math.min(...positions.map((p) => Math.hypot(p.x - candidate.x, p.y - candidate.y)))
      : 1000;
    if (minDistance > bestDistance) {
      bestDistance = minDistance;
      best = candidate;
    }
    if (minDistance > 170) break;
  }
  return best;
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
