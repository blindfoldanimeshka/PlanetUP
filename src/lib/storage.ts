import { createHash } from 'node:crypto'
import type { CmsData, GalleryItem, Group, Subscription, Trainer, LifePost, Testimonial } from '../types/cms.js'
import type { Student } from '../types/students.js'
import type { StudentInput } from './students.js'
import { buildContentManifest, type ContentManifest } from './contentManifest.js'
import { getJson, putJson } from './objectStore.js'

/* ------------------------------------------------------------------ */
/*  Object keys inside the MinIO bucket (path-style addressing).       */
/*  Everything the old Upstash Redis stored now lives as JSON objects: */
/*   cms:content     -> state/content.json                             */
/*   cms:manifest    -> state/manifest.json                            */
/*   cms:submissions -> state/submissions.json (array, newest first)   */
/*  Uploaded photos stay under cms/<id>.webp next to them.             */
/* ------------------------------------------------------------------ */

const OBJECTS = {
  content: 'state/content.json',
  manifest: 'state/manifest.json',
  submissions: 'state/submissions.json',
  students: 'state/students.json',
} as const

export async function getContent(): Promise<CmsData | null> {
  return await getJson<CmsData>(OBJECTS.content)
}

export async function setContent(data: CmsData): Promise<void> {
  await putJson(OBJECTS.content, data)
}

/* ---------- Content manifest (lightweight, network-first payload) ---------- */

export async function getContentManifest(): Promise<ContentManifest | null> {
  return await getJson<ContentManifest>(OBJECTS.manifest)
}

export async function setContentManifest(manifest: ContentManifest): Promise<void> {
  await putJson(OBJECTS.manifest, manifest)
}

/**
 * Rebuild the compact manifest from the current full content and persist it.
 * Call after any write that changes photo URLs (seed, thumb migration, edits)
 * so `/api/content?view=manifest` stays in sync. No-op if content is absent.
 */
export async function refreshContentManifest(): Promise<void> {
  const content = await getContent()
  if (!content) return
  await setContentManifest(buildContentManifest(content))
}

// Section helpers — read section, mutate, write back

/**
 * Read-modify-write of a single CmsData section. Deliberately NOT locked:
 * writes are single-admin and rare, so optimistic whole-blob writes keep the
 * object-store access pattern simple. Revisit if concurrent writers appear.
 */
async function mutate<T extends keyof CmsData>(
  section: T,
  fn: (current: CmsData[T]) => CmsData[T]
): Promise<CmsData[T]> {
  const current = await getContent()
  if (!current) throw new Error('Content not seeded')
  const next = fn(current[section])
  current[section] = next
  await setContent(current)
  return next
}

/** Insert-or-replace by id, mutating the array in place. */
function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id)
  if (idx >= 0) list[idx] = item
  else list.push(item)
  return list
}

/* ---------- Schedule (groups) ---------- */

export async function getGroups(): Promise<Group[]> {
  const c = await getContent()
  return c?.groups ?? []
}

export async function upsertGroup(group: Group): Promise<void> {
  await mutate('groups', (groups: Group[]) => upsertById(groups, group))
}

export async function deleteGroup(id: string): Promise<void> {
  await mutate('groups', (groups: Group[]) => groups.filter((g: Group) => g.id !== id))
}

/* ---------- Subscriptions ---------- */

export async function getSubscriptions(): Promise<Subscription[]> {
  const c = await getContent()
  return c?.subscriptions ?? []
}

export async function upsertSubscription(sub: Subscription): Promise<void> {
  await mutate('subscriptions', (subs: Subscription[]) => upsertById(subs, sub))
}

export async function deleteSubscription(id: string): Promise<void> {
  await mutate('subscriptions', (subs: Subscription[]) => subs.filter((s) => s.id !== id))
}

/* ---------- Team ---------- */

export async function getTrainers(): Promise<Trainer[]> {
  const c = await getContent()
  return c?.trainers ?? []
}

