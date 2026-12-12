import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CmsData } from '../types/cms.js'
import { siteContent } from '../data/content.js'
import { getContent } from './storage.js'
import { renderPaymentPage } from './paymentPage.js'
import { renderOfferPage } from './offerPage.js'
import { renderConsentPage } from './consentPage.js'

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

      let html: string
      try {
        html = options.render(data)
      } catch (err) {
        // Битый CMS-контент не должен превращаться в 500 на банковской
        // странице: пробуем ещё раз на нулевых данных (статический fallback).
        console.error('[pages] render failed, falling back to static content:', err)
        html = options.render(null)
      }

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

/**
 * Документы лежат в корне проекта. В Docker это `/app` (WORKDIR), при
 * запуске из другого каталога — ищем рядом с модулем, а не только в cwd.
 */
function projectRoots(): string[] {
  const moduleRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
  return [process.cwd(), moduleRoot]
}

async function readLegalMarkdown(fileName: string): Promise<string | null> {
  for (const root of projectRoots()) {
    const path = resolve(root, fileName)
    if (!existsSync(path)) continue
    try {
      return await readFile(path, 'utf8')
    } catch (err) {
      console.error(`[pages] ${fileName} not readable at ${path}:`, err)
    }
  }
  console.error(`[pages] ${fileName} not found in: ${projectRoots().join(', ')}`)
  return null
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
    load: () => readLegalMarkdown('OFERTA.md'),
    render: (markdown) => renderOfferPage(markdown),
    ttlMs: DEFAULT_TTL_MS,
  })
}

/** Готовый рендер `/soglasie` (создавать один раз на процесс). */
export function createConsentHtml(): () => Promise<string> {
  return createCachedRenderer<string>({
    load: () => readLegalMarkdown('PERSONAL DATA.md'),
    render: (markdown) => renderConsentPage(markdown),
    ttlMs: DEFAULT_TTL_MS,
  })
}
