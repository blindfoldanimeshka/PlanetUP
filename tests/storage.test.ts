import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { CmsData } from '../src/types/cms'
import { siteContent } from '../src/data/content'

/* ------------------------------------------------------------------ */
/*  In-memory fake for the MinIO object seam (src/lib/objectStore).    */
/*  State lives in a module-level Map shared between the fake the      */
/*  storage layer uses and the one tests inspect.                      */
/* ------------------------------------------------------------------ */

const { fake } = vi.hoisted(() => {
  const objects = new Map<string, unknown>()
  const calls = { put: vi.fn(), remove: vi.fn() }
  return {
    fake: {
      objects,
      calls,
      reset(): void {
        objects.clear()
        calls.put.mockClear()
        calls.remove.mockClear()
      },
    },
  }
})

vi.mock('../src/lib/objectStore.js', () => ({
  getMinioConfig: vi.fn(() => ({
    endpoint: 'minio.test',
    port: 9000,
    useSSL: true,
    accessKey: 'a',
    secretKey: 's',
    bucket: 'planetup',
    publicUrl: '',
  })),
  getClient: vi.fn(async () => ({})),
  getJson: vi.fn(async (key: string) => (fake.objects.has(key) ? fake.objects.get(key) : null)),
  putJson: vi.fn(async (key: string, value: unknown) => {
    fake.objects.set(key, structuredClone(value))
    fake.calls.put(key, value)
  }),
  removeObject: vi.fn(async (key: string) => {
    fake.objects.delete(key)
    fake.calls.remove(key)
  }),
  putBuffer: vi.fn(async () => {}),
}))

vi.stubEnv('MINIO_ENDPOINT', 'minio.test')
vi.stubEnv('MINIO_ACCESS_KEY', 'test-access-key')
vi.stubEnv('MINIO_SECRET_KEY', 'test-secret-key-0123456789')

/* eslint-disable import/first */
import {
  getContent,
  setContent,
  getGroups,
  upsertGroup,
  deleteGroup,
  getSubscriptions,
  upsertSubscription,
  deleteSubscription,
  getTrainers,
  upsertTrainer,
  deleteTrainer,
  getGallery,
  addGalleryItem,
  deleteGalleryItem,
  getLifePosts,
  upsertLifePost,
  deleteLifePost,
  getTestimonials,
  upsertTestimonial,
  deleteTestimonial,
  getSettings,
  updateSettings,
  addSubmission,
  getSubmissions,
  deleteSubmission,
  updateSubmissionStatus,
  claimSubmissionRateLimit,
  checkAdminLoginRateLimit,
  resetAdminLoginRateLimit,
} from '../src/lib/storage'
/* eslint-enable import/first */

// Spread the current static defaults so baseContent always satisfies CmsData
// even when new CMS fields are introduced.
const baseContent: CmsData = {
  ...siteContent,
  trainers: [],
  subscriptions: [],
  groups: [],
  faq: [],
  testimonials: [],
  lifePosts: [],
  gallery: [],
  settings: {
    ...siteContent.settings,
    phone: '+7 (900) 000-00-00',
    phoneHref: 'tel:+79000000000',
    address: 'Долгопрудный',
    email: 'a@b.ru',
    social: { vk: 'vk.com/x', telegram: 't.me/x', whatsapp: 'wa.me/x' },
    hero: { title: 'T', subtitle: 'S' },
    seo: { title: 'T', description: 'D' },
  },
}

beforeEach(() => {
  fake.reset()
})

describe('content get/set', () => {
  it('returns null before any content is seeded', async () => {
    expect(await getContent()).toBeNull()
  })

  it('round-trips content via setContent/getContent', async () => {
    const data: CmsData = { ...baseContent, groups: [{ id: 'g1', name: 'A', category: 'adults', level: 'l', schedule: [], description: 'd', photoUrl: '/media/a.webp' }] }
    await setContent(data)
    const got = await getContent()
    expect(got?.groups[0].name).toBe('A')
  })

  it('stores content as the state/content.json object', async () => {
    await setContent(baseContent)
    expect(fake.objects.has('state/content.json')).toBe(true)
  })
})

