import type { VercelRequest, VercelResponse } from '@vercel/node'
import { hasValidAdminSessionCookie } from '../src/lib/adminAuth.js'
import { loadLegalText } from '../src/lib/pagesCache.js'

/**
 * Отдаёт админке действующий текст юридических документов: то, что уже
 * сохранено в CMS, либо (если поле пустое) копию из `OFERTA.md` /
 * `PERSONAL DATA.md`. Нужен, чтобы «Документы» в админке открывались
 * заполненными, а не пустыми.
 *
 * Только чтение и только для администратора: cookie-сессии достаточно,
 * потому что GET ничего не меняет.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  if (!hasValidAdminSessionCookie(req.headers?.cookie)) {
    res.status(401).json({ error: 'Unauthorized' })
    return
  }

  res.setHeader('Cache-Control', 'private, no-store, max-age=0')

  try {
    const [offerMarkdown, consentMarkdown] = await Promise.all([
      loadLegalText('offer'),
      loadLegalText('consent'),
    ])
    res.status(200).json({ offerMarkdown, consentMarkdown })
  } catch (err) {
    console.error('[legal] failed to load documents:', err)
    res.status(500).json({ error: 'Internal error' })
  }
}
