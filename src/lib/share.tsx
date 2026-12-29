import { renderToStaticMarkup } from 'react-dom/server';
import type { Act, Chapter, Character, Note, Place, Project, StoryEvent } from '../types';
import {
  EVENT_TYPES,
  NOTE_CATEGORIES,
  NOTE_COLORS,
  PLACE_TYPES,
  RELATION_TYPES,
  ROLES,
  STATUSES,
} from './constants';
import {
  clamp,
  formatDateShort,
  formatEventDate,
  formatShortEventDate,
  getInitials,
  getProgress,
  plural,
  slugify,
  sortedChapters,
  timestampToIso,
} from './utils';
import { PlaceArt } from '../components/PlaceArt';
import { CoverArt } from '../components/BookCover';

/* -------------------------------------------------------------------------- */
/* Modèle du partage                                                          */
/* -------------------------------------------------------------------------- */

export type ShareCategory = 'overview' | 'story' | 'characters' | 'places' | 'timeline' | 'notes';
export type ShareCardKind = 'scene' | 'character' | 'place' | 'event' | 'note';

export type ShareTarget =
  | { type: 'project' }
  | { type: 'category'; category: ShareCategory }
  | { type: 'card'; kind: ShareCardKind; id: string };

export interface ShareCategoryMeta {
  id: ShareCategory;
  label: string;
  file: string;
  accent: string;
}

export const SHARE_CATEGORIES: ShareCategoryMeta[] = [
  { id: 'overview', label: 'Le projet', file: 'projet', accent: '#C55532' },
  { id: 'story', label: 'Trame narrative', file: 'trame-narrative', accent: '#C4512F' },
  { id: 'characters', label: 'Personnages', file: 'personnages', accent: '#2E6658' },
  { id: 'places', label: 'Lieux', file: 'lieux', accent: '#3B6488' },
  { id: 'timeline', label: 'Chronologie', file: 'chronologie', accent: '#B17D26' },
  { id: 'notes', label: 'Carnet de notes', file: 'carnet-de-notes', accent: '#6C4472' },
];

export const SHARE_CARD_KINDS: Array<{ id: ShareCardKind; label: string; plural: string }> = [
  { id: 'scene', label: 'Scène', plural: 'Scènes' },
  { id: 'character', label: 'Personnage', plural: 'Personnages' },
  { id: 'place', label: 'Lieu', plural: 'Lieux' },
  { id: 'event', label: 'Événement', plural: 'Événements' },
  { id: 'note', label: 'Note', plural: 'Notes' },
];

export interface ShareItem {
  key: string;
  group: 'category' | 'card';
  category: ShareCategory;
  cardKind: ShareCardKind | null;
  id: string | null;
  label: string;
  meta: string;
  accent: string;
}

export interface ShareImage {
  key: string;
  itemKey: string;
  filename: string;
  page: number;
  pages: number;
  blob: Blob;
}

export function categoryKey(category: ShareCategory): string {
  return `cat:${category}`;
}

export function cardKey(kind: ShareCardKind, id: string): string {
  return `card:${kind}:${id}`;
}

export function sortedEventsChronological(events: StoryEvent[]): StoryEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date) || a.narrativePosition - b.narrativePosition);
}

export function sortedNotesForShare(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

/** Liste ordonnée des images proposées : une entrée par catégorie, puis une par carte. */
export function buildShareItems(project: Project): ShareItem[] {
  const items: ShareItem[] = [];
  const sorted = sortedChapters(project.chapters);
  const categoryCounts: Record<ShareCategory, string> = {
    overview: `${plural(project.acts.length, 'acte')} · ${plural(sorted.length, 'scène')}`,
    story: `${plural(sorted.length, 'scène')} · ${plural(project.acts.length, 'acte')}`,
    characters: `${plural(project.characters.length, 'personnage')} · ${plural(project.relations.length, 'lien')}`,
    places: plural(project.places.length, 'lieu'),
    timeline: plural(project.events.length, 'événement'),
    notes: plural(project.notes.length, 'note'),
  };
  for (const cat of SHARE_CATEGORIES) {
    items.push({
      key: categoryKey(cat.id),
      group: 'category',
      category: cat.id,
      cardKind: null,
      id: null,
      label: cat.label,
      meta: categoryCounts[cat.id],
      accent: cat.accent,
    });
  }
  for (const chapter of sorted) {
    const act = project.acts.find((item) => item.id === chapter.actId);
    items.push({
      key: cardKey('scene', chapter.id),
      group: 'card',
      category: 'story',
      cardKind: 'scene',
      id: chapter.id,
      label: `${String(chapter.order).padStart(2, '0')} · ${chapter.title}`,
      meta: `${STATUSES[chapter.status].label}${act ? ` · ${act.title.split('—')[0].trim()}` : ''}`,
      accent: act?.color ?? '#C4512F',
    });
  }
  for (const character of project.characters) {
    items.push({
      key: cardKey('character', character.id),
      group: 'card',
      category: 'characters',
      cardKind: 'character',
      id: character.id,
      label: character.name,
      meta: ROLES[character.role].label,
      accent: character.color || ROLES[character.role].color,
    });
  }
  for (const place of project.places) {
    items.push({
      key: cardKey('place', place.id),
      group: 'card',
      category: 'places',
      cardKind: 'place',
      id: place.id,
      label: place.name,
      meta: PLACE_TYPES[place.type].label,
      accent: place.color || PLACE_TYPES[place.type].color,
    });
  }
  for (const event of sortedEventsChronological(project.events)) {
    items.push({
      key: cardKey('event', event.id),
      group: 'card',
      category: 'timeline',
      cardKind: 'event',
      id: event.id,
      label: event.title,
      meta: `${formatShortEventDate(event)} · ${EVENT_TYPES[event.type].label}`,
      accent: EVENT_TYPES[event.type].color,
    });
  }
  for (const note of sortedNotesForShare(project.notes)) {
    items.push({
      key: cardKey('note', note.id),
      group: 'card',
      category: 'notes',
      cardKind: 'note',
      id: note.id,
      label: note.title,
      meta: `${NOTE_CATEGORIES[note.category].label}${note.pinned ? ' · épinglée' : ''}`,
      accent: NOTE_COLORS[note.color].accent,
    });
  }
  return items;
}

/** Focus et sélection par défaut quand on ouvre le partage depuis un bouton précis. */
export function shareItemsForTarget(
  project: Project,
  target: ShareTarget,
): { focusKey: string; selected: string[]; filter: ShareCardKind | 'all' } {
  const items = buildShareItems(project);
  const catKeys = items.filter((item) => item.group === 'category').map((item) => item.key);
  if (target.type === 'category') {
    const key = categoryKey(target.category);
    return { focusKey: key, selected: [key], filter: 'all' };
  }
  if (target.type === 'card') {
    const key = cardKey(target.kind, target.id);
    const exists = items.some((item) => item.key === key);
    return exists
      ? { focusKey: key, selected: [key], filter: target.kind }
      : { focusKey: categoryKey('overview'), selected: catKeys, filter: 'all' };
  }
  return { focusKey: categoryKey('overview'), selected: catKeys, filter: 'all' };
}

const STORY_COLUMN_SIZE = 6;
const STORY_COLUMNS_PER_PAGE = 3;
const SHEET_CAPACITY: Record<'characters' | 'places' | 'timeline' | 'notes', number> = {
  characters: 8,
  places: 6,
  timeline: 9,
  notes: 6,
};

export function countSharePages(project: Project, item: ShareItem): number {
  if (item.group === 'card') return 1;
  if (item.category === 'overview') return 1;
  if (item.category === 'story') {
    let columns = 0;
    for (const act of project.acts) {
      const count = project.chapters.filter((chapter) => chapter.actId === act.id).length;
      columns += Math.max(1, Math.ceil(count / STORY_COLUMN_SIZE));
    }
    return Math.max(1, Math.ceil(columns / STORY_COLUMNS_PER_PAGE));
  }
  const counts: Record<'characters' | 'places' | 'timeline' | 'notes', number> = {
    characters: project.characters.length,
    places: project.places.length,
    timeline: project.events.length,
    notes: project.notes.length,
  };
  return Math.max(1, Math.ceil(counts[item.category] / SHEET_CAPACITY[item.category]));
}

/* -------------------------------------------------------------------------- */
/* Outils canvas                                                              */
/* -------------------------------------------------------------------------- */

const W = 1200;
const H = 1500;
const PAD = 64;
const RIGHT = W - PAD;
const CONTENT_W = RIGHT - PAD;

const C = {
  bg: '#F4F0E7',
  surface: '#FFFDF8',
  soft: '#FAF6EE',
  tint: '#EFE9DC',
  line: '#E4DDCF',
  ink: '#20211C',
  inkSoft: '#57564D',
  muted: '#8B8578',
  accent: '#C55532',
};

const SERIF = "Fraunces, Georgia, 'Times New Roman', serif";
const SANS = "Manrope, -apple-system, 'Segoe UI', sans-serif";

type Ctx = CanvasRenderingContext2D;

interface TextStyle {
  w?: number;
  s?: number;
  serif?: boolean;
  italic?: boolean;
  color?: string;
  align?: CanvasTextAlign;
}

function fontCss(o: TextStyle): string {
  return `${o.italic ? 'italic ' : ''}${o.w ?? 500} ${o.s ?? 24}px ${o.serif ? SERIF : SANS}`;
}

function applyStyle(ctx: Ctx, o: TextStyle): void {
  ctx.font = fontCss(o);
  ctx.fillStyle = o.color ?? C.ink;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = 'alphabetic';
}

function txt(ctx: Ctx, value: string, x: number, y: number, o: TextStyle = {}): void {
  applyStyle(ctx, o);
  ctx.fillText(value, x, y);
}

function trackedWidth(ctx: Ctx, value: string, tracking: number): number {
  let width = 0;
  for (const ch of value) width += ctx.measureText(ch).width + tracking;
  return width - tracking;
}

function txtTracked(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  o: TextStyle & { tracking?: number } = {},
): void {
  const align = o.align ?? 'left';
  applyStyle(ctx, { ...o, align: 'left' });
  const tracking = o.tracking ?? 1.6;
  const total = trackedWidth(ctx, value, tracking);
  let cx = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  for (const ch of value) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + tracking;
  }
}

function fitEllipsis(ctx: Ctx, value: string, maxWidth: number): string {
  if (ctx.measureText(value).width <= maxWidth) return value;
  const chars = Array.from(value);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${chars.slice(0, mid).join('').trimEnd()}…`;
    if (ctx.measureText(candidate).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${chars.slice(0, lo).join('').trimEnd()}…`;
}