describe('groups CRUD', () => {
  it('getGroups returns [] when content missing', async () => {
    expect(await getGroups()).toEqual([])
  })

  it('upsertGroup adds a new group', async () => {
    await setContent({ ...baseContent, groups: [] })
    await upsertGroup({ id: 'g1', name: 'Акробатика', category: 'adults', level: 'Начинающие', schedule: [], description: 'd', photoUrl: '/media/a.webp' })
    const groups = await getGroups()
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('Акробатика')
  })

  it('upsertGroup updates an existing group with the same id', async () => {
    await setContent({
      ...baseContent,
      groups: [{ id: 'g1', name: 'Old', category: 'adults', level: 'l', schedule: [], description: 'd', photoUrl: '/media/a.webp' }],
    })
    await upsertGroup({ id: 'g1', name: 'New', category: 'kids', level: 'l2', schedule: [], description: 'd2', photoUrl: '/media/b.webp' })
    const groups = await getGroups()
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('New')
    expect(groups[0].category).toBe('kids')
  })

  it('deleteGroup removes the group by id', async () => {
    await setContent({
      ...baseContent,
      groups: [
        { id: 'g1', name: 'A', category: 'adults', level: 'l', schedule: [], description: 'd', photoUrl: '/media/a.webp' },
        { id: 'g2', name: 'B', category: 'kids', level: 'l', schedule: [], description: 'd', photoUrl: '/media/b.webp' },
      ],
    })
    await deleteGroup('g1')
    const groups = await getGroups()
    expect(groups.map((g) => g.id)).toEqual(['g2'])
  })

  it('mutate throws when content is not seeded', async () => {
    await expect(upsertGroup({ id: 'g1', name: 'A', category: 'adults', level: 'l', schedule: [], description: 'd', photoUrl: '/media/a.webp' })).rejects.toThrow('Content not seeded')
  })
})

describe('subscriptions CRUD', () => {
  it('adds and updates a subscription', async () => {
    await setContent({ ...baseContent, subscriptions: [] })
    await upsertSubscription({ id: 's1', name: 'Разовое', price: '500 ₽', description: 'd', conditions: 'c', sortOrder: 1 })
    await upsertSubscription({ id: 's1', name: 'Разовое 2', price: '600 ₽', description: 'd', conditions: 'c', sortOrder: 1 })
    const subs = await getSubscriptions()
    expect(subs).toHaveLength(1)
    expect(subs[0].name).toBe('Разовое 2')
    expect(subs[0].sortOrder).toBe(1)
  })

  it('deletes a subscription', async () => {
    await setContent({ ...baseContent, subscriptions: [{ id: 's1', name: 'A', price: 'p', description: 'd', conditions: 'c', sortOrder: 1 }] })
    await deleteSubscription('s1')
    expect(await getSubmissions()).not.toContainEqual(expect.objectContaining({ id: 's1' }))
    expect(await getSubscriptions()).toEqual([])
  })
})

describe('trainers CRUD', () => {
  it('upserts and deletes trainers', async () => {
    await setContent({ ...baseContent, trainers: [] })
    await upsertTrainer({ id: 't1', name: 'Иван', specialization: 'Акробатика', bio: 'bio', photoUrl: '/media/t.webp' })
    expect(await getTrainers()).toHaveLength(1)
    await upsertTrainer({ id: 't1', name: 'Иван 2', specialization: 's', bio: 'b', photoUrl: '/media/t.webp' })
    expect((await getTrainers())[0].name).toBe('Иван 2')
    await deleteTrainer('t1')
    expect(await getTrainers()).toEqual([])
  })
})

describe('gallery CRUD', () => {
  it('addGalleryItem appends, deleteGalleryItem removes', async () => {
    await setContent({ ...baseContent, gallery: [] })
    await addGalleryItem({ id: 'gal1', photoUrl: '/media/g.webp', category: 'adults', sortOrder: 1 })
    await addGalleryItem({ id: 'gal2', photoUrl: '/media/g2.webp', category: 'kids', sortOrder: 2 })
    const gallery = await getGallery()
    expect(gallery).toHaveLength(2)
    await deleteGalleryItem('gal1')
    expect((await getGallery()).map((x) => x.id)).toEqual(['gal2'])
  })
})

describe('life posts CRUD', () => {
  it('upserts and deletes a life post', async () => {
    await setContent({ ...baseContent, lifePosts: [] })
    await upsertLifePost({ id: 'l1', title: 'Сборы', text: 'text', date: '2026-01-01', coverPhotoUrl: '/media/l.webp', albumPhotoUrls: [] })
    const posts = await getLifePosts()
    expect(posts).toHaveLength(1)
    expect(posts[0].title).toBe('Сборы')
    await deleteLifePost('l1')
    expect(await getLifePosts()).toEqual([])
  })
})

