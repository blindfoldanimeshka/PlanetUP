/* [ULW] Hero must take ALL user-visible copy from CMS (cms.texts / cms.settings.hero)
 * with static fallbacks — regression lock after 4c09ed8 hardcode revert. */
import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen } from '@testing-library/react'
import { siteContent } from '../src/data/content'
import type { CmsData } from '../src/types/cms'

vi.mock('../src/components/Starfield', () => ({ Starfield: () => null }))
vi.mock('animejs', () => ({
  svg: { createDrawable: () => ({}) },
  animate: vi.fn(),
}))
vi.mock('../src/components/Logo', () => ({ Logo: () => null }))
vi.mock('@radix-ui/react-dialog', async () => {
  const React = await import('react')
  const Root = ({ children }: { children?: React.ReactNode }) => React.createElement('div', { 'data-dialog-root': true }, children)
  const Trigger = ({ children }: { children?: React.ReactNode }) => children ?? null
  // forceMount keeps Portal mounted even when closed — must exist.
  const Portal = ({ children }: { children?: React.ReactNode }) => children ?? null
  return { Root, Trigger, Portal }
})
// Plain-DOM stubs: framer-motion's motion.* proxies can be undefined elements
// under jsdom; Hero only needs structural rendering here.
vi.mock('framer-motion', async () => {
  const React = await import('react')
  const stub = (tag: string) =>
    function Stub({ children }: { children?: React.ReactNode }) {
      return React.createElement(tag, null, children)
    }
  const motion = new Proxy(
    {},
    { get: (_t, tag: string) => (tag === 'undefined' ? undefined : stub(tag)) }
  )
  return {
    default: { AnimatePresence: ({ children }: { children?: React.ReactNode }) => children ?? null },
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children ?? null,
    motion,
    useScroll: () => ({ scrollY: { get: () => 0 } }),
    useTransform: () => 0,
  }
})

beforeAll(async () => {
  // Surface React's component stack for render crashes.
  const orig = console.error
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    const s = args.map((a) => (typeof a === 'string' ? a : '')).join(' ')
    if (s.includes('above error occurred') || s.includes('Element type')) {
      console.log('[CE]', s.replace(/\n\s+at /g, ' | at ').slice(0, 500))
    }
    orig(...args)
  })
  // Force prefers-reduced-motion so Hero skips anime.js/framer effects in jsdom.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  })
  const FM = await import('framer-motion')
  const DG = await import('@radix-ui/react-dialog')
  const BTN = await import('../src/components/ui/Button')
  const LOGO = await import('../src/components/Logo')
  const URM = await import('../src/hooks/useReducedMotion')
  console.log('[probe] FM.motion.div:', typeof FM.motion?.div)
  console.log('[probe] FM.AnimatePresence:', typeof FM.AnimatePresence)
  console.log('[probe] Dialog keys:', Object.keys(DG).join(','), '| Root:', typeof DG.Root)
  console.log('[probe] Button:', typeof BTN.Button, '| Logo:', typeof LOGO.Logo, '| useReducedMotion:', typeof URM.useReducedMotion ?? typeof URM.default)
})

function makeCms(overrides: {
  eyebrow: string
  note: string
  cta: string
  modalTitle: string
}): CmsData {
  return {
    ...siteContent,
    settings: {
      ...siteContent.settings,
      hero: { title: 'ULW_TITLE_X', subtitle: 'ULW_SUB_X' },
    },
    texts: {
      ...siteContent.texts,
      heroEyebrow: overrides.eyebrow,
      heroNote: overrides.note,
      booking: {
        ...siteContent.texts.booking,
        ctaButton: overrides.cta,
        modalTitle: overrides.modalTitle,
      },
    },
  } as CmsData
}

async function renderHero(cms: CmsData): Promise<HTMLElement> {
  const React = await import('react')
  const { createRoot } = await import('react-dom/client')
  const { act } = await import('react')
  const { default: Hero } = await import('../src/components/Hero')
  const container = document.createElement('div')
  document.body.appendChild(container)
  const stacks: string[] = []
  const root = createRoot(container, {
    onUncaughtError: (_e, info) => {
      stacks.push(String(info.componentStack ?? ''))
    },
  })
  act(() => {
    root.render(React.createElement(Hero, { cms }))
  })
  if (stacks.length) console.log('[COMPONENT-STACK]\n' + stacks.join('\n---\n'))
  return container
}

describe('Hero CMS wiring', () => {
  it('renders eyebrow from cms.texts.heroEyebrow, not the hardcoded literal', async () => {
    const cms = makeCms({ eyebrow: 'ULW_EYEBROW_X', note: 'n', cta: 'c', modalTitle: 'm' })
    const container = await renderHero(cms)
    expect(screen.getByText('ULW_EYEBROW_X')).toBeTruthy()
    expect(container.textContent).not.toContain('Эстрадно-акробатическая студия')
  })

  it('renders booking CTA label from cms.texts.booking.ctaButton', async () => {
    const cms = makeCms({ eyebrow: 'e', note: 'n', cta: 'ULW_CTA_X', modalTitle: 'm' })
    await renderHero(cms)
    expect(screen.getByRole('button', { name: 'ULW_CTA_X' })).toBeTruthy()
  })

  it('renders heroNote under the CTA from cms.texts.heroNote', async () => {
    const cms = makeCms({ eyebrow: 'e', note: 'ULW_NOTE_X', cta: 'c', modalTitle: 'm' })
    await renderHero(cms)
    expect(screen.getByText('ULW_NOTE_X')).toBeTruthy()
  })

  it('pins title/subtitle coming from cms.settings.hero', async () => {
    const cms = makeCms({ eyebrow: 'e', note: 'n', cta: 'c', modalTitle: 'm' })
    await renderHero(cms)
    expect(screen.getByText('ULW_TITLE_X')).toBeTruthy()
    expect(screen.getByText('ULW_SUB_X')).toBeTruthy()
  })
})
