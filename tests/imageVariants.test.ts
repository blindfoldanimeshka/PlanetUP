import { describe, expect, it } from 'vitest'
import {
  THUMB_MAX_EDGE_PX,
  alignAlbumThumbs,
  computeVariantSizes,
  pickImgSrc,
} from '../src/lib/imageVariants.js'

describe('computeVariantSizes', () => {
  it('landscape photo: both variants keep aspect ratio', () => {
    const r = computeVariantSizes(4000, 3000)
    expect(r.full).toEqual({ width: 1600, height: 1200 })
    expect(r.thumb).toEqual({ width: 640, height: 480 })
  })

  it('portrait photo: edges swap accordingly', () => {
    const r = computeVariantSizes(3000, 4000)
    expect(r.full).toEqual({ width: 1200, height: 1600 })
    expect(r.thumb).toEqual({ width: 480, height: 640 })
  })

  it('smaller than both caps: never upscales', () => {
    const r = computeVariantSizes(500, 400)
    expect(r.full).toEqual({ width: 500, height: 400 })
    expect(r.thumb).toEqual({ width: 500, height: 400 })
  })

  it('between thumb and full caps: only full is downscaled', () => {
    const r = computeVariantSizes(1000, 800)
    expect(r.full).toEqual({ width: 1000, height: 800 })
    expect(r.thumb).toEqual({ width: 640, height: 512 })
  })

  it('rounds half-pixel results without hitting zero', () => {
    // 640/1000 scale on 333px height -> 106.65... rounds fine; degenerate input guarded:
    const r = computeVariantSizes(1, 1_000_000)
    expect(r.full.width).toBeGreaterThanOrEqual(1)
    expect(r.thumb.width).toBeGreaterThanOrEqual(1)
    expect(r.thumb.height).toBeLessThanOrEqual(THUMB_MAX_EDGE_PX)
  })

  it('rejects invalid dimensions', () => {
    expect(() => computeVariantSizes(0, 100)).toThrow()
    expect(() => computeVariantSizes(-5, 100)).toThrow()
    expect(() => computeVariantSizes(Number.NaN, 100)).toThrow()
  })
})

describe('pickImgSrc', () => {
  it('prefers a non-empty thumb', () => {
    expect(pickImgSrc('https://x/full.webp', 'https://x/thumb.webp')).toBe('https://x/thumb.webp')
  })

  it('falls back to the original for legacy items without thumbs', () => {
    expect(pickImgSrc('https://x/full.webp', undefined)).toBe('https://x/full.webp')
    expect(pickImgSrc('https://x/full.webp', '')).toBe('https://x/full.webp')
    expect(pickImgSrc('https://x/full.webp', '   ')).toBe('https://x/full.webp')
  })

  it('returns empty string when nothing exists', () => {
    expect(pickImgSrc('', undefined)).toBe('')
    expect(pickImgSrc(undefined, undefined)).toBe('')
  })
})

describe('alignAlbumThumbs', () => {
  it('pads missing thumbs with empty strings to match urls length', () => {
    expect(alignAlbumThumbs(['u1', 'u2', 'u3'], ['t1'])).toEqual(['t1', '', ''])
  })

  it('truncates stale thumbs when urls shrank', () => {
    expect(alignAlbumThumbs(['u1'], ['t1', 't2', 't3'])).toEqual(['t1'])
  })

  it('drops non-string and blank entries', () => {
    expect(alignAlbumThumbs(['u1', 'u2'], ['t1', 42 as unknown as string])).toEqual(['t1', ''])
    expect(alignAlbumThumbs(['u1', 'u2'], [' ', 't2'])).toEqual(['', 't2'])
  })

  it('tolerates missing thumbs array entirely', () => {
    expect(alignAlbumThumbs(['u1', 'u2'], undefined)).toEqual(['', ''])
    expect(alignAlbumThumbs([], [])).toEqual([])
  })
})
