import { Router, type Request, type Response } from 'express'
import { createConsentHtml, createOfferHtml, createPaymentHtml } from '../src/lib/pagesCache.js'

const CACHE_CONTROL = 'public, max-age=60, stale-while-revalidate=300'

const ERROR_HTML =
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Страница временно недоступна — Планета UP</title></head>' +
  '<body style="background:#0a0a0a;color:#f2f2f2;font-family:system-ui,sans-serif;padding:3rem 1rem;text-align:center">' +
  '<p>Страница временно недоступна. Позвоните нам: <a style="color:#a855f7" href="tel:+79629080554">+7 (962) 908-05-54</a>.</p>' +
  '</body></html>'

function htmlHandler(getHtml: () => Promise<string>) {
  return async (_req: Request, res: Response): Promise<void> => {
    let html: string
    try {
      html = await getHtml()
    } catch (err) {
      console.error('[pages] render failed:', err)
      res.status(500).type('text/html; charset=utf-8').send(ERROR_HTML)
      return
    }
    res.setHeader('Cache-Control', CACHE_CONTROL)
    res.status(200).type('text/html; charset=utf-8').send(html)
  }
}

/**
 * Серверные страницы, которые обязаны существовать в виде готового HTML:
 * `/payment` (витрина для модерации банка) и `/oferta` (публичная оферта).
 * Монтируются ДО `express.static`, иначе SPA-фолбэк перехватит маршрут.
 */
export function createPagesRouter(): Router {
  const router = Router()
  const payment = createPaymentHtml()
  const offer = createOfferHtml()
  const consent = createConsentHtml()

  router.get(['/payment', '/payment/'], htmlHandler(payment))
  router.get(['/oferta', '/oferta/'], htmlHandler(offer))
  router.get(['/soglasie', '/soglasie/'], htmlHandler(consent))

  return router
}
