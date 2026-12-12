import { describe, it, expect } from 'vitest'
import { renderOfferPage } from '../src/lib/offerPage'

describe('renderOfferPage', () => {
  it('wraps rendered markdown into the site shell', () => {
    const html = renderOfferPage('# ПУБЛИЧНАЯ ОФЕРТА\n\nТекст оферты.')
    expect(html).toContain('<html lang="ru">')
    expect(html).toContain('<h1>ПУБЛИЧНАЯ ОФЕРТА</h1>')
    expect(html).toContain('<p>Текст оферты.</p>')
    expect(html).not.toContain('<script')
  })

  it('has its own seo meta and canonical', () => {
    const html = renderOfferPage('# Оферта')
    expect(html).toContain('<title>Публичная оферта — Планета UP</title>')
    expect(html).toContain('rel="canonical" href="https://planetaup.ru/oferta"')
  })

  it('shows a readable fallback when the document is missing', () => {
    const html = renderOfferPage(null)
    expect(html).toContain('Документ временно недоступен')
    expect(html).toContain('href="/payment"')
  })
})
