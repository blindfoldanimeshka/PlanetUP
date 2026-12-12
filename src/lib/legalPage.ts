import { renderMarkdown } from './markdown.js'
import { renderPageShell } from './pageShell.js'

export interface LegalPageConfig {
  title: string
  description: string
  canonicalPath: string
  heading: string
}

export interface LegalPageOptions {
  now?: Date
}

/**
 * Общий рендер юридических документов (`/oferta`, `/soglasie`).
 * Если файл документа недоступен, страница остаётся рабочей и ведёт
 * на витрину тарифов — 404 вместо оферты банку недопустим.
 */
export function renderLegalPage(
  config: LegalPageConfig,
  markdown: string | null,
  options: LegalPageOptions = {},
): string {
  const fallback = `<h1>${config.heading}</h1>
<p>Документ временно недоступен. Тарифы и условия оплаты — на странице <a href="/payment">Оплата занятий</a>.</p>`

  const body = `<div class="legal">\n${markdown ? renderMarkdown(markdown) : fallback}\n</div>`

  return renderPageShell({
    title: config.title,
    description: config.description,
    canonicalPath: config.canonicalPath,
    now: options.now,
    body,
  })
}
