import type { Project } from '../types';
import { embeddedImageSize } from './reader.ts';

/* -------------------------------------------------------------------------- */
/* Images du lien de lecture : copies allégées pour raccourcir le lien        */
/* -------------------------------------------------------------------------- */

/**
 * Les images importées sont recopiées pour le lien à la taille où le lecteur
 * les affiche réellement, puis recompressées en WebP. Le projet d'origine
 * n'est jamais modifié. Si le lien reste trop long, les dimensions baissent
 * par paliers (la qualité ne baisse qu'en dernier recours).
 */

export type ReaderImageRole = 'cover' | 'chapter' | 'character' | 'place' | 'event';

export interface ReaderImageProfile {
  /** Plus grande dimension (largeur ou hauteur) en pixels pour le lien. */
  max: number;
  /** Plus petite dimension conservée quand il faut raccourcir davantage. */
  min: number;
}

/** Dimensions utiles selon l'affichage dans le lecteur (les personnages ne servent que d'avatars). */
export const READER_IMAGE_PROFILES: Record<ReaderImageRole, ReaderImageProfile> = {
  cover: { max: 640, min: 280 },
  chapter: { max: 640, min: 280 },
  event: { max: 640, min: 280 },
  place: { max: 560, min: 260 },
  character: { max: 192, min: 128 },
};

/** Qualité WebP de départ, puis plancher si le lien reste trop long. */
export const READER_IMAGE_QUALITY = 0.62;
export const READER_IMAGE_MIN_QUALITY = 0.5;
/** Encombrement minimal (en caractères) réservé aux images, même dans un projet très long. */
export const READER_IMAGE_MIN_BUDGET = 12_000;

/** Images bitmap intégrées (data URL) que le navigateur peut réencoder ; SVG et GIF sont laissés tels quels. */
export function isRasterDataImage(value: string): boolean {
  return /^data:image\/(?:png|jpe?g|webp|avif);base64,/i.test(value);
}

/** Applique une transformation à toutes les images d'un projet. */
export function mapProjectImages(project: Project, map: (role: ReaderImageRole, value: string) => string): Project {
  return {
    ...project,
    coverImage: map('cover', project.coverImage),
    chapters: project.chapters.map((chapter) => ({ ...chapter, image: map('chapter', chapter.image) })),
    characters: project.characters.map((character) => ({ ...character, image: map('character', character.image) })),
    places: project.places.map((place) => ({ ...place, image: map('place', place.image) })),
    events: project.events.map((event) => ({ ...event, image: map('event', event.image) })),
  };
}

interface ImageSlot {
  role: ReaderImageRole;
  value: string;
}

interface ImagePass {
  values: string[];
  size: number;
  scale: number;
  quality: number;
}

function collectRasterSlots(project: Project): ImageSlot[] {
  const slots: ImageSlot[] = [];
  mapProjectImages(project, (role, value) => {
    if (isRasterDataImage(value)) slots.push({ role, value });
    return value;
  });
  return slots;
}

/* -------------------------------------------------------------------------- */
/* Décodage et réencodage (navigateur uniquement)                             */
/* -------------------------------------------------------------------------- */

const decodedImages = new Map<string, Promise<HTMLImageElement | null>>();
const encodedImages = new Map<string, Map<string, string>>();

function decodeImage(src: string): Promise<HTMLImageElement | null> {
  const cached = decodedImages.get(src);
  if (cached) return cached;
  if (decodedImages.size > 24) decodedImages.clear();
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  decodedImages.set(src, promise);
  return promise;
}

function supportsWebpEncoding(): boolean {
  try {
    return document.createElement('canvas').toDataURL('image/webp', 0.6).startsWith('data:image/webp');
  } catch {
    return false;
  }
}

