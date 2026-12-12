import { describe, it, expect } from 'vitest'
import { REQUISITES, REFUND_TERMS, PAYMENT_METHODS, SERVICE_DELIVERY } from '../src/data/paymentLegal'

describe('paymentLegal', () => {
  it('has the full merchant identity required by the bank', () => {
    const text = REQUISITES.map((r) => `${r.label}: ${r.value}`).join('\n')
    for (const needle of ['Даничек Александра Алексеевна', '380802941700', '324508100567767', 'БИК', '044525104']) {
      expect(text).toContain(needle)
    }
  })

  it('mentions cards and SBP', () => {
    const text = PAYMENT_METHODS.join(' ')
    expect(text).toMatch(/МИР/)
    expect(text).toMatch(/СБП/)
  })

  it('states that the service is provided on site, no delivery', () => {
    expect(SERVICE_DELIVERY.join(' ')).toMatch(/доставка не осуществляется/i)
  })

  it('describes the refund order with the contractual 10-day term', () => {
    expect(REFUND_TERMS.join(' ')).toMatch(/10 \(десяти\) календарных дней/)
  })
})
