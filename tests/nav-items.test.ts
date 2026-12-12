import { describe, it, expect } from 'vitest'
import { buildNavItems, DEFAULT_NAV_TEXTS } from '../src/components/header/navItems'

function infoLinks() {
  const info = buildNavItems(DEFAULT_NAV_TEXTS).find((item) => item.label === DEFAULT_NAV_TEXTS.info)
  return info?.links ?? []
}

describe('header nav', () => {
  it('offers payment, offer and consent inside the info group', () => {
    const hrefs = infoLinks().map((link) => link.href)
    expect(hrefs).toContain('/payment')
    expect(hrefs).toContain('/oferta')
    expect(hrefs).toContain('/soglasie')
  })

  it('labels them the way the site calls those pages', () => {
    const labels = infoLinks().map((link) => link.label)
    expect(labels).toEqual(expect.arrayContaining(['Оплата', 'Оферта', 'Согласие']))
  })

  it('keeps section anchors first in the info group', () => {
    expect(infoLinks()[0]?.href).toBe('#reviews')
  })
})
