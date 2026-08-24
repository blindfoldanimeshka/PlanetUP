import type { CmsData } from '../src/types/cms.js'

/**
 * Pure core of `scripts/migrate-thumbs.ts` — kept DOM/IO-free so vitest can
 * verify plan collection and patch application without Redis/Blob/sharp.
 *
 * The migration backfills thumbnail variants for photos uploaded before the
 * dual-variant pipeline existed. Only absolute http(s) URLs are migrated:
 * `/media/...` static assets are already optimized at build time.
 */

export type ThumbSection =
  | 'trainers'
  | 'groups'
  | 'testimonials'
  | 'lifePosts'
  | 'gallery'

export interface ThumbRef {
  section: ThumbSection
  index: number
  /** Item field holding the full-size URL. */
  key: 'photoUrl' | 'coverPhotoUrl' | 'albumPhotoUrls'
  /** Sibling item key receiving the thumb URL. */
  thumbKey: string
  url: string
  /** Position inside albumPhotoUrls when key === 'albumPhotoUrls'. */
  albumIndex?: number
}

function isMigratableUrl(url: string): boolean {
  return /^https:\/\//.test(url)
}

function singlePhotoRefs(
  section: ThumbSection,
  items: Array<Record<string, unknown>>,
  key: string,
  thumbKey: string,
): ThumbRef[] {
  const refs: ThumbRef[] = []
  items.forEach((item, index) => {
    const url = item[key]
    const hasThumb =
      typeof item[thumbKey] === 'string' && (item[thumbKey] as string).trim() !== ''
    if (!hasThumb && typeof url === 'string' && isMigratableUrl(url)) {
      refs.push({ section, index, key: key as ThumbRef['key'], thumbKey, url })
    }
  })
  return refs
}

/** Every photo in the CMS that still lacks a thumbnail variant. */
export function collectMissingThumbs(cms: CmsData): ThumbRef[] {
  return [
    ...singlePhotoRefs('trainers', cms.trainers, 'photoUrl', 'photoThumbUrl'),
    ...singlePhotoRefs('groups', cms.groups, 'photoUrl', 'photoThumbUrl'),
    ...singlePhotoRefs('testimonials', cms.testimonials, 'photoUrl', 'photoThumbUrl'),
    ...singlePhotoRefs('lifePosts', cms.lifePosts, 'coverPhotoUrl', 'coverThumbUrl'),
    ...cms.lifePosts.flatMap((post, index): ThumbRef[] => {
      const stored = post.albumThumbUrls ?? []
      return post.albumPhotoUrls.flatMap((url, albumIndex): ThumbRef[] => {
        const existing = stored[albumIndex]
        if (typeof existing === 'string' && existing.trim() !== '') return []
        if (!isMigratableUrl(url)) return []
        return [
          {
            section: 'lifePosts',
            index,
            key: 'albumPhotoUrls',
            thumbKey: 'albumThumbUrls',
            url,
            albumIndex,
          },
        ]
      })
    }),
    ...singlePhotoRefs('gallery', cms.gallery, 'photoUrl', 'photoThumbUrl'),
  ]
}

function withItem(
  cms: CmsData,
  section: ThumbSection,
  index: number,
  patch: Record<string, unknown>,
): CmsData {
  const list = [...(cms[section] as Array<Record<string, unknown>>)]
  list[index] = { ...list[index], ...patch }
  return { ...cms, [section]: list } as CmsData
}

/** Immutable update writing one thumb URL where `ref` points. */
export function applyThumbAt(cms: CmsData, ref: ThumbRef, thumbUrl: string): CmsData {
  if (ref.key === 'albumPhotoUrls') {
    const post = cms.lifePosts[ref.index]
    const urls = post.albumPhotoUrls
    const current = post.albumThumbUrls ?? []
    // Align length with the album; keep known thumbs, pad unknown slots with ''.
    const aligned = urls.map((_, i) => (typeof current[i] === 'string' ? current[i] : ''))
    aligned[ref.albumIndex ?? -1] = thumbUrl
    return withItem(cms, ref.section, ref.index, { [ref.thumbKey]: aligned })
  }
  return withItem(cms, ref.section, ref.index, { [ref.thumbKey]: thumbUrl })
}