function encodeImage(img: HTMLImageElement, maxDim: number, quality: number, webp: boolean): string {
  const sourceWidth = img.naturalWidth || img.width;
  const sourceHeight = img.naturalHeight || img.height;
  if (!sourceWidth || !sourceHeight) throw new Error('IMAGE_VIDE');
  const ratio = Math.min(1, maxDim / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * ratio));
  const height = Math.max(1, Math.round(sourceHeight * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_INDISPONIBLE');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!webp) {
    // Repli JPEG : fond papier pour éviter un fond noir sur les PNG transparents.
    ctx.fillStyle = '#F4F0E7';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(img, 0, 0, width, height);
  return webp ? canvas.toDataURL('image/webp', quality) : canvas.toDataURL('image/jpeg', quality);
}

/** Réencode une image en cache ; renvoie la version d'origine si le réencodage échoue ou grossit. */
async function encodeSlot(slot: ImageSlot, img: HTMLImageElement, scale: number, quality: number, webp: boolean): Promise<string> {
  const profile = READER_IMAGE_PROFILES[slot.role];
  const dim = Math.max(profile.min, Math.round(profile.max * scale));
  const cacheKey = `${dim}@${quality.toFixed(3)}`;
  const perSource = encodedImages.get(slot.value);
  const cached = perSource?.get(cacheKey);
  if (cached) return cached.length < slot.value.length ? cached : slot.value;
  let encoded: string;
  try {
    encoded = encodeImage(img, dim, quality, webp);
  } catch {
    return slot.value;
  }
  if (perSource) perSource.set(cacheKey, encoded);
  else {
    if (encodedImages.size > 32) encodedImages.clear();
    encodedImages.set(slot.value, new Map([[cacheKey, encoded]]));
  }
  return encoded.length < slot.value.length ? encoded : slot.value;
}

/* -------------------------------------------------------------------------- */
/* Optimisation d'un projet pour le lien                                     */
/* -------------------------------------------------------------------------- */

export interface ReaderImageOptimization {
  /** Copie du projet avec les images allégées (ou le projet d'origine si rien ne change). */
  project: Project;
  /** Nombre d'images importées concernées. */
  count: number;
  /** Taille (en caractères) des images importées avant optimisation. */
  originalSize: number;
  /** Taille (en caractères) des images importées dans le projet partagé. */
  sharedSize: number;
  /** Vrai si au moins une image a été allégée. */
  optimized: boolean;
  /** Échelle finale des dimensions (1 = dimensions maximales). */
  scale: number;
  /** Qualité WebP finale. */
  quality: number;
}

export interface OptimizeReaderProjectOptions {
  /** Encombrement maximal (en caractères) des images importées dans le lien. */
  budget: number;
}

/**
 * Allège les images importées d'un projet pour qu'elles tiennent dans le budget
 * du lien. Sans navigateur (tests Node), le projet est renvoyé tel quel.
 */
export async function optimizeReaderProject(
  project: Project,
  { budget }: OptimizeReaderProjectOptions,
): Promise<ReaderImageOptimization> {
  const originalSize = embeddedImageSize(project);
  const slots = collectRasterSlots(project);
  const base: ReaderImageOptimization = {
    project,
    count: slots.length,
    originalSize,
    sharedSize: originalSize,
    optimized: false,
    scale: 1,
    quality: READER_IMAGE_QUALITY,
  };
  if (typeof document === 'undefined' || !Number.isFinite(budget) || budget <= 0) return base;
  if (slots.length === 0 || originalSize <= budget) return base;

  const decoded = await Promise.all(slots.map((slot) => decodeImage(slot.value)));
  const webp = supportsWebpEncoding();
  const roles = new Set(slots.map((slot) => slot.role));
  const floorScale = Math.min(...[...roles].map((role) => READER_IMAGE_PROFILES[role].min / READER_IMAGE_PROFILES[role].max));
  // Part du lien qui ne vient pas des images bitmap (images distantes, SVG, GIF…).
  const otherDataSize = Math.max(0, originalSize - slots.reduce((sum, slot) => sum + slot.value.length, 0));

  const evaluate = async (scaleValue: number, qualityValue: number): Promise<ImagePass> => {
    const values = await Promise.all(
      slots.map((slot, index) => {
        const img = decoded[index];
        return img ? encodeSlot(slot, img, scaleValue, qualityValue, webp) : Promise.resolve(slot.value);
      }),
    );
    const size = otherDataSize + values.reduce((sum, value) => sum + value.length, 0);
    return { values, size, scale: scaleValue, quality: qualityValue };
  };

  // 1. À qualité pleine, on cherche la plus grande échelle qui tient dans le budget.
  let chosen: ImagePass;
  const full = await evaluate(1, READER_IMAGE_QUALITY);
  if (full.size <= budget) {
    chosen = full;
  } else {
    const floorFull = await evaluate(floorScale, READER_IMAGE_QUALITY);
    if (floorFull.size <= budget) {
      chosen = floorFull;
      let low = floorScale;
      let high = 1;
      for (let i = 0; i < 5; i += 1) {
        const mid = (low + high) / 2;
        const pass = await evaluate(mid, READER_IMAGE_QUALITY);
        if (pass.size <= budget) {
          chosen = pass;
          low = mid;
        } else {
          high = mid;
        }
      }
    } else {
      // 2. Même à l'échelle plancher c'est trop long : on baisse la qualité.
      const floorMin = await evaluate(floorScale, READER_IMAGE_MIN_QUALITY);
      chosen = floorMin;
      if (floorMin.size <= budget) {
        let qLow = READER_IMAGE_MIN_QUALITY;
        let qHigh = READER_IMAGE_QUALITY;
        for (let i = 0; i < 3; i += 1) {
          const midQ = (qLow + qHigh) / 2;
          const pass = await evaluate(floorScale, midQ);
          if (pass.size <= budget) {
            chosen = pass;
            qLow = midQ;
          } else {
            qHigh = midQ;
          }
        }
      }
    }
  }

  if (chosen.size >= originalSize) return base;

  let cursor = 0;
  const optimizedProject = mapProjectImages(project, (_role, value) => {
    if (!isRasterDataImage(value)) return value;
    const next = chosen.values[cursor];
    cursor += 1;
    return next ?? value;
  });

  return {
    project: optimizedProject,
    count: slots.length,
    originalSize,
    sharedSize: chosen.size,
    optimized: true,
    scale: chosen.scale,
    quality: chosen.quality,
  };
}
