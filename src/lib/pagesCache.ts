import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { CmsData } from '../types/cms.js'
import { siteContent } from '../data/content.js'
import { getContent } from './storage.js'
import { renderPaymentPage } from './paymentPage.js'
import { renderOfferPage } from './offerPage.js'

const DEFAULT_TTL_MS = 60_000

export interface CachedRendererOptions<T> {
  load: () => Promise<T | null>
  render: (data: T | null) => string
  ttlMs: number
  now?: () => number
}

/**
 * Кэш отрендеренной страницы: держит готовый HTML `ttlMs`, не дублирует
 * загрузку данных при параллельных запросах и никогда не бросает наружу —
 * если CMS недоступна, отдаёт результат рендера с `data === null`
 * (у страниц есть статический fallback).
 */
export function createCachedRenderer<T>(options: CachedRendererOptions<T>): () => Promise<string> {
  const now = options.now ?? (() => Date.now())
  let cached: { html: string; expiresAt: number } | null = null
  let inFlight: Promise<string> | null = null

  return async function getHtml(): Promise<string> {
    if (cached && cached.expiresAt > now()) return cached.html
    if (inFlight) return inFlight

    inFlight = (async () => {
      let data: T | null = null
      try {
        data = await options.load()
      } catch (err) {
        console.error('[pages] content load failed, using static fallback:', err)
      }
      const html = options.render(data)
      cached = { html, expiresAt: now() + options.ttlMs }
      return html
    })()

    try {
      return await inFlight
    } finally {
      inFlight = null
    }
  }
}

async function readOfferMarkdown(): Promise<string | null> {
  try {
    return await readFile(resolve(process.cwd(), 'OFERTA.md'), 'utf8')
  } catch (err) {
    console.error('[pages] OFERTA.md not readable:', err)
    return null
  }
}

/** Готовый рендер `/payment` (создавать один раз на процесс). */
export function createPaymentHtml(): () => Promise<string> {
  return createCachedRenderer<CmsData>({
    load: getContent,
    render: (data) => renderPaymentPage(data ?? siteContent),
    ttlMs: DEFAULT_TTL_MS,
  })
}

/** Готовый рендер `/oferta` (создавать один раз на процесс). */
export function createOfferHtml(): () => Promise<string> {
  return createCachedRenderer<string>({
    load: readOfferMarkdown,
    render: (markdown) => renderOfferPage(markdown),
    ttlMs: DEFAULT_TTL_MS,
  })
}
