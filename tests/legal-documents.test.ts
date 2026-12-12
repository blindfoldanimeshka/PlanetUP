import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderOfferPage } from '../src/lib/offerPage'
import { renderConsentPage } from '../src/lib/consentPage'

/**
 * Документы для банка рендерятся из реальных файлов в корне репозитория.
 * Тест ловит случай, когда файл переписали прозой без markdown-заголовков:
 * страница осталась бы «стеной текста» без h1/h2.
 */
describe('legal source documents', () => {
  it('offer file renders a real heading structure', () => {
    const markdown = readFileSync(resolve(process.cwd(), 'OFERTA.md'), 'utf8')
    const html = renderOfferPage(markdown)

    expect(html).toContain('<h1>')
    expect(html).toMatch(/<h2>[^<]*ОБЩИЕ ПОЛОЖЕНИЯ/)
    expect(html).toMatch(/<h2>[^<]*ПРИЛОЖЕНИЕ/)
    expect(html).not.toContain('undefined')
  })

  it('consent file renders a heading structure', () => {
    const markdown = readFileSync(resolve(process.cwd(), 'PERSONAL DATA.md'), 'utf8')
    const html = renderConsentPage(markdown)

    expect(html).toContain('<h1>')
    expect(html).not.toContain('undefined')
  })

  it('every numbered clause becomes its own paragraph', () => {
    const markdown = '1.1. Первый пункт договора.\n1.2. Второй пункт договора.\n1.3. Третий пункт.'
    const html = renderOfferPage(markdown)

    expect(html).toContain('<p>1.1. Первый пункт договора.</p>')
    expect(html).toContain('<p>1.2. Второй пункт договора.</p>')
    expect(html).toContain('<p>1.3. Третий пункт.</p>')
  })
})
