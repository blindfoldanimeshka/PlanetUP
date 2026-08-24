/**
 * Compact, network-light view of the CMS content for weak devices / slow links.
 *
 * The full CmsData blob carries every full-size photo URL plus album arrays.
 * That JSON is small in bytes (just URLs), but the *manifest* here drops the
 * heavy fields entirely and keeps only what the first paint needs: per-item
 * thumbnail URLs (already WebP, long edge 640px) plus the textual labels.
 *
 * Served via `/api/content?view=manifest` so a low-end phone can paint the
 * gallery/grid from a few KB, then progressively enhance. DOM-free so it can
 * run on the server (seed / migration / API) and be unit-tested.
 */

import type { CmsData } from '../types/cms.js'
import { pickImgSrc } from './imageVariants.js'

export interface ContentManifest {
  gallery: { id: string; category: string; sortOrder: number; thumb: string }[]
  lifePosts: { id: string; thumb: string; title: string }[]
  groups: { id: string; name: string; thumb: string }[]
  trainers: { id: string; name: string; thumb: string }[]
  testimonials: { id: string; name: string; photo: string }[]
  texts: CmsData['texts']
  settings: CmsData['settings']
  generatedAt: string
}

export function buildContentManifest(cms: CmsData): ContentManifest {
  return {
    gallery: (cms.gallery ?? []).map((g) => ({
      id: g.id,
      category: g.category,
      sortOrder: g.sortOrder,
      thumb: pickImgSrc(g.photoUrl, g.photoThumbUrl),
    })),
    lifePosts: (cms.lifePosts ?? []).map((p) => ({
      id: p.id,
      thumb: pickImgSrc(p.coverPhotoUrl, p.coverThumbUrl),
      title: p.title,
    })),
    groups: (cms.groups ?? []).map((g) => ({
      id: g.id,
      name: g.name,
      thumb: pickImgSrc(g.photoUrl, g.photoThumbUrl),
    })),
    trainers: (cms.trainers ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      thumb: pickImgSrc(t.photoUrl, t.photoThumbUrl),
    })),
    testimonials: (cms.testimonials ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      photo: pickImgSrc(t.photoUrl, t.photoThumbUrl),
    })),
    texts: cms.texts,
    settings: cms.settings,
    generatedAt: new Date().toISOString(),
  }
}
