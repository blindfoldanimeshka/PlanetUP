/**
 * Client-side photo compression for CMS uploads.
 *
 * Photos coming straight from a phone are far larger than the site needs.
 * We downscale to MAX_PHOTO_EDGE_PX on the longest edge and re-encode as WebP
 * before anything touches the network, keeping Blob storage small and page
 * loads fast. Falls back to JPEG when the browser can't encode WebP.
 */

import { computeVariantSizes } from './imageVariants.js'

export const MAX_PHOTO_EDGE_PX = 1600
export const WEBP_QUALITY = 0.82
/** Thumbnail re-encode quality — previews tolerate slightly softer compression. */
export const THUMB_WEBP_QUALITY = 0.75
/** Hard ceiling on the source file BEFORE compression kicks in. */
export const MAX_SOURCE_FILE_BYTES = 25 * 1024 * 1024

/** Target dimensions after downscaling; never upscales, never rounds to 0. */
export function computeTargetSize(
  width: number,
  height: number,
  maxEdge: number = MAX_PHOTO_EDGE_PX,
): { width: number; height: number } {
  const { full } = computeVariantSizes(width, height, maxEdge, maxEdge)
  return full
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Не удалось закодировать изображение'))),
      type,
      quality,
    )
  })
}

async function decodeImageFile(file: File): Promise<HTMLImageElement> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Можно загружать только изображения')
  }
  if (file.size > MAX_SOURCE_FILE_BYTES) {
    throw new Error('Файл слишком большой (максимум 25 МБ)')
  }

  // FileReader -> data: URL instead of URL.createObjectURL: production CSP
  // allows img-src 'self' data: https: but not blob:, so object URLs break
  // image decoding in the admin panel.
  const bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Не удалось прочитать изображение'))
      img.onload = () => resolve(img)
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
  return bitmap
}

async function encodeVariant(
  bitmap: HTMLImageElement,
  width: number,
  height: number,
  quality: number,
): Promise<{ blob: Blob; ext: string }> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas недоступен в этом браузере')
  ctx.drawImage(bitmap, 0, 0, width, height)

  let blob = await canvasToBlob(canvas, 'image/webp', quality)
  let ext = 'webp'
  if (blob.type !== 'image/webp') {
    // Browser without WebP encoding silently returns PNG — prefer JPEG instead.
    blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    ext = 'jpg'
  }
  return { blob, ext }
}

function toVariantFile(source: File, blob: Blob, ext: string, suffix?: string): File {
  const baseName = source.name.replace(/\.[^.]+$/, '') || 'photo'
  const name = suffix ? `${baseName}-${suffix}.${ext}` : `${baseName}.${ext}`
  return new File([blob], name, { type: blob.type })
}

/**
 * Downscales and re-encodes an image File. Returns a File ready for upload.
 * If re-encoding would not shrink the source (already tiny/WebP), the original
 * file is returned untouched.
 */
export async function compressImageToWebp(
  file: File,
  maxEdge: number = MAX_PHOTO_EDGE_PX,
): Promise<File> {
  const bitmap = await decodeImageFile(file)
  const { width, height } = computeTargetSize(bitmap.naturalWidth, bitmap.naturalHeight, maxEdge)
  const { blob, ext } = await encodeVariant(bitmap, width, height, WEBP_QUALITY)

  if (blob.size >= file.size && file.type === blob.type) {
    // Compression is a no-op here (e.g. already a small WebP) — keep original.
    return file
  }
  return toVariantFile(file, blob, ext)
}

export interface PhotoVariants {
  /** Full-size variant (long edge MAX_PHOTO_EDGE_PX) — lightbox and detail views. */
  full: File
  /** Lightweight preview (long edge THUMB_MAX_EDGE_PX) — cards, grids, admin lists. */
  thumb: File
}

/**
 * Decode ONCE, encode twice: full-size + thumbnail variants of one photo.
 *
 * Decoding is the expensive step on weak hardware, so both variants share a
 * single image decode. Each variant falls back to the closest smaller variant
 * when re-encoding cannot shrink it (e.g. source already a tiny WebP).
 */
export async function compressPhotoVariants(file: File): Promise<PhotoVariants> {
  const bitmap = await decodeImageFile(file)
  const sizes = computeVariantSizes(bitmap.naturalWidth, bitmap.naturalHeight)

  const full = await encodeVariant(bitmap, sizes.full.width, sizes.full.height, WEBP_QUALITY)
  let fullFile: File =
    full.blob.size >= file.size && file.type === full.blob.type
      ? file
      : toVariantFile(file, full.blob, full.ext)

  const thumb = await encodeVariant(bitmap, sizes.thumb.width, sizes.thumb.height, THUMB_WEBP_QUALITY)
  let thumbFile: File = toVariantFile(file, thumb.blob, thumb.ext, 'thumb')
  if (thumb.blob.size >= file.size && file.type === thumb.blob.type) {
    // Source is already tiny — the full variant doubles as its own preview.
    thumbFile = fullFile
  }

  return { full: fullFile, thumb: thumbFile }
}
