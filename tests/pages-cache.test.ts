import { describe, it, expect, vi } from 'vitest'
import { createCachedRenderer } from '../src/lib/pagesCache'

describe('createCachedRenderer', () => {
  it('renders once and reuses the html within ttl', async () => {
    const load = vi.fn(async () => 'data')
    const render = vi.fn((d: string | null) => `<p>${d}</p>`)
    let clock = 1000
    const get = createCachedRenderer({ load, render, ttlMs: 60_000, now: () => clock })

    expect(await get()).toBe('<p>data</p>')
    clock += 30_000
    expect(await get()).toBe('<p>data</p>')
    expect(load).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('re-renders after ttl expires', async () => {
    const load = vi.fn(async () => 'a')
    const render = vi.fn((d: string | null) => d ?? '')
    let clock = 0
    const get = createCachedRenderer({ load, render, ttlMs: 60_000, now: () => clock })

    await get()
    clock += 60_001
    await get()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('falls back to null content when load throws', async () => {
    const load = vi.fn(async () => {
      throw new Error('minio down')
    })
    const render = vi.fn((d: string | null) => (d === null ? 'fallback' : 'live'))
    const get = createCachedRenderer({ load, render, ttlMs: 1000, now: () => 0 })

    expect(await get()).toBe('fallback')
  })

  it('shares one in-flight load between concurrent callers', async () => {
    let resolveLoad: (value: string) => void = () => {}
    const load = vi.fn(
      () =>
        new Promise<string | null>((resolve) => {
          resolveLoad = resolve
        }),
    )
    const render = vi.fn((d: string | null) => d ?? '')
    const get = createCachedRenderer({ load, render, ttlMs: 1000, now: () => 0 })

    const first = get()
    const second = get()
    resolveLoad('x')

    expect(await first).toBe('x')
    expect(await second).toBe('x')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('re-renders from the fallback data when the live render throws', async () => {
    const load = vi.fn(async () => 'live')
    const render = vi.fn((d: string | null) => {
      if (d !== null) throw new Error('bad cms payload')
      return 'static'
    })
    const get = createCachedRenderer({ load, render, ttlMs: 1000, now: () => 0 })

    expect(await get()).toBe('static')
    expect(render).toHaveBeenCalledTimes(2)
  })
})
