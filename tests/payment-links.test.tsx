import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Footer } from '../src/components/Footer'
import { siteContent } from '../src/data/content'

describe('payment links', () => {
  it('footer links to payment and offer', () => {
    render(<Footer settings={siteContent.settings} />)
    expect(screen.getByRole('link', { name: 'Оплата' })).toHaveAttribute('href', '/payment')
    expect(screen.getByRole('link', { name: 'Оферта' })).toHaveAttribute('href', '/oferta')
  })
})
