import type { CmsData, OrderableSection, SiteSettings, SiteTexts } from '../types/cms.js'
import { siteContent } from '../data/content.js'

const ORDERABLE_SECTIONS = ['subscriptions', 'groups', 'faq', 'testimonials', 'gallery'] as const

function fillSortOrders(arr: OrderableSection[]): OrderableSection[] {
  return arr.map((item, i) =>
    typeof item.sortOrder === 'number' ? item : { ...item, sortOrder: i + 1 },
  )
}

/**
 * Fill a raw CMS blob with the missing per-item `sortOrder` index.
 *
 * Blobs saved before the «Порядок показа» revision have no `sortOrder` on
 * OrderableSection items; the strict schema rejects them on save (http 400).
 * Filling by array index keeps the stored relative order and makes both the
 * admin editor and the PUT endpoint accept such blobs again.
 */
export function fillMissingSortOrders(stored: Partial<CmsData>): Partial<CmsData> {
  const out = stored as Record<string, unknown>
  for (const key of ORDERABLE_SECTIONS) {
    const arr = out[key]
    if (Array.isArray(arr)) out[key] = fillSortOrders(arr as OrderableSection[])
  }
  return out as Partial<CmsData>
}

/**
 * Fill missing CMS fields with the static defaults.
 *
 * Redis blobs created before a given CMS revision lack the newer keys
 * (`features`, `texts`, `settings.mapUrl`, …). Merging over the defaults:
 *  - lets every consumer read a complete `CmsData` without optional chaining;
 *  - keeps Zod's strict `cmsDataSchema` happy when the admin saves an older
 *    blob back (the save itself migrates the stored data);
 *  - preserves existing keys as-is — including deliberately emptied arrays,
 *    so hiding a section by deleting its items keeps working.
 */
export function normalizeCmsData(stored: unknown): CmsData {
  const raw = (stored ?? {}) as Partial<CmsData>
  const settings: Partial<SiteSettings> = raw.settings ?? {}
  const texts: Partial<SiteTexts> = raw.texts ?? {}

  return fillMissingSortOrders({
    trainers: raw.trainers ?? siteContent.trainers,
    subscriptions: raw.subscriptions ?? siteContent.subscriptions,
    groups: raw.groups ?? siteContent.groups,
    faq: raw.faq ?? siteContent.faq,
    testimonials: raw.testimonials ?? siteContent.testimonials,
    lifePosts: raw.lifePosts ?? siteContent.lifePosts,
    gallery: raw.gallery ?? siteContent.gallery,
    features: raw.features ?? siteContent.features,
    settings: {
      ...siteContent.settings,
      ...settings,
      mapUrl: settings.mapUrl ?? siteContent.settings.mapUrl,
      social: { ...siteContent.settings.social, ...settings.social },
      hero: { ...siteContent.settings.hero, ...settings.hero },
      seo: { ...siteContent.settings.seo, ...settings.seo },
    },
    texts: {
      nav: { ...siteContent.texts.nav, ...texts.nav },
      headings: { ...siteContent.texts.headings, ...texts.headings },
      booking: { ...siteContent.texts.booking, ...texts.booking },
      heroEyebrow: texts.heroEyebrow ?? siteContent.texts.heroEyebrow,
      heroNote: texts.heroNote ?? siteContent.texts.heroNote,
      teamIntro: texts.teamIntro ?? siteContent.texts.teamIntro,
      scheduleEmptyDay: texts.scheduleEmptyDay ?? siteContent.texts.scheduleEmptyDay,
      footerTagline: texts.footerTagline ?? siteContent.texts.footerTagline,
    },
  }) as CmsData
}