describe('testimonials CRUD', () => {
  it('upserts and deletes a testimonial', async () => {
    await setContent({ ...baseContent, testimonials: [] })
    await upsertTestimonial({ id: 'r1', name: 'Мария', text: 'Отличная студия' })
    expect(await getTestimonials()).toHaveLength(1)
    await upsertTestimonial({ id: 'r1', name: 'Мария', text: 'Обновлено' })
    expect((await getTestimonials())[0].text).toBe('Обновлено')
    await deleteTestimonial('r1')
    expect(await getTestimonials()).toEqual([])
  })
})

describe('settings', () => {
  it('getSettings returns null without content', async () => {
    expect(await getSettings()).toBeNull()
  })

  it('updateSettings persists new values', async () => {
    await setContent(baseContent)
    await updateSettings({ ...baseContent.settings, email: 'new@mail.ru' })
    const settings = await getSettings()
    expect(settings?.email).toBe('new@mail.ru')
  })

  it('updateSettings throws when content not seeded', async () => {
    await expect(updateSettings(baseContent.settings)).rejects.toThrow('Content not seeded')
  })
})

describe('submissions', () => {
  let ms = 1_700_000_000_000

  beforeEach(() => {
    vi.spyOn(Date, 'now').mockImplementation(() => ++ms)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('addSubmission creates a new submission with status new', async () => {
    const sub = await addSubmission({ formType: 'child' })
    expect(sub.id).toMatch(/^sub-\d+$/)
    expect(sub.status).toBe('new')
    expect(sub.payload).toEqual({ formType: 'child' })
  })

  it('getSubmissions returns [] when empty', async () => {
    expect(await getSubmissions()).toEqual([])
  })

  it('getSubmissions returns stored submissions, newest first', async () => {
    await addSubmission({ a: 1 })
    await addSubmission({ a: 2 })
    const subs = await getSubmissions()
    expect(subs).toHaveLength(2)
    expect(subs[0].payload).toEqual({ a: 2 }) // newest first
  })

  it('deleteSubmission removes by id', async () => {
    const sub1 = await addSubmission({ a: 1 })
    const sub2 = await addSubmission({ a: 2 })
    await deleteSubmission(sub1.id)
    const subs = await getSubmissions()
    expect(subs.map((s) => s.id)).toEqual([sub2.id])
  })

  it('updateSubmissionStatus updates only the matching id', async () => {
    const sub1 = await addSubmission({ a: 1 })
    const sub2 = await addSubmission({ a: 2 })
    await updateSubmissionStatus(sub1.id, 'processed')
    const subs = await getSubmissions()
    const byId = Object.fromEntries(subs.map((s) => [s.id, s]))
    expect(byId[sub1.id].status).toBe('processed')
    expect(byId[sub2.id].status).toBe('new')
  })
})

describe('booking rate limit (in-memory)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows the first claim per IP and blocks within the window', async () => {
    expect(await claimSubmissionRateLimit('1.2.3.4')).toBe(true)
    expect(await claimSubmissionRateLimit('1.2.3.4')).toBe(false)
    // other IPs are independent
    expect(await claimSubmissionRateLimit('5.6.7.8')).toBe(true)
  })

  it('unblocks after the 60s window passes', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    expect(await claimSubmissionRateLimit('7.7.7.7')).toBe(true)
    expect(await claimSubmissionRateLimit('7.7.7.7')).toBe(false)
    vi.setSystemTime(60_001)
    expect(await claimSubmissionRateLimit('7.7.7.7')).toBe(true)
  })
})

describe('admin login rate limit (in-memory)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows up to 5 attempts then blocks with retryAfter', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await checkAdminLoginRateLimit('9.9.9.9')
      expect(r.allowed).toBe(true)
    }
    const blocked = await checkAdminLoginRateLimit('9.9.9.9')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(0)
  })

  it('resetAdminLoginRateLimit clears the counter', async () => {
    for (let i = 0; i < 5; i++) await checkAdminLoginRateLimit('9.9.9.9')
    await resetAdminLoginRateLimit('9.9.9.9')
    expect((await checkAdminLoginRateLimit('9.9.9.9')).allowed).toBe(true)
  })

  it('unblocks after the 15-minute window', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
    for (let i = 0; i < 5; i++) await checkAdminLoginRateLimit('8.8.8.8')
    expect((await checkAdminLoginRateLimit('8.8.8.8')).allowed).toBe(false)
    vi.setSystemTime(15 * 60_000 + 1)
    expect((await checkAdminLoginRateLimit('8.8.8.8')).allowed).toBe(true)
  })
})
