import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createConsentHtml } from '../src/lib/pagesCache.js'

const CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300'
const getHtml = createConsentHtml()

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  try {
    const html = await getHtml()
    res.setHeader('Cache-Control', CACHE_CONTROL)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.status(200).send(html)
  } catch (err) {
    console.error('[soglasie] render failed:', err)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.status(500).send('<!doctype html><html lang="ru"><body><p>Страница временно недоступна.</p></body></html>')
  }
}