export async function upsertTrainer(trainer: Trainer): Promise<void> {
  await mutate('trainers', (t: Trainer[]) => upsertById(t, trainer))
}

export async function deleteTrainer(id: string): Promise<void> {
  await mutate('trainers', (t: Trainer[]) => t.filter((x: Trainer) => x.id !== id))
}

/* ---------- Gallery ---------- */

export async function getGallery(): Promise<GalleryItem[]> {
  const c = await getContent()
  return c?.gallery ?? []
}

export async function addGalleryItem(item: GalleryItem): Promise<void> {
  await mutate('gallery', (g) => [...g, item])
}

export async function deleteGalleryItem(id: string): Promise<void> {
  await mutate('gallery', (g: GalleryItem[]) => g.filter((x: GalleryItem) => x.id !== id))
}

/* ---------- Life ---------- */

export async function getLifePosts(): Promise<LifePost[]> {
  const c = await getContent()
  return c?.lifePosts ?? []
}

export async function upsertLifePost(post: LifePost): Promise<void> {
  await mutate('lifePosts', (p: LifePost[]) => upsertById(p, post))
}

export async function deleteLifePost(id: string): Promise<void> {
  await mutate('lifePosts', (p: LifePost[]) => p.filter((x: LifePost) => x.id !== id))
}

/* ---------- Reviews ---------- */

export async function getTestimonials(): Promise<Testimonial[]> {
  const c = await getContent()
  return c?.testimonials ?? []
}

export async function upsertTestimonial(t: Testimonial): Promise<void> {
  await mutate('testimonials', (r: Testimonial[]) => upsertById(r, t))
}

export async function deleteTestimonial(id: string): Promise<void> {
  await mutate('testimonials', (r: Testimonial[]) => r.filter((x: Testimonial) => x.id !== id))
}

/* ---------- Settings (contacts) ---------- */

export async function getSettings(): Promise<CmsData['settings'] | null> {
  const c = await getContent()
  return c?.settings ?? null
}

export async function updateSettings(settings: CmsData['settings']): Promise<void> {
  const current = await getContent()
  if (!current) throw new Error('Content not seeded')
  current.settings = settings
  await setContent(current)
}

/* ---------- Submissions (booking inquiries) ---------- */

export interface Submission {
  id: string
  createdAt: string
  status?: 'new' | 'processed'
  payload: Record<string, unknown>
}

async function readSubmissions(): Promise<Submission[]> {
  return (await getJson<Submission[]>(OBJECTS.submissions)) ?? []
}

async function writeSubmissions(list: Submission[]): Promise<void> {
  await putJson(OBJECTS.submissions, list)
}

export async function addSubmission(payload: Record<string, unknown>): Promise<Submission> {
  const sub: Submission = {
    id: `sub-${Date.now()}`,
    createdAt: new Date().toISOString(),
    status: 'new',
    payload,
  }
  const all = await readSubmissions()
  all.unshift(sub) // newest first — same ordering the old Redis lpush gave
  await writeSubmissions(all)
  return sub
}

/** Atomically reserves one booking-form submission per client per minute. */
export async function claimSubmissionRateLimit(clientIp: string): Promise<boolean> {
  const key = createHash('sha256').update(clientIp).digest('hex')
  const now = Date.now()
  const existing = bookingLimits.get(key)
  if (existing !== undefined && existing > now) return false
  bookingLimits.set(key, now + BOOKING_RATE_LIMIT_MS)
  return true
}

export async function getSubmissions(): Promise<Submission[]> {
  return await readSubmissions()
}

export async function deleteSubmission(id: string): Promise<void> {
  const all = await readSubmissions()
  await writeSubmissions(all.filter((s) => s.id !== id))
}

export async function updateSubmissionStatus(
  id: string,
  status: 'new' | 'processed'
): Promise<void> {
  const all = await readSubmissions()
  await writeSubmissions(all.map((s) => (s.id === id ? { ...s, status } : s)))
}

/* ---------- Ученики и их абонементы (state/students.json) ---------- */

