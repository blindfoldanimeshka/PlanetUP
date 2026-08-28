/* [ULW] bisect which real component breaks jsdom render. Throwaway. */
import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'

vi.mock('animejs', () => ({ svg: { createDrawable: () => ({}) }, animate: vi.fn() }))
vi.mock('framer-motion', async () => {
  const React = await import('react')
  const stub = (tag: string) =>
    function Stub({ children }: { children?: React.ReactNode }) {
      return React.createElement(tag, null, children)
    }
  const motion = new Proxy({}, { get: () => stub('div') })
  return {
    default: {},
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children ?? null,
    motion,
    useScroll: () => ({ scrollY: { get: () => 0 } }),
    useTransform: () => 0,
  }
})

describe('bisect', () => {
  it('Button alone', async () => {
    const { Button } = await import('../src/components/ui/Button')
    const { container } = render(<Button>X</Button>)
    expect(container.textContent).toBe('X')
  })
  it('Logo alone', async () => {
    const { Logo } = await import('../src/components/Logo')
    render(<Logo size={10} />)
    expect(true).toBe(true)
  })
})
