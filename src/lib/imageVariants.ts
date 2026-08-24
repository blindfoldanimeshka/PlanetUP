/**
 * Pure helpers for the two-variant photo pipeline (full + thumbnail).
 *
 * Photos uploaded via the admin panel are stored twice: a full-size WebP
 * (long edge 1600px, for lightbox/detail views) and a lightweight thumbnail
 * (long edge THUMB_MAX_EDGE_PX, for previews, cards and grids). Weak
 * hardware chokes on decoding dozens of full-size photos, so every small
 * surface must render the thumb variant when one exists.
 *
 * Everything here is DOM-free so it can be unit-tested and reused by the
 * Redis migration script.
 */

export const THUMB_MAX_EDGE_PX = 640

export interface Size {
  width: number
  height: number
}

function fit(width: number, height: number, maxEdge: number): Size {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Некорректные размеры изображения')
  }
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Target dimensions of both stored variants; never upscales, never rounds to 0. */
export function computeVariantSizes(
  width: number,
  height: number,
  fullEdge: number = 1600,
  thumbEdge: number = THUMB_MAX_EDGE_PX,
): { full: Size; thumb: Size } {
  return { full: fit(width, height, fullEdge), thumb: fit(width, height, thumbEdge) }
}

/** Display source for a single-photo entity: thumb when present, else original. */
export function pickImgSrc(original: string | undefined, thumb: string | undefined): string {
  if (typeof thumb === 'string' && thumb.trim() !== '') return thumb
  if (typeof original === 'string') return original
  return ''
}

/**
 * Align stored album thumbs to the album URLs array:
 * same length, only non-empty strings kept, missing slots become ''.
 */
export function alignAlbumThumbs(urls: string[], thumbs: unknown): string[] {
  return urls.map((_, i) => {
    const t = Array.isArray(thumbs) ? thumbs[i] : undefined
    return typeof t === 'string' && t.trim() !== '' ? t : ''
  })
}

/**
 * Responsive `srcset` for a single photo that has a thumbnail variant.
 * Lets the browser pick the 640px WebP thumb on small/mobile screens and the
 * 1600px full variant on large/retina screens — fewer bytes on weak devices.
 * Returns `undefined` when neither URL is available (caller falls back to `src`).
 */
export function buildSrcSet(original?: string, thumb?: string): string | undefined {
  const parts: string[] = []
  if (thumb && thumb.trim() !== '') parts.push(`${thumb.trim()} 640w`)
  if (original && original.trim() !== '') parts.push(`${original.trim()} 1600w`)
  return parts.length > 0 ? parts.join(', ') : undefined
}

/** Reasonable default `sizes` for grid/column photo surfaces (2→3→4 columns). */
export const DEFAULT_GRID_SIZES =
  '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw'
