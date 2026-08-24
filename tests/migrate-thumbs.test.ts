import { describe, expect, it } from 'vitest'
import type { CmsData } from '../src/types/cms.js'
import { applyThumbAt, collectMissingThumbs, type ThumbRef } from '../scripts/migrate-thumbs-core.js'

function fixture(): CmsData {
  return {
    trainers: [
      { id: 't1', name: 'Анна', specialization: 'Акробатика', bio: '', photoUrl: 'https://blob.test/cms/full-a.webp' },
      { id: 't2', name: 'Борис', specialization: 'Растяжка', bio: '', photoUrl: 'https://blob.test/cms/full-b.webp', photoThumbUrl: 'https://blob.test/cms/full-b-thumb.webp' },
      // local static asset — out of migration scope (already optimized at build time)
      { id: 't3', name: 'Вера', specialization: 'Гимнастика', bio: '', photoUrl: '/media/vera.webp' },
    ],
    subscriptions: [],
    groups: [
      { id: 'g1', name: 'Дети 6-8', category: 'kids', level: 'начинающий', schedule: [], description: '', photoUrl: 'https://blob.test/cms/group-kids.webp' },
    ],
    faq: [],
    testimonials: [
      { id: 'r1', name: 'Ольга', text: 'Спасибо!', photoUrl: 'https://blob.test/cms/review-olga.webp' },
      { id: 'r2', name: 'Пётр', text: 'Отлично!' }, // no photo — nothing to do
    ],
    lifePosts: [
      {
        id: 'lp1',
        title: 'Отчёт',
        text: '',
        date: '2026-07-04',
        coverPhotoUrl: 'https://blob.test/cms/life-cover.webp',
        albumPhotoUrls: ['https://blob.test/cms/a1.webp', 'https://blob.test/cms/a2.webp'],
        albumThumbUrls: ['', 'https://blob.test/cms/a2-thumb.webp'], // partial legacy state
      },
    ],
    gallery: [
      { id: 'gal1', photoUrl: 'https://blob.test/cms/gal1.webp', category: 'adults', sortOrder: 0 },
      { id: 'gal2', photoUrl: '/media/gal2.webp', category: 'kids', sortOrder: 1 },
    ],
    features: [],
    settings: {} as CmsData['settings'],
    texts: {} as CmsData['texts'],
  }
}

describe('collectMissingThumbs', () => {
  it('lists every http(s) photo lacking a thumb across all sections', () => {
    const refs = collectMissingThumbs(fixture())
    const ids = refs.map((r) =>
      r.albumIndex === undefined
        ? `${r.section}:${r.index}:${r.key}`
        : `${r.section}:${r.index}:${r.key}[${r.albumIndex}]`,
    )
    expect(ids).toEqual([
      'trainers:0:photoUrl',
      'groups:0:photoUrl',
      'testimonials:0:photoUrl',
      'lifePosts:0:coverPhotoUrl',
      'lifePosts:0:albumPhotoUrls[0]',
      'gallery:0:photoUrl',
    ])
  })

  it('skips items that already have thumbs, local paths and missing photos', () => {
    const refs = collectMissingThumbs(fixture())
    expect(refs.some((r) => r.index === 1 && r.section === 'trainers')).toBe(false)
    expect(refs.some((r) => r.url.startsWith('/media/'))).toBe(false)
    expect(refs.some((r) => r.section === 'testimonials' && r.index === 1)).toBe(false)
  })

  it('is idempotent: nothing to do once all thumbs are applied', () => {
    let cms = fixture()
    const firstPass = collectMissingThumbs(cms)
    for (const ref of firstPass) {
      cms = applyThumbAt(cms, ref, `https://blob.test/cms/migrated-thumb.webp`)
    }
    expect(collectMissingThumbs(cms)).toEqual([])
  })
})

describe('applyThumbAt', () => {
  it('sets the sibling thumb key without mutating the input', () => {
    const cms = fixture()
    const ref: ThumbRef = { section: 'groups', index: 0, key: 'photoUrl', thumbKey: 'photoThumbUrl', url: 'https://blob.test/cms/group-kids.webp' }
    const next = applyThumbAt(cms, ref, 'https://blob.test/cms/group-kids-thumb.webp')

    expect(next).not.toBe(cms)
    expect(next.groups[0].photoThumbUrl).toBe('https://blob.test/cms/group-kids-thumb.webp')
    expect(cms.groups[0].photoThumbUrl).toBeUndefined() // source intact
    expect(next.groups[0].name).toBe('Дети 6-8') // siblings preserved
  })

  it('writes album thumbs aligned by index keeping empty placeholders', () => {
    const cms = fixture()
    const ref: ThumbRef = {
      section: 'lifePosts',
      index: 0,
      key: 'albumPhotoUrls',
      thumbKey: 'albumThumbUrls',
      url: 'https://blob.test/cms/a1.webp',
      albumIndex: 0,
    }
    const next = applyThumbAt(cms, ref, 'https://blob.test/cms/a1-thumb.webp')
    expect(next.lifePosts[0].albumThumbUrls).toEqual([
      'https://blob.test/cms/a1-thumb.webp',
      'https://blob.test/cms/a2-thumb.webp',
    ])
    expect(next.lifePosts[0].albumPhotoUrls).toHaveLength(2) // urls untouched
  })

  it('creates the album thumb array when absent', () => {
    const cms = fixture()
    delete (cms.lifePosts[0] as { albumThumbUrls?: string[] }).albumThumbUrls
    const ref: ThumbRef = {
      section: 'lifePosts',
      index: 0,
      key: 'albumPhotoUrls',
      thumbKey: 'albumThumbUrls',
      url: 'https://blob.test/cms/a2.webp',
      albumIndex: 1,
    }
    const next = applyThumbAt(cms, ref, 'https://blob.test/cms/a2-thumb.webp')
    expect(next.lifePosts[0].albumThumbUrls).toEqual(['', 'https://blob.test/cms/a2-thumb.webp'])
  })
})
