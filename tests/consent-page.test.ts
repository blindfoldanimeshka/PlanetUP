import { describe, it, expect } from 'vitest'
import { renderConsentPage } from '../src/lib/consentPage'

describe('renderConsentPage', () => {
  it('wraps rendered markdown into the site shell', () => {
    const html = renderConsentPage('# СОГЛАСИЕ НА ОБРАБОТКУ ПЕРСОНАЛЬНЫХ ДАННЫХ\n\nТекст согласия.')
    expect(html).toContain('<html lang="ru">')
    expect(html).toContain('<h1>СОГЛАСИЕ НА ОБРАБОТКУ ПЕРСОНАЛЬНЫХ ДАННЫХ</h1>')
    expect(html).toContain('<p>Текст согласия.</p>')
    expect(html).not.toContain('<script')
  })

  it('has its own seo meta and canonical', () => {
    const html = renderConsentPage('# Согласие')
    expect(html).toContain('<title>Согласие на обработку персональных данных — Планета UP</title>')
    expect(html).toContain('rel="canonical" href="https://planetaup.ru/soglasie"')
  })

  it('shows a readable fallback when the document is missing', () => {
    const html = renderConsentPage(null)
    expect(html).toContain('Документ временно недоступен')
    expect(html).toContain('href="/payment"')
  })
})
