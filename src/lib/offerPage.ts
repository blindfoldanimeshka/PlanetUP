import { renderMarkdown } from './markdown.js'
import { renderPageShell } from './pageShell.js'

export interface OfferPageOptions {
  now?: Date
}

const FALLBACK_BODY = `<h1>Публичная оферта</h1>
<p>Документ временно недоступен. Тарифы и условия оплаты — на странице <a href="/payment">Оплата занятий</a>.</p>`

/**
 * Страница `/oferta`: публичная оферта из `OFERTA.md`.
 * Банк проверяет, что оферта доступна с сайта, поэтому документ живёт
 * отдельным адресом, а не только файлом в репозитории.
 */
export function renderOfferPage(markdown: string | null, options: OfferPageOptions = {}): string {
  const body = `<div class="legal">\n${markdown ? renderMarkdown(markdown) : FALLBACK_BODY}\n</div>`

  return renderPageShell({
    title: 'Публичная оферта — Планета UP',
    description:
      'Публичная оферта ИП Даничек А. А. на оказание физкультурно-оздоровительных услуг студии «Планета UP».',
    canonicalPath: '/oferta',
    now: options.now,
    body,
  })
}
