import { describe, it, expect } from 'vitest'
import { onlineSubscriptions, ONLINE_SUBSCRIPTION_IDS } from '../src/lib/paymentCatalog'
import { siteContent } from '../src/data/content'

describe('paymentCatalog', () => {
  it('selects only monthly abonements, sorted by sortOrder', () => {
    const list = onlineSubscriptions(siteContent)
    expect(list.map((s) => s.id)).toEqual(['month-4', 'month-8', 'month-12'])
    expect(list.every((s) => ONLINE_SUBSCRIPTION_IDS.includes(s.id))).toBe(true)
  })

  it('excludes trial, single, individual and split', () => {
    const ids = onlineSubscriptions(siteContent).map((s) => s.id)
    for (const id of ['trial', 'single', 'individual', 'split']) {
      expect(ids).not.toContain(id)
    }
  })

  it('returns an empty list for missing content', () => {
    expect(onlineSubscriptions(null)).toEqual([])
    expect(onlineSubscriptions(undefined)).toEqual([])
  })

  it('respects sortOrder from CMS, not id order', () => {
    const shuffled = {
      ...siteContent,
      subscriptions: [...siteContent.subscriptions].reverse(),
    }
    expect(onlineSubscriptions(shuffled).map((s) => s.id)).toEqual(['month-4', 'month-8', 'month-12'])
  })
})