function txtFit(ctx: Ctx, value: string, x: number, y: number, maxWidth: number, o: TextStyle = {}): void {
  applyStyle(ctx, o);
  ctx.fillText(fitEllipsis(ctx, value, maxWidth), x, y);
}

function wrapLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  const blocks = text.replace(/\r/g, '').split(/\n+/);
  for (const block of blocks) {
    const words = block.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let line = '';
    for (const word of words) {
      if (ctx.measureText(word).width > maxWidth) {
        if (line) {
          out.push(line);
          line = '';
        }
        out.push(fitEllipsis(ctx, word, maxWidth));
        continue;
      }
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        if (line) out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/** Dessine un paragraphe (la première ligne est alignée sur `y`) et renvoie la ligne de base de la dernière ligne. */
function paragraph(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  o: TextStyle & { placeholder?: string } = {},
): number {
  const style: TextStyle = { ...o, align: 'left' };
  const clean = (text ?? '').trim();
  const limit = Math.max(1, maxLines);
  if (!clean) {
    applyStyle(ctx, { ...style, italic: true, color: C.muted });
    ctx.fillText(fitEllipsis(ctx, o.placeholder ?? '—', maxWidth), x, y);
    return y;
  }
  applyStyle(ctx, style);
  const all = wrapLines(ctx, clean, maxWidth);
  const lines = all.slice(0, limit);
  lines.forEach((line, index) => {
    const value =
      index === lines.length - 1 && all.length > lines.length ? fitEllipsis(ctx, `${line}…`, maxWidth) : line;
    ctx.fillText(value, x, y + index * lineHeight);
  });
  return y + (lines.length - 1) * lineHeight;
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function panel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  stroke: string | null = C.line,
  lineWidth = 1.5,
): void {
  rr(ctx, x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function rgba(hex: string, alpha: number): string {
  const raw = hex.replace('#', '');
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw.padEnd(6, '0').slice(0, 6);
  const value = parseInt(full, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface PillOpts {
  x: number;
  y: number;
  color: string;
  bg: string;
  size?: number;
  weight?: number;
  padX?: number;
  height?: number;
  caps?: boolean;
  align?: 'left' | 'right' | 'center';
  border?: string;
}

function pill(ctx: Ctx, label: string, o: PillOpts): number {
  const size = o.size ?? 17;
  const padX = o.padX ?? 15;
  const height = o.height ?? 36;
  const weight = o.weight ?? 800;
  const text = (o.caps ?? true) ? label.toUpperCase() : label;
  ctx.font = `${weight} ${size}px ${SANS}`;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2);
  const x0 = o.align === 'right' ? o.x - w : o.align === 'center' ? o.x - w / 2 : o.x;
  rr(ctx, x0, o.y, w, height, height / 2);
  ctx.fillStyle = o.bg;
  ctx.fill();
  if (o.border) {
    ctx.strokeStyle = o.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = o.color;
  ctx.font = `${weight} ${size}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + w / 2, o.y + height / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return w;
}

function tensionBars(
  ctx: Ctx,
  xRight: number,
  baselineY: number,
  value: number,
  color: string,
  total = 5,
  barW = 10,
  gap = 5,
  height = 24,
): void {
  const startX = xRight - (total * barW + (total - 1) * gap);
  for (let i = 0; i < total; i += 1) {
    const ratio = 0.42 + (i / Math.max(1, total - 1)) * 0.58;
    const barH = Math.max(4, height * ratio);
    rr(ctx, startX + i * (barW + gap), baselineY - barH, barW, barH, barW / 2);
    ctx.fillStyle = i < value ? color : '#E4DDCF';
    ctx.fill();
  }
}

function drawBrandMark(ctx: Ctx, x: number, y: number, size: number): void {
  panel(ctx, x, y, size, size, size * 0.28, '#1B2C27', null);
  ctx.save();
  ctx.translate(x + size * 0.12, y + size * 0.12);
  const scale = (size * 0.76) / 40;
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#F5EFE2';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9.5, 25.5);
  ctx.bezierCurveTo(15, 12, 24, 12, 31, 22);
  ctx.stroke();
  ctx.fillStyle = '#F5EFE2';
  ctx.beginPath();
  ctx.arc(9.5, 26, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E9835A';
  ctx.beginPath();
  ctx.arc(31, 22.5, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F5EFE2';
  ctx.beginPath();
  ctx.arc(20.5, 12.5, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function createFrame(
  project: Project,
  accent: string,
  kicker: string,
  bg: string = C.bg,
): { canvas: HTMLCanvasElement; ctx: Ctx } {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Le navigateur ne permet pas de dessiner les images.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (bg === C.bg) {
    const glow = ctx.createRadialGradient(W - 140, 0, 20, W - 140, 0, 760);
    glow.addColorStop(0, 'rgba(255,255,255,0.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 640);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, W, 12);
  drawBrandMark(ctx, PAD, 38, 50);
  txt(ctx, 'Trame', PAD + 64, 70, { w: 600, s: 36, serif: true, color: C.ink });
  txtTracked(ctx, 'ATELIER DE ROMAN', PAD + 64, 92, { w: 800, s: 11.5, color: C.muted, tracking: 2.4 });
  txtTracked(ctx, kicker.toUpperCase(), RIGHT, 62, { w: 800, s: 15, color: accent, tracking: 2, align: 'right' });
  applyStyle(ctx, { w: 600, s: 19, color: C.inkSoft, align: 'right' });
  ctx.fillText(fitEllipsis(ctx, project.title || 'Votre roman', 430), RIGHT, 90);
  ctx.textAlign = 'left';
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 122);
  ctx.lineTo(RIGHT, 122);
  ctx.stroke();
  return { canvas, ctx };
}

function drawFooter(ctx: Ctx, project: Project, rightText: string): void {
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, 1412);
  ctx.lineTo(RIGHT, 1412);
  ctx.stroke();
  txtTracked(ctx, 'TRAME — ATELIER DE ROMAN', PAD, 1446, { w: 800, s: 12.5, color: C.muted, tracking: 1.8 });
  let right = rightText ? rightText.toUpperCase() : project.title.toUpperCase();
  applyStyle(ctx, { w: 800, s: 12.5, color: C.muted });
  if (trackedWidth(ctx, right, 1.8) > 480) {
    let cut = right.length;
    while (cut > 1 && trackedWidth(ctx, `${right.slice(0, cut).trimEnd()}…`, 1.8) > 480) cut -= 1;
    right = `${right.slice(0, cut).trimEnd()}…`;
  }
  txtTracked(ctx, right, RIGHT, 1446, { w: 800, s: 12.5, color: C.muted, tracking: 1.8, align: 'right' });
}

/* -------------------------------------------------------------------------- */
/* Images : photos, illustrations SVG et avatars                              */
/* -------------------------------------------------------------------------- */

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const cached = imageCache.get(src);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

function svgToImage(markup: string, width: number, height: number): Promise<HTMLImageElement | null> {
  let svg = markup;
  if (!svg.includes('xmlns=')) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  svg = svg.replace('<svg', `<svg width="${width}" height="${height}"`);
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}

function drawCover(
  ctx: Ctx,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.5,
  focusX = 0.5,
): void {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) * focusX;
  const sy = (ih - sh) * focusY;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

async function drawPlaceArt(
  ctx: Ctx,
  place: Place,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  focusY = 0.5,
): Promise<void> {
  ctx.save();
  if (radius > 0) rr(ctx, x, y, w, h, radius);
  else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  ctx.clip();
  let drawn = false;
  if (place.image) {
    const img = await loadImage(place.image);
    if (img) {
      drawCover(ctx, img, x, y, w, h, focusY);
      drawn = true;
    }
  }
  if (!drawn) {
    const img = await svgToImage(renderToStaticMarkup(<PlaceArt place={place} />), 800, 500);
    if (img) {
      drawCover(ctx, img, x, y, w, h, focusY);
      drawn = true;
    }
  }
  if (!drawn) {
    const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
    gradient.addColorStop(0, rgba(place.color || '#3B6488', 0.25));
    gradient.addColorStop(1, rgba(place.color || '#3B6488', 0.68));
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

async function drawAvatar(
  ctx: Ctx,
  character: Pick<Character, 'name' | 'image' | 'color'>,
  cx: number,
  cy: number,
  r: number,
): Promise<void> {
  let img: HTMLImageElement | null = null;
  if (character.image) img = await loadImage(character.image);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (img) {
    drawCover(ctx, img, cx - r, cy - r, r * 2, r * 2, 0.35);
  } else {
    ctx.fillStyle = character.color || '#25594D';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    applyStyle(ctx, { w: 800, s: Math.round(r * 0.82), color: '#FFF9EF', align: 'center' });
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(character.name), cx, cy + r * 0.06);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,253,248,0.92)';
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.stroke();
}

async function drawBookCover(ctx: Ctx, project: Project, x: number, y: number, w: number, h: number): Promise<void> {
  ctx.save();
  rr(ctx, x, y, w, h, 16);
  ctx.clip();
  let drawn = false;
  if (project.coverImage) {
    const img = await loadImage(project.coverImage);
    if (img) {
      drawCover(ctx, img, x, y, w, h, 0.45);
      drawn = true;
    }
  }
  if (!drawn) {
    const img = await svgToImage(renderToStaticMarkup(<CoverArt theme={project.coverTheme} />), 480, 720);
    if (img) {
      drawCover(ctx, img, x, y, w, h, 0.5);
      drawn = true;
    } else {
      ctx.fillStyle = '#1B2C27';
      ctx.fillRect(x, y, w, h);
    }
  }
  const gradient = ctx.createLinearGradient(0, y + h * 0.42, 0, y + h);
  gradient.addColorStop(0, 'rgba(10,14,12,0)');
  gradient.addColorStop(1, 'rgba(10,14,12,0.78)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y + h * 0.42, w, h * 0.58);

  const innerW = w - 56;
  const size = 40;
  ctx.font = fontCss({ w: 600, s: size, serif: true });
  const titleLines = wrapLines(ctx, project.title || 'Votre titre', innerW).slice(-3);
  const lineH = 46;
  const lastBase = y + h - 78;
  const firstBase = lastBase - (titleLines.length - 1) * lineH;
  txtTracked(ctx, (project.genre || 'Roman').toUpperCase(), x + 28, Math.max(y + 40, firstBase - 36), {
    w: 800,
    s: 13.5,
    color: 'rgba(255,249,239,0.86)',
    tracking: 1.8,
  });
  titleLines.forEach((line, index) => {
    txt(ctx, line, x + 28, firstBase + index * lineH, { w: 600, s: size, serif: true, color: '#FFF9EF' });
  });
  txtTracked(ctx, 'TRAME', x + 28, y + h - 26, { w: 800, s: 13, color: 'rgba(255,249,239,0.82)', tracking: 3 });
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 16);
  ctx.stroke();
}

async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.all([
      document.fonts.load('600 64px Fraunces'),
      document.fonts.load('500 64px Fraunces'),
      document.fonts.load('400 64px Fraunces'),
      document.fonts.load('italic 400 32px Fraunces'),
      document.fonts.load('500 24px Manrope'),
      document.fonts.load('600 24px Manrope'),
      document.fonts.load('700 24px Manrope'),
      document.fonts.load('800 24px Manrope'),
    ]);
    await document.fonts.ready;
  } catch {
    /* Les polices système prennent le relais. */
  }
}

function drawSheetTitle(ctx: Ctx, title: string, subtitle: string, pageLabel = ''): void {
  txt(ctx, title, PAD, 218, { w: 600, s: 58, serif: true, color: C.ink });
  txt(ctx, subtitle, PAD, 258, { w: 600, s: 19, color: C.inkSoft });
  if (pageLabel) {
    pill(ctx, pageLabel, {
      x: RIGHT,
      y: 184,
      align: 'right',
      size: 16,
      height: 36,
      padX: 16,
      color: C.inkSoft,
      bg: C.tint,
      caps: false,
      weight: 700,
    });
  }
}

function drawEmptyState(ctx: Ctx, title: string, text: string): void {
  panel(ctx, PAD, 360, CONTENT_W, 620, 26, 'rgba(255,253,248,0.6)', C.line);
  const cx = W / 2;
  ctx.beginPath();
  ctx.arc(cx, 560, 46, 0, Math.PI * 2);
  ctx.fillStyle = C.tint;
  ctx.fill();
  ctx.strokeStyle = C.muted;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 16, 570);
  ctx.lineTo(cx + 16, 570);
  ctx.moveTo(cx, 554);
  ctx.lineTo(cx, 586);
  ctx.stroke();
  txt(ctx, title, cx, 674, { w: 600, s: 42, serif: true, align: 'center' });
  applyStyle(ctx, { w: 500, s: 21, color: C.inkSoft, align: 'center' });
  ctx.fillText(text, cx, 718);
  txt(ctx, 'Ajoutez du contenu dans Trame, puis partagez à nouveau.', cx, 756, {
    w: 500,
    s: 19,
    color: C.muted,
    align: 'center',
  });
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Le projet »                                                    */
/* -------------------------------------------------------------------------- */

async function renderOverviewSheet(project: Project): Promise<HTMLCanvasElement> {
  const { canvas, ctx } = createFrame(project, C.accent, 'Le projet');
  const sorted = sortedChapters(project.chapters);
  const progress = getProgress(project.chapters);

  // Couverture
  const coverX = PAD;
  const coverY = 172;
  const coverW = 380;
  const coverH = 570;
  await drawBookCover(ctx, project, coverX, coverY, coverW, coverH);

  // Colonne de droite : genre, titre, synopsis
  const rx = coverX + coverW + 48;
  const rw = RIGHT - rx;
  txtTracked(ctx, (project.genre || 'Roman').toUpperCase(), rx, 198, { w: 800, s: 16, color: C.accent, tracking: 2 });
  const titleText = project.title || 'Votre roman';
  let titleSize = 66;
  ctx.font = fontCss({ w: 600, s: titleSize, serif: true });
  let titleLines = wrapLines(ctx, titleText, rw);
  while (titleLines.length > 3 && titleSize > 44) {
    titleSize -= 4;
    ctx.font = fontCss({ w: 600, s: titleSize, serif: true });
    titleLines = wrapLines(ctx, titleText, rw);
  }
  const titleLh = Math.round(titleSize * 1.14);
  const firstTitleBase = 264;
  const shownTitle = titleLines.slice(0, 3);
  shownTitle.forEach((line, index) => {
    const value =
      index === shownTitle.length - 1 && titleLines.length > shownTitle.length
        ? fitEllipsis(ctx, `${line}…`, rw)
        : line;
    txt(ctx, value, rx, firstTitleBase + index * titleLh, { w: 600, s: titleSize, serif: true, color: C.ink });
  });
  const titleEnd = firstTitleBase + (shownTitle.length - 1) * titleLh;
  const synopsisStart = titleEnd + 46;
  const synopsisMax = Math.max(2, Math.floor((coverY + coverH + 14 - synopsisStart) / 38) + 1);
  paragraph(
    ctx,
    project.synopsis,
    rx,
    synopsisStart,
    rw,
    38,
    Math.min(8, synopsisMax),
    {
      w: 500,
      s: 24,
      color: C.inkSoft,
      placeholder: 'Aucun synopsis pour l’instant. Modifiez le projet pour ajouter quelques phrases sur votre histoire.',
    },
  );

  // Avancement + actes
  const rowTwoY = 800;
  const rowTwoH = 150;
  panel(ctx, PAD, rowTwoY, 520, rowTwoH, 20, C.surface);
  txtTracked(ctx, 'AVANCEMENT', PAD + 24, rowTwoY + 34, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  txt(ctx, `${progress.percent}%`, PAD + 24, rowTwoY + 84, { w: 600, s: 44, serif: true, color: C.ink });
  txt(
    ctx,
    progress.total === 0
      ? 'Aucune scène pour l’instant'
      : `${progress.done} scène${progress.done > 1 ? 's' : ''} terminée${progress.done > 1 ? 's' : ''} sur ${progress.total}`,
    PAD + 520 - 24,
    rowTwoY + 82,
    { w: 600, s: 16.5, color: C.inkSoft, align: 'right' },
  );
  rr(ctx, PAD + 24, rowTwoY + 106, 520 - 48, 10, 5);
  ctx.fillStyle = '#EDE6D9';
  ctx.fill();
  if (progress.percent > 0) {
    rr(ctx, PAD + 24, rowTwoY + 106, Math.max(10, ((520 - 48) * progress.percent) / 100), 10, 5);
    ctx.fillStyle = C.accent;
    ctx.fill();
  }

  const actsX = 612;
  const actsW = RIGHT - actsX;
  panel(ctx, actsX, rowTwoY, actsW, rowTwoH, 20, C.surface);
  txtTracked(ctx, 'LES ACTES', actsX + 24, rowTwoY + 34, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  if (project.acts.length === 0) {
    txt(ctx, 'Aucun acte pour l’instant.', actsX + 24, rowTwoY + 78, { w: 500, s: 18, italic: true, color: C.muted });
  } else {
    project.acts.slice(0, 3).forEach((act, index) => {
      const baseline = rowTwoY + 68 + index * 28;
      const count = sorted.filter((chapter) => chapter.actId === act.id).length;
      ctx.beginPath();
      ctx.arc(actsX + 31, baseline - 6, 6, 0, Math.PI * 2);
      ctx.fillStyle = act.color;
      ctx.fill();
      applyStyle(ctx, { w: 500, s: 19, serif: true, color: C.ink });
      ctx.fillText(fitEllipsis(ctx, act.title, actsW - 24 - 40 - 84), actsX + 46, baseline);
      txt(ctx, `${count} sc.`, actsX + actsW - 24, baseline, { w: 700, s: 15, color: C.muted, align: 'right' });
    });
    if (project.acts.length > 3) {
      txt(ctx, `+ ${project.acts.length - 3} autre${project.acts.length - 3 > 1 ? 's' : ''} acte${project.acts.length - 3 > 1 ? 's' : ''}`, actsX + actsW - 24, rowTwoY + 137, {
        w: 700,
        s: 14,
        color: C.muted,
        align: 'right',
      });
    }
  }

  // Chiffres clés
  const statsY = 974;
  const statsH = 132;
  const stats: Array<{ value: number; label: string }> = [
    { value: project.chapters.length, label: 'Scènes' },
    { value: project.characters.length, label: 'Personnages' },
    { value: project.places.length, label: 'Lieux' },
    { value: project.events.length, label: 'Événements' },
    { value: project.notes.length, label: 'Notes' },
  ];
  const gap = 14;
  const tileW = (CONTENT_W - gap * (stats.length - 1)) / stats.length;
  stats.forEach((stat, index) => {
    const x = PAD + index * (tileW + gap);
    panel(ctx, x, statsY, tileW, statsH, 18, C.surface);
    txt(ctx, String(stat.value), x + 20, statsY + 70, { w: 600, s: 46, serif: true, color: C.ink });
    txtTracked(ctx, stat.label.toUpperCase(), x + 20, statsY + 104, { w: 800, s: 12.5, color: C.muted, tracking: 1.6 });
  });

  // Personnages clés + lieux clés
  const rowFourY = 1130;
  const rowFourH = 242;
  const colW = 524;
  panel(ctx, PAD, rowFourY, colW, rowFourH, 20, C.surface);
  txtTracked(ctx, 'PERSONNAGES CLÉS', PAD + 24, rowFourY + 36, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  if (project.characters.length === 0) {
    txt(ctx, 'Aucun personnage pour l’instant.', PAD + 24, rowFourY + 82, { w: 500, s: 18, italic: true, color: C.muted });
  } else {
    for (let i = 0; i < Math.min(4, project.characters.length); i += 1) {
      const character = project.characters[i];
      const baseline = rowFourY + 74 + i * 42;
      await drawAvatar(ctx, character, PAD + 24 + 16, baseline - 6, 16);
      applyStyle(ctx, { w: 600, s: 19, color: C.ink });
      ctx.fillText(fitEllipsis(ctx, character.name, colW - 48 - 40 - 120), PAD + 24 + 44, baseline);
      txt(ctx, ROLES[character.role].label, PAD + colW - 24, baseline, {
        w: 700,
        s: 13.5,
        color: ROLES[character.role].color,
        align: 'right',
      });
    }
  }
  const colTwoX = PAD + colW + 24;
  panel(ctx, colTwoX, rowFourY, colW, rowFourH, 20, C.surface);
  txtTracked(ctx, 'LIEUX CLÉS', colTwoX + 24, rowFourY + 36, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  if (project.places.length === 0) {
    txt(ctx, 'Aucun lieu pour l’instant.', colTwoX + 24, rowFourY + 82, { w: 500, s: 18, italic: true, color: C.muted });
  } else {
    for (let i = 0; i < Math.min(4, project.places.length); i += 1) {
      const place = project.places[i];
      const baseline = rowFourY + 74 + i * 42;
      ctx.beginPath();
      ctx.arc(colTwoX + 24 + 8, baseline - 6, 8, 0, Math.PI * 2);
      ctx.fillStyle = place.color || PLACE_TYPES[place.type].color;
      ctx.fill();
      applyStyle(ctx, { w: 600, s: 19, color: C.ink });
      ctx.fillText(fitEllipsis(ctx, place.name, colW - 48 - 28 - 150), colTwoX + 24 + 28, baseline);
      txt(ctx, PLACE_TYPES[place.type].label, colTwoX + colW - 24, baseline, {
        w: 700,
        s: 13,
        color: PLACE_TYPES[place.type].color,
        align: 'right',
      });
    }
  }

  drawFooter(ctx, project, `${plural(sorted.length, 'scène')} · ${plural(project.characters.length, 'personnage')}`);
  return canvas;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Trame narrative »                                              */
/* -------------------------------------------------------------------------- */

async function renderStorySheets(project: Project): Promise<HTMLCanvasElement[]> {
  const sorted = sortedChapters(project.chapters);
  const columns: Array<{ act: Act; items: Chapter[]; part: number; parts: number }> = [];
  for (const act of project.acts) {
    const items = sorted.filter((chapter) => chapter.actId === act.id);
    const parts = chunk(items, STORY_COLUMN_SIZE);
    if (parts.length === 0) columns.push({ act, items: [], part: 1, parts: 1 });
    else parts.forEach((partItems, index) => columns.push({ act, items: partItems, part: index + 1, parts: parts.length }));
  }
  const totalPages = Math.max(1, Math.ceil(columns.length / STORY_COLUMNS_PER_PAGE));
  const sheets: HTMLCanvasElement[] = [];

  for (let p = 0; p < totalPages; p += 1) {
    const { canvas, ctx } = createFrame(project, '#C4512F', 'Trame narrative');
    drawSheetTitle(
      ctx,
      'La trame narrative',
      `${plural(sorted.length, 'scène')} · ${plural(project.acts.length, 'acte')}`,
      totalPages > 1 ? `${p + 1} / ${totalPages}` : '',
    );
    if (columns.length === 0) {
      drawEmptyState(ctx, 'Aucune scène', 'Posez une première scène pour dessiner la trame de votre histoire.');
      drawFooter(ctx, project, '');
      sheets.push(canvas);
      continue;
    }
    const colTop = 300;
    const colH = 1076;
    const colGap = 20;
    const colW = (CONTENT_W - colGap * (STORY_COLUMNS_PER_PAGE - 1)) / STORY_COLUMNS_PER_PAGE;
    const pageCols = columns.slice(p * STORY_COLUMNS_PER_PAGE, p * STORY_COLUMNS_PER_PAGE + STORY_COLUMNS_PER_PAGE);
    pageCols.forEach((col, index) => {
      const x = PAD + index * (colW + colGap);
      panel(ctx, x, colTop, colW, colH, 18, C.surface);
      ctx.save();
      rr(ctx, x, colTop, colW, colH, 18);
      ctx.clip();
      ctx.fillStyle = col.act.color;
      ctx.fillRect(x, colTop, colW, 7);
      ctx.restore();

      // En-tête de colonne
      pill(ctx, String(col.items.length), {
        x: x + colW - 14,
        y: colTop + 20,
        align: 'right',
        size: 13,
        height: 26,
        padX: 10,
        color: C.inkSoft,
        bg: C.tint,
        caps: false,
        weight: 800,
      });
      ctx.font = fontCss({ w: 600, s: 24, serif: true });
      const titleLines = wrapLines(ctx, col.act.title, colW - 28 - 46).slice(0, 2);
      titleLines.forEach((line, i) => {
        const value = i === titleLines.length - 1 ? fitEllipsis(ctx, line, colW - 28 - 46) : line;
        txt(ctx, value, x + 16, colTop + 46 + i * 29, { w: 600, s: 24, serif: true, color: C.ink });
      });
      if (col.parts > 1) {
        txtTracked(ctx, `SUITE ${col.part}/${col.parts}`, x + 16, colTop + 46 + (titleLines.length - 1) * 29 + 22, {
          w: 800,
          s: 11.5,
          color: col.act.color,
          tracking: 1.8,
        });
      }

      const cardsTop = colTop + 118;
      if (col.items.length === 0) {
        txt(ctx, 'Aucune scène', x + colW / 2, cardsTop + 96, { w: 500, s: 19, italic: true, color: C.muted, align: 'center' });
        txt(ctx, 'dans cet acte', x + colW / 2, cardsTop + 124, { w: 500, s: 16, italic: true, color: C.muted, align: 'center' });
        return;
      }
      col.items.forEach((chapter, cardIndex) => {
        const cy = cardsTop + cardIndex * 160;
        const cx = x + 12;
        const cw = colW - 24;
        panel(ctx, cx, cy, cw, 150, 14, C.soft, '#EEE7DA');
        txt(ctx, String(chapter.order).padStart(2, '0'), cx + 14, cy + 31, { w: 800, s: 15.5, color: col.act.color });
        const status = STATUSES[chapter.status];
        pill(ctx, status.label, {
          x: cx + cw - 12,
          y: cy + 12,
          align: 'right',
          size: 11.5,
          height: 24,
          padX: 9,
          color: status.color,
          bg: status.bg,
        });
        paragraph(ctx, chapter.title || 'Scène sans titre', cx + 14, cy + 68, cw - 28, 28, 2, {
          w: 600,
          s: 22.5,
          serif: true,
          color: C.ink,
        });
        txtFit(ctx, chapter.location || 'Lieu non précisé', cx + 14, cy + 133, cw - 28 - 76, {
          w: 600,
          s: 14,
          color: C.muted,
        });
        tensionBars(ctx, cx + cw - 14, cy + 135, chapter.tension, col.act.color, 5, 7, 3.5, 16);
      });
    });
    drawFooter(ctx, project, totalPages > 1 ? `Page ${p + 1} / ${totalPages}` : '');
    sheets.push(canvas);
  }
  return sheets;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Personnages »                                                  */
/* -------------------------------------------------------------------------- */

async function drawCharacterCell(
  ctx: Ctx,
  project: Project,
  character: Character,
  x: number,
  y: number,
  w: number,
  h: number,
): Promise<void> {
  panel(ctx, x, y, w, h, 18, C.surface);
  const role = ROLES[character.role];
  await drawAvatar(ctx, character, x + 72, y + h / 2, 48);
  const tx = x + 142;
  const tw = w - 142 - 22;
  txtFit(ctx, character.name, tx, y + 60, tw, { w: 600, s: 34, serif: true, color: C.ink });
  txtTracked(ctx, role.label.toUpperCase(), tx, y + 86, { w: 800, s: 12.5, color: role.color, tracking: 1.6 });
  paragraph(ctx, character.tagline || role.description || '', tx, y + 122, tw, 28, 2, {
    w: 500,
    s: 20,
    color: C.inkSoft,
  });
  const relationCount = project.relations.filter(
    (relation) => relation.fromId === character.id || relation.toId === character.id,
  ).length;
  txt(ctx, `${character.age ? `${character.age} · ` : ''}${plural(relationCount, 'lien')}`, tx, y + h - 24, {
    w: 700,
    s: 15.5,
    color: C.muted,
  });
}

async function renderCharacterSheets(project: Project): Promise<HTMLCanvasElement[]> {
  const characters = project.characters;
  const totalPages = Math.max(1, Math.ceil(characters.length / SHEET_CAPACITY.characters));
  const sheets: HTMLCanvasElement[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const { canvas, ctx } = createFrame(project, '#2E6658', 'Personnages');
    drawSheetTitle(
      ctx,
      'Les personnages',
      `${plural(characters.length, 'personnage')} · ${plural(project.relations.length, 'lien')}`,
      totalPages > 1 ? `${p + 1} / ${totalPages}` : '',
    );
    const slice = characters.slice(p * SHEET_CAPACITY.characters, (p + 1) * SHEET_CAPACITY.characters);
    if (characters.length === 0) {
      drawEmptyState(ctx, 'Aucun personnage', 'Donnez un visage et un désir à votre distribution.');
    } else {
      const colGap = 20;
      const rowGap = 16;
      const cellW = (CONTENT_W - colGap) / 2;
      const cellH = 260;
      for (let i = 0; i < slice.length; i += 1) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        await drawCharacterCell(ctx, project, slice[i], PAD + col * (cellW + colGap), 300 + row * (cellH + rowGap), cellW, cellH);
      }
    }
    drawFooter(ctx, project, totalPages > 1 ? `Page ${p + 1} / ${totalPages}` : '');
    sheets.push(canvas);
  }
  return sheets;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Lieux »                                                        */
/* -------------------------------------------------------------------------- */

async function drawPlaceCell(
  ctx: Ctx,
  project: Project,
  place: Place,
  x: number,
  y: number,
  w: number,
  h: number,
): Promise<void> {
  ctx.save();
  rr(ctx, x, y, w, h, 20);
  ctx.clip();
  ctx.fillStyle = C.surface;
  ctx.fillRect(x, y, w, h);
  const artH = 168;
  await drawPlaceArt(ctx, place, x, y, w, artH, 0);
  ctx.restore();
  rr(ctx, x, y, w, h, 20);
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const meta = PLACE_TYPES[place.type];
  txtFit(ctx, place.name, x + 22, y + 212, w - 44, { w: 600, s: 31, serif: true, color: C.ink });
  txtTracked(ctx, meta.label.toUpperCase(), x + 22, y + 238, { w: 800, s: 12, color: meta.color, tracking: 1.6 });
  paragraph(ctx, place.tagline || meta.description || '', x + 22, y + 270, w - 44, 26, 2, {
    w: 500,
    s: 18.5,
    color: C.inkSoft,
  });
  const sceneCount = project.chapters.filter((chapter) => chapter.placeId === place.id).length;
  const eventCount = project.events.filter((event) => event.placeId === place.id).length;
  txt(ctx, `${plural(sceneCount, 'scène')} · ${plural(eventCount, 'événement')}`, x + 22, y + h - 20, {
    w: 700,
    s: 14.5,
    color: C.muted,
  });
}

async function renderPlaceSheets(project: Project): Promise<HTMLCanvasElement[]> {
  const places = project.places;
  const totalPages = Math.max(1, Math.ceil(places.length / SHEET_CAPACITY.places));
  const sheets: HTMLCanvasElement[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const { canvas, ctx } = createFrame(project, '#3B6488', 'Lieux');
    drawSheetTitle(
      ctx,
      'Les lieux de l’histoire',
      `${plural(places.length, 'lieu')} · ${plural(new Set(places.map((place) => place.type)).size, 'type', 'types')}`,
      totalPages > 1 ? `${p + 1} / ${totalPages}` : '',
    );
    const slice = places.slice(p * SHEET_CAPACITY.places, (p + 1) * SHEET_CAPACITY.places);
    if (places.length === 0) {
      drawEmptyState(ctx, 'Aucun lieu', 'Posez vos décors sur la carte pour les retrouver ici.');
    } else {
      const colGap = 20;
      const rowGap = 18;
      const cellW = (CONTENT_W - colGap) / 2;
      const cellH = 350;
      for (let i = 0; i < slice.length; i += 1) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        await drawPlaceCell(ctx, project, slice[i], PAD + col * (cellW + colGap), 300 + row * (cellH + rowGap), cellW, cellH);
      }
    }
    drawFooter(ctx, project, totalPages > 1 ? `Page ${p + 1} / ${totalPages}` : '');
    sheets.push(canvas);
  }
  return sheets;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Chronologie »                                                  */
/* -------------------------------------------------------------------------- */

function renderTimelineSheets(project: Project): HTMLCanvasElement[] {
  const events = sortedEventsChronological(project.events);
  const totalPages = Math.max(1, Math.ceil(events.length / SHEET_CAPACITY.timeline));
  const sheets: HTMLCanvasElement[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const { canvas, ctx } = createFrame(project, '#B17D26', 'Chronologie');
    drawSheetTitle(
      ctx,
      'La chronologie',
      `${plural(events.length, 'événement')} · ${plural(project.characters.length, 'personnage')}`,
      totalPages > 1 ? `${p + 1} / ${totalPages}` : '',
    );
    const slice = events.slice(p * SHEET_CAPACITY.timeline, (p + 1) * SHEET_CAPACITY.timeline);
    if (events.length === 0) {
      drawEmptyState(ctx, 'Aucun événement', 'Datez les moments clés pour dérouler la chronologie de votre récit.');
    } else {
      const spineX = 196;
      ctx.strokeStyle = C.line;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(spineX, 318);
      ctx.lineTo(spineX, 300 + slice.length * 121 - 14);
      ctx.stroke();
      slice.forEach((event, index) => {
        const rowY = 300 + index * 121;
        const meta = EVENT_TYPES[event.type];
        const cy = rowY + 56;
        ctx.beginPath();
        ctx.arc(spineX, cy, 14, 0, Math.PI * 2);
        ctx.fillStyle = C.bg;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(spineX, cy, 8, 0, Math.PI * 2);
        ctx.fillStyle = meta.color;
        ctx.fill();
        // Date (colonne de gauche, alignée à droite)
        ctx.font = fontCss({ w: 700, s: 18, color: C.ink });
        const dateLines = wrapLines(ctx, formatShortEventDate(event), 156).slice(0, 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = C.ink;
        const dateBase = cy + 6 - (dateLines.length - 1) * 11;
        dateLines.forEach((line, i) => ctx.fillText(fitEllipsis(ctx, line, 156), spineX - 30, dateBase + i * 23));
        ctx.textAlign = 'left';

        const cardX = 224;
        const cardW = RIGHT - cardX;
        panel(ctx, cardX, rowY, cardW, 112, 16, C.surface);
        txtTracked(ctx, meta.label.toUpperCase(), cardX + 22, rowY + 32, { w: 800, s: 12, color: meta.color, tracking: 1.6 });
        txtFit(ctx, event.title, cardX + 22, rowY + 65, cardW - 44, { w: 600, s: 28, serif: true, color: C.ink });
        txtFit(
          ctx,
          event.description || event.location || '—',
          cardX + 22,
          rowY + 93,
          cardW - 44,
          { w: 500, s: 17.5, color: C.inkSoft },
        );
      });
    }
    drawFooter(ctx, project, totalPages > 1 ? `Page ${p + 1} / ${totalPages}` : '');
    sheets.push(canvas);
  }
  return sheets;
}

/* -------------------------------------------------------------------------- */
/* Catégorie « Carnet de notes »                                              */
/* -------------------------------------------------------------------------- */

function renderNoteSheets(project: Project): HTMLCanvasElement[] {
  const notes = sortedNotesForShare(project.notes);
  const totalPages = Math.max(1, Math.ceil(notes.length / SHEET_CAPACITY.notes));
  const pinned = notes.filter((note) => note.pinned).length;
  const sheets: HTMLCanvasElement[] = [];
  for (let p = 0; p < totalPages; p += 1) {
    const { canvas, ctx } = createFrame(project, '#6C4472', 'Carnet de notes');
    drawSheetTitle(
      ctx,
      'Le carnet de notes',
      `${plural(notes.length, 'note')}${pinned ? ` · ${pinned} épinglée${pinned > 1 ? 's' : ''}` : ''}`,
      totalPages > 1 ? `${p + 1} / ${totalPages}` : '',
    );
    const slice = notes.slice(p * SHEET_CAPACITY.notes, (p + 1) * SHEET_CAPACITY.notes);
    if (notes.length === 0) {
      drawEmptyState(ctx, 'Carnet vide', 'Notez une idée, une recherche ou une phrase à ne pas oublier.');
    } else {
      const colGap = 20;
      const rowGap = 18;
      const cellW = (CONTENT_W - colGap) / 2;
      const cellH = 350;
      slice.forEach((note, index) => {
        const x = PAD + (index % 2) * (cellW + colGap);
        const y = 300 + Math.floor(index / 2) * (cellH + rowGap);
        const palette = NOTE_COLORS[note.color];
        const category = NOTE_CATEGORIES[note.category];
        panel(ctx, x, y, cellW, cellH, 20, palette.bg, 'rgba(32,33,28,0.1)');
        ctx.beginPath();
        ctx.arc(x + 30, y + 32, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = category.color;
        ctx.fill();
        txtTracked(ctx, category.label.toUpperCase(), x + 44, y + 37, {
          w: 800,
          s: 12.5,
          color: category.color,
          tracking: 1.6,
        });
        if (note.pinned) {
          pill(ctx, 'Épinglée', {
            x: x + cellW - 22,
            y: y + 16,
            align: 'right',
            size: 12.5,
            height: 28,
            padX: 11,
            color: palette.accent,
            bg: 'rgba(255,253,248,0.72)',
            caps: false,
            weight: 800,
          });
        }
        paragraph(ctx, note.title || 'Note sans titre', x + 24, y + 88, cellW - 48, 37, 2, {
          w: 600,
          s: 31,
          serif: true,
          color: C.ink,
        });
        paragraph(ctx, note.content, x + 24, y + 164, cellW - 48, 30, 4, {
          w: 500,
          s: 20.5,
          color: '#35342D',
          placeholder: 'Note vide.',
        });
        txtFit(ctx, `Mise à jour le ${formatDateShort(timestampToIso(note.updatedAt))}`, x + 24, y + cellH - 22, cellW - 48, {
          w: 700,
          s: 14,
          color: palette.accent,
        });
      });
    }
    drawFooter(ctx, project, totalPages > 1 ? `Page ${p + 1} / ${totalPages}` : '');
    sheets.push(canvas);
  }
  return sheets;
}

/* -------------------------------------------------------------------------- */
/* Cartes seules                                                              */
/* -------------------------------------------------------------------------- */

async function renderSceneCard(project: Project, chapter: Chapter): Promise<HTMLCanvasElement> {
  const act = project.acts.find((item) => item.id === chapter.actId);
  const accent = act?.color ?? C.accent;
  const sorted = sortedChapters(project.chapters);
  const { canvas, ctx } = createFrame(project, accent, 'Trame narrative');
  drawFooter(ctx, project, `Scène ${chapter.order} sur ${sorted.length}`);

  const top = 186;
  txtTracked(ctx, `SCÈNE ${String(chapter.order).padStart(2, '0')} SUR ${sorted.length}`, PAD, top, {
    w: 800,
    s: 17,
    color: accent,
    tracking: 2,
  });
  const status = STATUSES[chapter.status];
  pill(ctx, status.label, {
    x: RIGHT,
    y: top - 28,
    align: 'right',
    size: 16,
    height: 38,
    padX: 17,
    color: status.color,
    bg: status.bg,
  });

  // Titre
  const titleText = chapter.title || 'Scène sans titre';
  let size = 68;
  ctx.font = fontCss({ w: 600, s: size, serif: true });
  let lines = wrapLines(ctx, titleText, CONTENT_W);
  while (lines.length > 3 && size > 44) {
    size -= 4;
    ctx.font = fontCss({ w: 600, s: size, serif: true });
    lines = wrapLines(ctx, titleText, CONTENT_W);
  }
  const lineH = Math.round(size * 1.12);
  const firstBase = top + 84;
  const shown = lines.slice(0, 3);
  shown.forEach((line, index) => {
    const value = index === shown.length - 1 && lines.length > shown.length ? fitEllipsis(ctx, `${line}…`, CONTENT_W) : line;
    txt(ctx, value, PAD, firstBase + index * lineH, { w: 600, s: size, serif: true, color: C.ink });
  });
  let cursor = firstBase + (shown.length - 1) * lineH;

  // Acte
  cursor += 44;
  ctx.beginPath();
  ctx.arc(PAD + 7, cursor - 7, 7, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  txtFit(ctx, act?.title ?? 'Sans acte', PAD + 26, cursor, CONTENT_W - 26, { w: 600, s: 22, color: C.inkSoft });

  const place = chapter.placeId ? project.places.find((item) => item.id === chapter.placeId) : undefined;

  // Visuel : image de la scène, sinon illustration du lieu associé
  const visualImage = chapter.image ? await loadImage(chapter.image) : null;
  if (visualImage) {
    const imageY = cursor + 24;
    const imageH = 320;
    ctx.save();
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.clip();
    drawCover(ctx, visualImage, PAD, imageY, CONTENT_W, imageH);
    ctx.restore();
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.strokeStyle = 'rgba(32,33,28,0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    cursor = imageY + imageH;
  } else if (place) {
    const imageY = cursor + 24;
    const imageH = 300;
    await drawPlaceArt(ctx, place, PAD, imageY, CONTENT_W, imageH, 22, 0.45);
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.strokeStyle = 'rgba(32,33,28,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    pill(ctx, place.name, {
      x: PAD + 20,
      y: imageY + imageH - 58,
      size: 15,
      height: 36,
      padX: 15,
      color: C.inkSoft,
      bg: 'rgba(255,253,248,0.92)',
      caps: false,
      weight: 700,
    });
    cursor = imageY + imageH;
  }

  // Résumé
  const summaryStart = cursor + 52;
  const maxSummary = Math.max(2, Math.min(10, Math.floor((1150 - 58 - summaryStart) / 38) + 1));
  const summaryEnd = paragraph(ctx, chapter.summary, PAD, summaryStart, CONTENT_W, 38, maxSummary, {
    w: 500,
    s: 25,
    color: C.inkSoft,
    placeholder: 'Pas encore de résumé.',
  });

  // Panneau d'informations : il s'étire sous le résumé et accueille la jauge de tension.
  const panelBottom = 1372;
  const infoY = Math.round(clamp(summaryEnd + 58, 470, 1150));
  const infoH = panelBottom - infoY;
  panel(ctx, PAD, infoY, CONTENT_W, infoH, 22, C.surface);
  const px = PAD + 28;
  const innerW = CONTENT_W - 56;
  const colTwo = px + Math.round(innerW * 0.56);
  txtTracked(ctx, 'LIEU', px, infoY + 40, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  txtFit(ctx, place?.name || chapter.location || '—', px, infoY + 76, colTwo - px - 24, {
    w: 600,
    s: 27,
    serif: true,
    color: C.ink,
  });
  txtTracked(ctx, 'POINT DE VUE', colTwo, infoY + 40, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  const pov = project.characters.find((character) => character.id === chapter.povId);
  txtFit(ctx, pov?.name ?? '—', colTwo, infoY + 76, RIGHT - 28 - colTwo, { w: 600, s: 27, serif: true, color: C.ink });

  ctx.strokeStyle = '#F0EAE0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, infoY + 102);
  ctx.lineTo(RIGHT - 28, infoY + 102);
  ctx.stroke();

  txtTracked(ctx, 'PERSONNAGES', px, infoY + 138, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  const people = chapter.characterIds
    .map((id) => project.characters.find((character) => character.id === id))
    .filter((character): character is Character => Boolean(character));
  const shownPeople = people.slice(0, 4);
  const avatarY = infoY + 182;
  let avatarX = px + 18;
  for (const person of shownPeople) {
    await drawAvatar(ctx, person, avatarX, avatarY, 18);
    avatarX += 44;
  }
  if (shownPeople.length === 0) {
    txt(ctx, 'Aucun personnage lié', px, avatarY + 7, { w: 500, s: 19, italic: true, color: C.muted });
  } else {
    const names = shownPeople.map((person) => person.name.split(' ')[0]).join(', ');
    const extra = people.length - shownPeople.length;
    txtFit(ctx, extra > 0 ? `${names} +${extra}` : names, avatarX + 4, avatarY + 7, colTwo - avatarX - 30, {
      w: 600,
      s: 19,
      color: C.inkSoft,
    });
  }

  txtTracked(ctx, 'TENSION', RIGHT - 28, infoY + 138, { w: 800, s: 13, color: C.muted, tracking: 1.8, align: 'right' });
  txt(ctx, `${chapter.tension}/5`, RIGHT - 28, avatarY + 8, { w: 800, s: 22, color: C.inkSoft, align: 'right' });
  tensionBars(ctx, RIGHT - 28 - 64, avatarY + 15, chapter.tension, accent, 5, 9, 4, 24);

  // Jauge de tension quand le panneau a de la place
  if (infoH >= 470) {
    ctx.strokeStyle = '#F0EAE0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, infoY + 224);
    ctx.lineTo(RIGHT - 28, infoY + 224);
    ctx.stroke();

    const zoneTop = infoY + 224;
    const zoneBottom = panelBottom - 30;
    const zoneH = zoneBottom - zoneTop;
    const tension = Math.max(1, Math.min(5, chapter.tension));
    const maxH = clamp(zoneH * 0.42, 80, 260);
    const groupH = maxH + 66;
    const startY = zoneTop + Math.max(12, (zoneH - groupH) / 2);
    txtTracked(ctx, 'INTENSITÉ DRAMATIQUE', px, startY + 14, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
    const barsBottom = startY + 58 + maxH;
    const barW = 54;
    const barGap = 16;
    const ratios = [0.34, 0.5, 0.67, 0.84, 1];
    for (let i = 0; i < 5; i += 1) {
      const barH = maxH * ratios[i];
      rr(ctx, px + i * (barW + barGap), barsBottom - barH, barW, barH, 14);
      ctx.fillStyle = i < tension ? accent : '#EDE6D9';
      ctx.fill();
    }
    const blockX = px + 5 * barW + 4 * barGap + 62;
    const centerY = startY + 58 + maxH / 2;
    applyStyle(ctx, { w: 800, s: 13, color: C.muted });
    const kicker = `SCÈNE ${String(chapter.order).padStart(2, '0')} SUR ${sorted.length}${act ? ` · ${act.title}` : ''}`.toUpperCase();
    ctx.fillText(fitEllipsis(ctx, kicker, RIGHT - 28 - blockX), blockX, centerY - 62);
    txt(ctx, String(tension), blockX, centerY + 22, { w: 600, s: 104, serif: true, color: C.ink });
    ctx.font = fontCss({ w: 600, s: 104, serif: true });
    const numberW = ctx.measureText(String(tension)).width;
    txt(ctx, '/ 5', blockX + numberW + 12, centerY + 22, { w: 700, s: 30, color: C.muted });
    const labels = ['', 'Tension légère', 'Tension contenue', 'Tension montante', 'Tension forte', 'Paroxysme'];
    txt(ctx, labels[tension], blockX, centerY + 64, { w: 400, s: 30, serif: true, italic: true, color: accent });
  }

  return canvas;
}

function drawQuoteBlock(
  ctx: Ctx,
  o: { x: number; y: number; w: number; h: number; label: string; text: string; accent: string; placeholder: string },
): void {
  panel(ctx, o.x, o.y, o.w, o.h, 20, C.surface);
  ctx.save();
  rr(ctx, o.x, o.y, o.w, o.h, 20);
  ctx.clip();
  ctx.fillStyle = o.accent;
  ctx.fillRect(o.x, o.y, 7, o.h);
  ctx.restore();
  txtTracked(ctx, o.label, o.x + 32, o.y + 42, { w: 800, s: 14, color: o.accent, tracking: 1.8 });
  paragraph(ctx, o.text, o.x + 32, o.y + 86, o.w - 62, 35, 4, {
    w: 400,
    s: 24,
    serif: true,
    italic: true,
    color: C.ink,
    placeholder: o.placeholder,
  });
}

function drawRelationChips(ctx: Ctx, project: Project, character: Character, x: number, y: number, maxW: number): void {
  const relations = project.relations.filter(
    (relation) => relation.fromId === character.id || relation.toId === character.id,
  );
  if (relations.length === 0) {
    txt(ctx, 'Aucun lien pour l’instant.', x, y + 28, { w: 500, s: 19, italic: true, color: C.muted });
    return;
  }
  let cx = x;
  let cy = y;
  for (const relation of relations.slice(0, 6)) {
    const meta = RELATION_TYPES[relation.type];
    const other = project.characters.find(
      (item) => item.id === (relation.fromId === character.id ? relation.toId : relation.fromId),
    );
    const label = `${relation.label || meta.label}${other ? ` · ${other.name.split(' ')[0]}` : ''}`;
    ctx.font = `${700} 15px ${SANS}`;
    const w = Math.ceil(ctx.measureText(label).width) + 26 + 24;
    if (cx + w > x + maxW) {
      cx = x;
      cy += 40;
    }
    if (cy > y + 40) break;
    rr(ctx, cx, cy, w, 34, 17);
    ctx.fillStyle = meta.bg;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 15, cy + 17, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = meta.color;
    ctx.fill();
    txt(ctx, label, cx + 26, cy + 22, { w: 700, s: 15, color: meta.color });
    cx += w + 8;
  }
}

async function renderCharacterCard(project: Project, character: Character): Promise<HTMLCanvasElement> {
  const role = ROLES[character.role];
  const accent = character.color || role.color;
  const { canvas, ctx } = createFrame(project, accent, 'Personnages');
  drawFooter(ctx, project, 'Fiche personnage');

  // Portrait ou monogramme
  const hx = PAD;
  const hy = 176;
  const hw = CONTENT_W;
  const hh = 420;
  ctx.save();
  rr(ctx, hx, hy, hw, hh, 26);
  ctx.clip();
  const img = character.image ? await loadImage(character.image) : null;
  if (img) {
    drawCover(ctx, img, hx, hy, hw, hh, 0.3);
  } else {
    const gradient = ctx.createLinearGradient(hx, hy, hx + hw, hy + hh);
    gradient.addColorStop(0, rgba(accent, 0.14));
    gradient.addColorStop(1, rgba(accent, 0.52));
    ctx.fillStyle = gradient;
    ctx.fillRect(hx, hy, hw, hh);
    ctx.fillStyle = rgba(accent, 0.12);
    ctx.beginPath();
    ctx.arc(hx + hw - 130, hy + 70, 170, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx + 70, hy + hh - 20, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(hx + hw / 2, hy + hh / 2, 126, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,253,248,0.84)';
    ctx.fill();
    applyStyle(ctx, { w: 600, s: 128, serif: true, color: accent, align: 'center' });
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(character.name), hx + hw / 2, hy + hh / 2 + 8);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  rr(ctx, hx, hy, hw, hh, 26);
  ctx.strokeStyle = 'rgba(32,33,28,0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  pill(ctx, role.label, { x: hx + 24, y: hy + 24, size: 17, height: 40, padX: 18, color: role.color, bg: role.bg });
  if (character.age) {
    pill(ctx, character.age, {
      x: hx + hw - 24,
      y: hy + 24,
      align: 'right',
      size: 17,
      height: 40,
      padX: 18,
      color: C.inkSoft,
      bg: 'rgba(255,253,248,0.93)',
      caps: false,
      weight: 700,
    });
  }

  // Nom et accroche
  let nameSize = 74;
  ctx.font = fontCss({ w: 600, s: nameSize, serif: true });
  while (ctx.measureText(character.name).width > CONTENT_W && nameSize > 40) {
    nameSize -= 4;
    ctx.font = fontCss({ w: 600, s: nameSize, serif: true });
  }
  txt(ctx, character.name, PAD, 684, { w: 600, s: nameSize, serif: true, color: C.ink });
  txtFit(ctx, character.tagline || role.description || '', PAD, 730, CONTENT_W, {
    w: 400,
    s: 32,
    serif: true,
    italic: true,
    color: role.color,
  });

  // Traits
  let chipX = PAD;
  const chipY = 754;
  for (const trait of character.traits.slice(0, 5)) {
    ctx.font = `${600} 17px ${SANS}`;
    const tw = Math.ceil(ctx.measureText(trait).width) + 30;
    if (chipX + tw > RIGHT) break;
    pill(ctx, trait, {
      x: chipX,
      y: chipY,
      size: 17,
      height: 36,
      padX: 15,
      color: C.inkSoft,
      bg: C.surface,
      caps: false,
      border: C.line,
      weight: 600,
    });
    chipX += tw + 10;
  }

  // Description
  paragraph(ctx, character.description, PAD, 850, CONTENT_W, 38, 4, {
    w: 500,
    s: 25,
    color: C.inkSoft,
    placeholder: 'Pas encore de description.',
  });

  // Motivation et secret
  drawQuoteBlock(ctx, {
    x: PAD,
    y: 1010,
    w: 524,
    h: 226,
    label: 'MOTIVATION',
    text: character.motivation,
    accent: role.color,
    placeholder: 'Aucune motivation renseignée.',
  });
  drawQuoteBlock(ctx, {
    x: PAD + 524 + 24,
    y: 1010,
    w: 524,
    h: 226,
    label: 'SECRET',
    text: character.secret,
    accent: '#6C4472',
    placeholder: 'Aucun secret renseigné.',
  });

  // Arc de transformation et relations
  txtTracked(ctx, 'ARC DE TRANSFORMATION', PAD, 1272, { w: 800, s: 13.5, color: C.muted, tracking: 1.8 });
  paragraph(ctx, character.arc, PAD, 1306, 524, 28, 2, {
    w: 500,
    s: 20,
    color: C.inkSoft,
    placeholder: 'Aucun arc défini.',
  });
  txtTracked(ctx, 'RELATIONS', PAD + 524 + 24, 1272, { w: 800, s: 13.5, color: C.muted, tracking: 1.8 });
  drawRelationChips(ctx, project, character, PAD + 524 + 24, 1286, 524);

  return canvas;
}

async function renderPlaceCard(project: Project, place: Place): Promise<HTMLCanvasElement> {
  const meta = PLACE_TYPES[place.type];
  const accent = place.color || meta.color;
  const { canvas, ctx } = createFrame(project, accent, 'Lieux');
  drawFooter(ctx, project, 'Fiche lieu');

  const artX = PAD;
  const artY = 176;
  const artW = CONTENT_W;
  const artH = 470;
  await drawPlaceArt(ctx, place, artX, artY, artW, artH, 26);
  rr(ctx, artX, artY, artW, artH, 26);
  ctx.strokeStyle = 'rgba(32,33,28,0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  pill(ctx, meta.label, {
    x: artX + 22,
    y: artY + 22,
    size: 16,
    height: 38,
    padX: 16,
    color: meta.color,
    bg: 'rgba(255,253,248,0.94)',
  });

  let nameSize = 72;
  ctx.font = fontCss({ w: 600, s: nameSize, serif: true });
  while (ctx.measureText(place.name).width > CONTENT_W && nameSize > 40) {
    nameSize -= 4;
    ctx.font = fontCss({ w: 600, s: nameSize, serif: true });
  }
  txt(ctx, place.name, PAD, 726, { w: 600, s: nameSize, serif: true, color: C.ink });
  txtFit(ctx, place.tagline || meta.description || '', PAD, 772, CONTENT_W, {
    w: 400,
    s: 30,
    serif: true,
    italic: true,
    color: C.inkSoft,
  });
  paragraph(ctx, place.description, PAD, 822, CONTENT_W, 38, 5, {
    w: 500,
    s: 25,
    color: C.inkSoft,
    placeholder: 'Pas encore de description.',
  });

  // Ambiance
  const ambY = 1014;
  const ambH = 126;
  panel(ctx, PAD, ambY, CONTENT_W, ambH, 20, C.surface);
  ctx.save();
  rr(ctx, PAD, ambY, CONTENT_W, ambH, 20);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(PAD, ambY, 7, ambH);
  ctx.restore();
  txtTracked(ctx, 'AMBIANCE', PAD + 32, ambY + 38, { w: 800, s: 14, color: accent, tracking: 1.8 });
  paragraph(ctx, place.ambiance, PAD + 32, ambY + 76, CONTENT_W - 62, 34, 2, {
    w: 400,
    s: 24,
    serif: true,
    italic: true,
    color: C.ink,
    placeholder: 'Aucune ambiance décrite.',
  });

  // Personnages liés
  txtTracked(ctx, 'PERSONNAGES LIÉS', PAD, 1180, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  const linked = place.characterIds
    .map((id) => project.characters.find((character) => character.id === id))
    .filter((character): character is Character => Boolean(character));
  const avatarY = 1220;
  if (linked.length === 0) {
    txt(ctx, 'Aucun personnage lié.', PAD, avatarY + 6, { w: 500, s: 19, italic: true, color: C.muted });
  } else {
    const shown = linked.slice(0, 5);
    let ax = PAD + 19;
    for (const person of shown) {
      await drawAvatar(ctx, person, ax, avatarY, 19);
      ax += 46;
    }
    const names = shown.map((person) => person.name.split(' ')[0]).join(', ');
    const extra = linked.length - shown.length;
    txtFit(ctx, extra > 0 ? `${names} +${extra}` : names, ax + 4, avatarY + 7, RIGHT - ax - 10, {
      w: 600,
      s: 19,
      color: C.inkSoft,
    });
  }

  // Compteurs
  const sceneCount = project.chapters.filter((chapter) => chapter.placeId === place.id).length;
  const eventCount = project.events.filter((event) => event.placeId === place.id).length;
  const tileY = 1262;
  const tileH = 84;
  const tiles: Array<{ value: number; label: string }> = [
    { value: sceneCount, label: 'Scènes sur place' },
    { value: eventCount, label: 'Événements sur place' },
  ];
  tiles.forEach((tile, index) => {
    const x = PAD + index * (524 + 24);
    panel(ctx, x, tileY, 524, tileH, 16, C.surface);
    txt(ctx, String(tile.value), x + 24, tileY + 58, { w: 600, s: 38, serif: true, color: C.ink });
    txtTracked(ctx, tile.label.toUpperCase(), x + 84, tileY + 50, { w: 800, s: 13, color: C.muted, tracking: 1.6 });
  });

  return canvas;
}

async function renderEventCard(project: Project, event: StoryEvent): Promise<HTMLCanvasElement> {
  const meta = EVENT_TYPES[event.type];
  const accent = meta.color;
  const { canvas, ctx } = createFrame(project, accent, 'Chronologie');
  drawFooter(ctx, project, 'Fiche événement');

  const top = 186;
  txtFit(ctx, formatEventDate(event), PAD, top, RIGHT - PAD - 180, { w: 700, s: 22, color: C.inkSoft });
  pill(ctx, meta.label, {
    x: RIGHT,
    y: top - 28,
    align: 'right',
    size: 16,
    height: 38,
    padX: 17,
    color: meta.color,
    bg: meta.bg,
  });

  const titleText = event.title || 'Événement sans titre';
  let size = 66;
  ctx.font = fontCss({ w: 600, s: size, serif: true });
  let lines = wrapLines(ctx, titleText, CONTENT_W);
  while (lines.length > 3 && size > 44) {
    size -= 4;
    ctx.font = fontCss({ w: 600, s: size, serif: true });
    lines = wrapLines(ctx, titleText, CONTENT_W);
  }
  const lineH = Math.round(size * 1.12);
  const firstBase = top + 84;
  const shown = lines.slice(0, 3);
  shown.forEach((line, index) => {
    const value = index === shown.length - 1 && lines.length > shown.length ? fitEllipsis(ctx, `${line}…`, CONTENT_W) : line;
    txt(ctx, value, PAD, firstBase + index * lineH, { w: 600, s: size, serif: true, color: C.ink });
  });
  let cursor = firstBase + (shown.length - 1) * lineH;

  const place = event.placeId ? project.places.find((item) => item.id === event.placeId) : undefined;

  // Visuel : image de l'événement, sinon illustration du lieu associé
  const visualImage = event.image ? await loadImage(event.image) : null;
  if (visualImage) {
    const imageY = cursor + 44;
    const imageH = 300;
    ctx.save();
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.clip();
    drawCover(ctx, visualImage, PAD, imageY, CONTENT_W, imageH);
    ctx.restore();
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.strokeStyle = 'rgba(32,33,28,0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    cursor = imageY + imageH;
  } else if (place) {
    const imageY = cursor + 44;
    const imageH = 280;
    await drawPlaceArt(ctx, place, PAD, imageY, CONTENT_W, imageH, 22, 0.45);
    rr(ctx, PAD, imageY, CONTENT_W, imageH, 22);
    ctx.strokeStyle = 'rgba(32,33,28,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    pill(ctx, place.name, {
      x: PAD + 20,
      y: imageY + imageH - 58,
      size: 15,
      height: 36,
      padX: 15,
      color: C.inkSoft,
      bg: 'rgba(255,253,248,0.92)',
      caps: false,
      weight: 700,
    });
    cursor = imageY + imageH;
  }

  const descStart = cursor + 54;
  const maxDesc = Math.max(2, Math.min(10, Math.floor((1130 - 54 - descStart) / 39) + 1));
  const descEnd = paragraph(ctx, event.description, PAD, descStart, CONTENT_W, 39, maxDesc, {
    w: 500,
    s: 25,
    color: C.inkSoft,
    placeholder: 'Pas encore de description.',
  });

  const panelBottom = 1372;
  const panelY = Math.round(clamp(descEnd + 58, 480, 1130));
  const panelH = panelBottom - panelY;
  panel(ctx, PAD, panelY, CONTENT_W, panelH, 22, C.surface);
  const px = PAD + 28;
  const colTwo = px + 524;
  const chapter = project.chapters.find((item) => item.id === event.chapterId);

  txtTracked(ctx, 'LIEU', px, panelY + 42, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  txtFit(ctx, place?.name || event.location || '—', px, panelY + 78, 524 - 52, { w: 600, s: 26, serif: true, color: C.ink });
  txtTracked(ctx, 'SCÈNE LIÉE', colTwo, panelY + 42, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  txtFit(ctx, chapter ? `${String(chapter.order).padStart(2, '0')} · ${chapter.title}` : '—', colTwo, panelY + 78, RIGHT - 28 - colTwo, {
    w: 600,
    s: 26,
    serif: true,
    color: C.ink,
  });

  ctx.strokeStyle = '#F0EAE0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px, panelY + 104);
  ctx.lineTo(RIGHT - 28, panelY + 104);
  ctx.stroke();

  txtTracked(ctx, 'PERSONNAGES', px, panelY + 144, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  const people = event.characterIds
    .map((id) => project.characters.find((character) => character.id === id))
    .filter((character): character is Character => Boolean(character));
  const shownPeople = people.slice(0, 4);
  const avatarY = panelY + 192;
  let avatarX = px + 17;
  for (const person of shownPeople) {
    await drawAvatar(ctx, person, avatarX, avatarY, 17);
    avatarX += 42;
  }
  if (shownPeople.length === 0) {
    txt(ctx, 'Aucun personnage lié', px, avatarY + 7, { w: 500, s: 19, italic: true, color: C.muted });
  } else {
    const names = shownPeople.map((person) => person.name.split(' ')[0]).join(', ');
    const extra = people.length - shownPeople.length;
    txtFit(ctx, extra > 0 ? `${names} +${extra}` : names, avatarX + 4, avatarY + 7, colTwo - avatarX - 30, {
      w: 600,
      s: 19,
      color: C.inkSoft,
    });
  }

  txtTracked(ctx, 'POSITION DANS LE RÉCIT', colTwo, panelY + 144, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
  txt(ctx, `Découvert en position ${event.narrativePosition}`, colTwo, panelY + 186, {
    w: 600,
    s: 23,
    serif: true,
    color: C.ink,
  });

  // Frise chronologique quand le panneau a de la place
  if (panelH >= 470) {
    ctx.strokeStyle = '#F0EAE0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, panelY + 226);
    ctx.lineTo(RIGHT - 28, panelY + 226);
    ctx.stroke();

    const zoneTop = panelY + 226;
    const zoneBottom = panelBottom - 30;
    const zoneH = zoneBottom - zoneTop;
    const centerY = zoneTop + zoneH / 2 - 10;
    const chronological = sortedEventsChronological(project.events);
    const total = chronological.length;
    const currentIndex = chronological.findIndex((item) => item.id === event.id);
    const rank = currentIndex >= 0 ? currentIndex + 1 : 1;
    txtTracked(ctx, 'SUR LA FRISE CHRONOLOGIQUE', px, centerY - 56, { w: 800, s: 13, color: C.muted, tracking: 1.8 });
    const trackLeft = px + 16;
    const trackRight = RIGHT - 28 - 16;
    const trackY = centerY + 2;
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(trackLeft, trackY);
    ctx.lineTo(trackRight, trackY);
    ctx.stroke();
    if (total > 0 && total <= 24) {
      chronological.forEach((item, index) => {
        const x = total === 1 ? (trackLeft + trackRight) / 2 : trackLeft + (index * (trackRight - trackLeft)) / (total - 1);
        const color = EVENT_TYPES[item.type].color;
        if (index === currentIndex) {
          ctx.beginPath();
          ctx.arc(x, trackY, 17, 0, Math.PI * 2);
          ctx.fillStyle = rgba(accent, 0.16);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(x, trackY, 10, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.fill();
          ctx.strokeStyle = C.surface;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, trackY, 10, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x, trackY, 7, 0, Math.PI * 2);
          ctx.fillStyle = rgba(color, 0.55);
          ctx.fill();
          ctx.strokeStyle = C.surface;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, trackY, 7, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
    }
    if (total > 0) {
      txt(ctx, formatShortEventDate(chronological[0]), trackLeft, trackY + 38, { w: 700, s: 15, color: C.muted });
      txt(ctx, formatShortEventDate(chronological[total - 1]), trackRight, trackY + 38, {
        w: 700,
        s: 15,
        color: C.muted,
        align: 'right',
      });
    }
    txt(ctx, `${rank === 1 ? '1er' : `${rank}e`} événement sur ${total} dans l’ordre de l’histoire`, px, trackY + 86, {
      w: 600,
      s: 28,
      serif: true,
      color: C.ink,
    });
  }

  return canvas;
}

async function renderNoteCard(project: Project, note: Note): Promise<HTMLCanvasElement> {
  const category = NOTE_CATEGORIES[note.category];
  const palette = NOTE_COLORS[note.color];
  const accent = palette.accent;
  const { canvas, ctx } = createFrame(project, accent, 'Carnet de notes', palette.bg);
  drawFooter(ctx, project, `Mise à jour le ${formatDateShort(timestampToIso(note.updatedAt))}`);

  ctx.beginPath();
  ctx.arc(PAD + 8, 190, 7, 0, Math.PI * 2);
  ctx.fillStyle = category.color;
  ctx.fill();
  txtTracked(ctx, category.label.toUpperCase(), PAD + 28, 197, { w: 800, s: 17, color: category.color, tracking: 2 });
  if (note.pinned) {
    pill(ctx, 'Épinglée', {
      x: RIGHT,
      y: 172,
      align: 'right',
      size: 16,
      height: 38,
      padX: 17,
      color: accent,
      bg: 'rgba(255,253,248,0.82)',
      caps: false,
      border: rgba(accent, 0.28),
    });
  }

  const titleText = note.title || 'Note sans titre';
  let size = 68;
  ctx.font = fontCss({ w: 600, s: size, serif: true });
  let lines = wrapLines(ctx, titleText, CONTENT_W);
  while (lines.length > 3 && size > 44) {
    size -= 4;
    ctx.font = fontCss({ w: 600, s: size, serif: true });
    lines = wrapLines(ctx, titleText, CONTENT_W);
  }
  const lineH = Math.round(size * 1.12);
  const firstBase = 290;
  const shown = lines.slice(0, 3);
  shown.forEach((line, index) => {
    const value = index === shown.length - 1 && lines.length > shown.length ? fitEllipsis(ctx, `${line}…`, CONTENT_W) : line;
    txt(ctx, value, PAD, firstBase + index * lineH, { w: 600, s: size, serif: true, color: C.ink });
  });
  let cursor = firstBase + (shown.length - 1) * lineH;
  cursor += 34;
  rr(ctx, PAD, cursor, 76, 5, 2.5);
  ctx.fillStyle = accent;
  ctx.fill();
  cursor += 54;

  const contentStart = cursor;
  const maxLines = Math.max(3, Math.min(16, Math.floor((1262 - contentStart) / 44) + 1));
  const contentEnd = paragraph(ctx, note.content, PAD, contentStart, CONTENT_W, 44, maxLines, {
    w: 500,
    s: 27,
    color: '#2C2B25',
    placeholder: 'Note vide.',
  });
  // Lignes de papier pour prolonger les notes courtes
  if (contentEnd + 58 <= 1256) {
    ctx.strokeStyle = rgba('#20211C', 0.075);
    ctx.lineWidth = 1.5;
    for (let lineY = contentEnd + 58; lineY <= 1256; lineY += 44) {
      ctx.beginPath();
      ctx.moveTo(PAD, lineY);
      ctx.lineTo(RIGHT, lineY);
      ctx.stroke();
    }
  }

  // Lien éventuel
  let linkLabel = '';
  if (note.linkedType === 'chapter') {
    const chapter = project.chapters.find((item) => item.id === note.linkedId);
    if (chapter) linkLabel = `Scène ${String(chapter.order).padStart(2, '0')} · ${chapter.title}`;
  } else if (note.linkedType === 'character') {
    const character = project.characters.find((item) => item.id === note.linkedId);
    if (character) linkLabel = character.name;
  }
  if (linkLabel) {
    pill(ctx, `Lié à ${linkLabel}`, {
      x: PAD,
      y: 1300,
      size: 16,
      height: 38,
      padX: 17,
      color: C.inkSoft,
      bg: 'rgba(255,253,248,0.78)',
      caps: false,
      weight: 700,
      border: rgba(accent, 0.22),
    });
  }

  return canvas;
}

async function renderCard(project: Project, kind: ShareCardKind, id: string): Promise<HTMLCanvasElement | null> {
  switch (kind) {
    case 'scene': {
      const chapter = project.chapters.find((item) => item.id === id);
      return chapter ? renderSceneCard(project, chapter) : null;
    }
    case 'character': {
      const character = project.characters.find((item) => item.id === id);
      return character ? renderCharacterCard(project, character) : null;
    }
    case 'place': {
      const place = project.places.find((item) => item.id === id);
      return place ? renderPlaceCard(project, place) : null;
    }
    case 'event': {
      const event = project.events.find((item) => item.id === id);
      return event ? renderEventCard(project, event) : null;
    }
    case 'note': {
      const note = project.notes.find((item) => item.id === id);
      return note ? renderNoteCard(project, note) : null;
    }
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Génération                                                                 */
/* -------------------------------------------------------------------------- */

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Impossible de créer l’image.'));
    }, 'image/png');
  });
}

/** Crée les images PNG d'une entrée (catégorie paginée ou carte seule). */
export async function renderShareItem(project: Project, item: ShareItem): Promise<ShareImage[]> {
  await ensureFonts();
  const slug = slugify(project.title);
  const results: Array<{ canvas: HTMLCanvasElement; key: string; filename: string }> = [];

  if (item.group === 'category') {
    const meta = SHARE_CATEGORIES.find((cat) => cat.id === item.category) ?? SHARE_CATEGORIES[0];
    const nameFor = (index: number, total: number) =>
      `trame-${slug}-${meta.file}${total > 1 ? `-${index + 1}-sur-${total}` : ''}.png`;
    let sheets: HTMLCanvasElement[];
    switch (item.category) {
      case 'overview':
        sheets = [await renderOverviewSheet(project)];
        break;
      case 'story':
        sheets = await renderStorySheets(project);
        break;
      case 'characters':
        sheets = await renderCharacterSheets(project);
        break;
      case 'places':
        sheets = await renderPlaceSheets(project);
        break;
      case 'timeline':
        sheets = renderTimelineSheets(project);
        break;
      case 'notes':
      default:
        sheets = renderNoteSheets(project);
        break;
    }
    sheets.forEach((canvas, index) => {
      results.push({ canvas, key: `${item.key}:${index}`, filename: nameFor(index, sheets.length) });
    });
  } else {
    const kind = item.cardKind ?? 'scene';
    const canvas = await renderCard(project, kind, item.id ?? '');
    if (!canvas) throw new Error('Cette carte n’existe plus dans le projet.');
    results.push({
      canvas,
      key: `${item.key}:0`,
      filename: `trame-${slug}-carte-${kind}-${slugify(item.label)}.png`,
    });
  }

  const images: ShareImage[] = [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    const blob = await canvasToBlob(result.canvas);
    images.push({
      key: result.key,
      itemKey: item.key,
      filename: result.filename,
      page: index + 1,
      pages: results.length,
      blob,
    });
  }
  return images;
}

/* -------------------------------------------------------------------------- */
/* Archive ZIP (sans compression, les PNG le sont déjà)                       */
/* -------------------------------------------------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { time: number; date: number } {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, date: day };
}

/** Assemble plusieurs blobs en une archive ZIP téléchargeable. */
export async function createZipBlob(files: Array<{ name: string; blob: Blob }>): Promise<Blob> {
  const encoder = new TextEncoder();
  const parts: ArrayBuffer[] = [];
  const central: ArrayBuffer[] = [];
  const stamp = dosDateTime(new Date());
  let offset = 0;

  for (const file of files) {
    const data = new Uint8Array(await file.blob.arrayBuffer());
    const name = encoder.encode(file.name);
    const crc = crc32(data);

    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, stamp.time, true);
    lv.setUint16(12, stamp.date, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    parts.push(local.buffer, data.buffer as ArrayBuffer);

    const entry = new Uint8Array(46 + name.length);
    const cv = new DataView(entry.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, stamp.time, true);
    cv.setUint16(14, stamp.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    entry.set(name, 46);
    central.push(entry.buffer);

    offset += local.length + data.length;
  }

  const centralSize = central.reduce((sum, entry) => sum + entry.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...parts, ...central, eocd.buffer], { type: 'application/zip' });
}

/** Télécharge un blob dans le navigateur. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
