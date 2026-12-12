import { describe, it, expect } from 'vitest'
import { renderPaymentPage } from '../src/lib/paymentPage'
import { siteContent } from '../src/data/content'

const html = renderPaymentPage(siteContent, { now: new Date('2026-12-12T00:00:00Z') })

describe('renderPaymentPage', () => {
  it('is a complete russian html document without scripts', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<html lang="ru">')
    expect(html).toContain('<meta charset="utf-8">')
    expect(html).toContain('name="viewport"')
    expect(html).not.toContain('<script')
  })

  it('has unique seo meta', () => {
    expect(html).toContain('<title>Оплата занятий — Планета UP</title>')
    expect(html).toContain('name="description"')
    expect(html).toContain('rel="canonical" href="https://planetaup.ru/payment"')
  })

  it('renders every online tariff with its cms price', () => {
    for (const needle of [
      'Абонемент на 4 занятия',
      '3 200 ₽',
      'Абонемент на 8 занятий',
      '5 600 ₽',
      'Абонемент на 12 занятий',
      '7 500 ₽',
    ]) {
      expect(html).toContain(needle)
    }
    expect(html).not.toContain('Пробное занятие')
  })

  it('contains the blocks required for bank moderation', () => {
    for (const needle of [
      'Услуги и цены',
      'Как оплатить',
      'Как получить услугу',
      'Возврат',
      'Реквизиты',
      '380802941700',
      '324508100567767',
      'href="/oferta"',
      'href="/privacy"',
      'href="/soglasie"',
    ]) {
      expect(html).toContain(needle)
    }
  })

  it('escapes cms strings', () => {
    const hostile = {
      ...siteContent,
      subscriptions: siteContent.subscriptions.map((s) =>
        s.id === 'month-8' ? { ...s, name: '<script>alert(1)</script>', price: '5 600 ₽' } : s,
      ),
    }
    const out = renderPaymentPage(hostile)
    expect(out).not.toContain('<script>alert(1)</script>')
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('survives empty cms content', () => {
    const out = renderPaymentPage(null)
    expect(out).toContain('Услуги и цены')
    expect(out).toContain('Уточняйте по телефону')
    expect(out).not.toContain('undefined')
  })

  it('matches the site visual system', () => {
    expect(html).toContain('#a855f7')
    expect(html).toContain("'Playfair Display'")
    expect(html).toContain('max-width:72rem')
    expect(html).toContain('© 2026')
  })

  it('keeps the price readable on narrow screens', () => {
    expect(html).toContain('data-label="Цена"')
    expect(html).toContain('data-label="Тариф"')
  })

  it('survives a malformed tariff row from the cms', () => {
    const broken = {
      ...siteContent,
      subscriptions: siteContent.subscriptions.map((sub) =>
        sub.id === 'month-8'
          ? { ...sub, description: undefined, conditions: undefined, price: undefined }
          : sub,
      ),
      settings: { ...siteContent.settings, phone: undefined },
    } as unknown as typeof siteContent

    const out = renderPaymentPage(broken)
    expect(out).toContain('Услуги и цены')
    expect(out).toContain('Абонемент на 8 занятий')
    expect(out).not.toContain('undefined')
    expect(out).not.toContain('null')
  })

  it('wraps long tariff names on narrow screens instead of overflowing', () => {
    const longName = 'А'.repeat(220)
    const hostile = {
      ...siteContent,
      subscriptions: siteContent.subscriptions.map((sub) =>
        sub.id === 'month-4' ? { ...sub, name: longName } : sub,
      ),
    }
    const out = renderPaymentPage(hostile)
    expect(out).toContain(longName)
    expect(out).toMatch(/\.tariff-name\{[^}]*white-space:normal/)
  })

  it('takes the phone from the cms for the header and tel link', () => {
    const withPhone = {
      ...siteContent,
      settings: { ...siteContent.settings, phone: '+7 (999) 111-22-33' },
    }
    const out = renderPaymentPage(withPhone)

    expect(out).toContain('+7 (999) 111-22-33')
    expect(out).toContain('tel:+79991112233')
  })
})
