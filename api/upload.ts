import type { VercelRequest, VercelResponse } from '@vercel/node'
import { randomBytes } from 'node:crypto'
import { putBlob } from '../src/lib/blobStore.js'
import { hasValidAdminSession } from '../src/lib/adminAuth.js'

/**
 * Direct photo upload for the admin panel.
 *
 * The compressed image bytes are POSTed here (same-origin fetch with the
 * admin session cookie + CSRF header), and the function stores them in
 * Vercel Blob server-side. We deliberately do NOT use @vercel/blob/client:
 * its gateway round-trip through vercel.com breaks under our strict CSP and
 * is not CORS-open to arbitrary deployment domains. Client-side compression
 * keeps bodies far below the 4.5 MB serverless limit.
 */

const IMAGE_CONTENT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}
/** Compressed photos are well under this; it is an abuse ceiling. */
const MAX_BODY_BYTES = 4 * 1024 * 1024

interface UploadPayload {
  data?: unknown
  type?: unknown
  /** Optional thumbnail variant (same image, downscaled client-side). */
  data2?: unknown
  type2?: unknown
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const payload = (req.body ?? {}) as UploadPayload
  if (typeof payload.type !== 'string' || !IMAGE_CONTENT_TYPES.has(payload.type)) {
    return res.status(415).json({ error: 'Поддерживаются только JPG, PNG и WebP' })
  }
  if (typeof payload.data !== 'string' || payload.data.length === 0) {
    return res.status(400).json({ error: 'Некорректное тело запроса' })
  }

  // The thumbnail must arrive as a complete pair; a half-sent variant is a
  // malformed request rather than something we should guess about.
  const hasThumbPart = payload.type2 !== undefined || payload.data2 !== undefined
  let thumbType: string | null = null
  if (hasThumbPart) {
    if (
      typeof payload.type2 !== 'string' ||
      typeof payload.data2 !== 'string' ||
      payload.data2.length === 0
    ) {
      return res.status(400).json({ error: 'Некорректное тело запроса' })
    }
    if (!IMAGE_CONTENT_TYPES.has(payload.type2)) {
      return res.status(415).json({ error: 'Поддерживаются только JPG, PNG и WebP' })
    }
    thumbType = payload.type2
  }

  const cookie = firstHeader(req.headers.cookie)
  const csrfToken = firstHeader(req.headers['x-csrf-token'])
  if (!hasValidAdminSession(cookie, csrfToken)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  // Base64 inflates by ~4/3; decoding gives the true byte size for the cap.
  const body = Buffer.from(payload.data, 'base64')
  if (body.length === 0) {
    return res.status(400).json({ error: 'Некорректное тело запроса' })
  }
  if (body.length > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Файл слишком большой' })
  }
  let thumbBody: Buffer | null = null
  if (thumbType !== null && typeof payload.data2 === 'string') {
    thumbBody = Buffer.from(payload.data2, 'base64')
    if (thumbBody.length === 0) {
      return res.status(400).json({ error: 'Некорректное тело запроса' })
    }
    if (thumbBody.length > MAX_BODY_BYTES) {
      return res.status(413).json({ error: 'Файл слишком большой' })
    }
  }

  try {
    const ext = EXT_BY_TYPE[payload.type]
    const base = `${Date.now().toString(36)}${randomBytes(4).toString('hex')}`
    const blob = await putBlob(`cms/${base}.${ext}`, body, { contentType: payload.type })
    let thumbUrl: string | undefined
    if (thumbBody !== null && thumbType !== null) {
      const thumbBlob = await putBlob(`cms/${base}-thumb.${EXT_BY_TYPE[thumbType]}`, thumbBody, {
        contentType: thumbType,
      })
      thumbUrl = thumbBlob.url
    }
    return res.status(200).json({
      url: blob.url,
      pathname: blob.pathname,
      ...(thumbUrl !== undefined ? { thumbUrl } : {}),
    })
  } catch (err) {
    console.error('[upload] failed:', err instanceof Error ? err.message : err)
    return res.status(502).json({ error: 'Не удалось сохранить файл' })
  }
}