async function readStudents(): Promise<Student[]> {
  return (await getJson<Student[]>(OBJECTS.students)) ?? []
}

async function writeStudents(list: Student[]): Promise<void> {
  await putJson(OBJECTS.students, list)
}

export async function getStudents(): Promise<Student[]> {
  return await readStudents()
}

export async function saveStudents(list: Student[]): Promise<void> {
  await writeStudents(list)
}

/**
 * Создаёт или обновляет ученика. Новому назначает id/createdAt/updatedAt;
 * у существующего сохраняет createdAt, обновляет updatedAt.
 */
export async function upsertStudent(input: StudentInput): Promise<Student> {
  const all = await readStudents()
  const now = new Date().toISOString()
  const existingIndex = input.id ? all.findIndex((s) => s.id === input.id) : -1
  const existing = existingIndex >= 0 ? all[existingIndex] : undefined

  const student: Student = {
    id: existing?.id ?? input.id ?? `st-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name,
    phone: input.phone,
    kind: input.kind,
    parentName: input.parentName?.trim() || undefined,
    birthDate: input.birthDate || undefined,
    healthNotes: input.healthNotes?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    subscriptions: (input.subscriptions ?? []).map((subscription) => ({
      ...subscription,
      remindedAt: subscription.remindedAt ?? null,
    })),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }

  if (existingIndex >= 0) {
    all[existingIndex] = student
  } else {
    all.unshift(student)
  }
  await writeStudents(all)
  return student
}

export async function deleteStudent(id: string): Promise<void> {
  const all = await readStudents()
  await writeStudents(all.filter((s) => s.id !== id))
}

/** Отмечает, что по абонементу отправлено напоминание. */
export async function markSubscriptionReminded(
  studentId: string,
  subscriptionId: string,
  remindedAt: string,
): Promise<void> {
  const all = await readStudents()
  await writeStudents(
    all.map((student) =>
      student.id === studentId
        ? {
            ...student,
            subscriptions: student.subscriptions.map((subscription) =>
              subscription.id === subscriptionId ? { ...subscription, remindedAt } : subscription,
            ),
          }
        : student,
    ),
  )
}

/* ---------- Rate limiting (in-memory; per serverless instance) ----------
 * Without Redis there is no cross-instance atomic store left, so both limiter
 * now live in module-scope Maps. They reset on cold start — acceptable here:
 * booking limit is a soft anti-spam guard and the login limiter protects a
 * single-admin endpoint where per-instance enforcement still stops bursts.
 * Revisit with a shared store if multi-instance abuse becomes real.
 */

const BOOKING_RATE_LIMIT_MS = 60_000
const bookingLimits = new Map<string, number>() // hashed ip -> expiresAt (ms)

const ADMIN_LOGIN_WINDOW_MS = 15 * 60_000
const ADMIN_LOGIN_MAX_ATTEMPTS = 5
interface AdminLoginAttempt {
  count: number
  windowStart: number
}
const adminLoginLimits = new Map<string, AdminLoginAttempt>()

function hashIp(clientIp: string): string {
  return createHash('sha256').update(clientIp).digest('hex')
}

export async function checkAdminLoginRateLimit(
  clientIp: string
): Promise<{ allowed: boolean; retryAfter: number }> {
  const key = `admin:${hashIp(clientIp)}`
  const now = Date.now()
  let entry = adminLoginLimits.get(key)
  if (!entry || now - entry.windowStart >= ADMIN_LOGIN_WINDOW_MS) {
    entry = { count: 0, windowStart: now }
  }
  entry.count += 1
  adminLoginLimits.set(key, entry)
  if (entry.count > ADMIN_LOGIN_MAX_ATTEMPTS) {
    const windowEnd = entry.windowStart + ADMIN_LOGIN_WINDOW_MS
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((windowEnd - now) / 1000)) }
  }
  return { allowed: true, retryAfter: 0 }
}

export async function resetAdminLoginRateLimit(clientIp: string): Promise<void> {
  adminLoginLimits.delete(`admin:${hashIp(clientIp)}`)
}
