import { z } from 'zod'
import type { Student, StudentSubscription } from '../types/students.js'
import { escapeHtml } from './escapeHtml.js'
import { formatPhone } from './validation.js'

/** За сколько дней до конца абонемента напоминаем заказчице. */
export const REMINDER_WINDOW_DAYS = 7

const DAY_MS = 86_400_000
const MOSCOW_OFFSET_MS = 3 * 3_600_000

/** Сегодняшняя дата по Москве в формате YYYY-MM-DD (сервер живёт в UTC). */
export function moscowToday(now: Date = new Date()): string {
  return new Date(now.getTime() + MOSCOW_OFFSET_MS).toISOString().slice(0, 10)
}

function parseDateUtc(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return NaN
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function addDays(date: string, days: number): string {
  return new Date(parseDateUtc(date) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysUntil(date: string, today: string): number {
  return Math.round((parseDateUtc(date) - parseDateUtc(today)) / DAY_MS)
}

/** «2026-12-17» → «17.12.2026» */
export function formatDateRu(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return date
  return `${match[3]}.${match[2]}.${match[1]}`
}

/** Актуальный абонемент ученика — с самой поздней датой окончания. */
export function currentSubscription(student: Student): StudentSubscription | null {
  const list = student.subscriptions ?? []
  if (list.length === 0) return null
  return [...list].sort((a, b) => (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : 0))[0]
}

export type SubscriptionState = 'none' | 'active' | 'expiring' | 'expired'

export interface SubscriptionStatus {
  state: SubscriptionState
  subscription: StudentSubscription | null
  daysLeft: number | null
}

export function subscriptionStatus(
  student: Student,
  today: string,
  windowDays: number = REMINDER_WINDOW_DAYS,
): SubscriptionStatus {
  const subscription = currentSubscription(student)
  if (!subscription) return { state: 'none', subscription: null, daysLeft: null }

  const daysLeft = daysUntil(subscription.endDate, today)
  if (daysLeft < 0) return { state: 'expired', subscription, daysLeft }
  if (daysLeft <= windowDays) return { state: 'expiring', subscription, daysLeft }
  return { state: 'active', subscription, daysLeft }
}

export interface ExpiringItem {
  student: Student
  subscription: StudentSubscription
  daysLeft: number
}

/** Ученики, у которых текущий абонемент заканчивается в ближайшие `windowDays` дней. */
export function expiringList(
  students: Student[],
  today: string,
  windowDays: number = REMINDER_WINDOW_DAYS,
): ExpiringItem[] {
  const items: ExpiringItem[] = []
  for (const student of students) {
    const status = subscriptionStatus(student, today, windowDays)
    if (status.state === 'expiring' && status.subscription && status.daysLeft !== null) {
      items.push({ student, subscription: status.subscription, daysLeft: status.daysLeft })
    }
  }
  return items.sort((a, b) => a.daysLeft - b.daysLeft)
}

/** Из истекающих — те, кому ещё не напоминали по этому абонементу. */
export function reminderCandidates(
  students: Student[],
  today: string,
  windowDays: number = REMINDER_WINDOW_DAYS,
): ExpiringItem[] {
  return expiringList(students, today, windowDays).filter((item) => !item.subscription.remindedAt)
}

function leftText(daysLeft: number): string {
  if (daysLeft === 0) return 'заканчивается сегодня'
  return `осталось ${daysLeft} дн.`
}

/** Текст дайджеста заказчице в Telegram (HTML parse_mode). */
export function formatReminderMessage(items: ExpiringItem[]): string {
  if (items.length === 0) return ''

  const lines = items.map(({ student, subscription, daysLeft }) => {
    const name = escapeHtml(student.name)
    const parent =
      student.kind === 'child' && student.parentName?.trim()
        ? ` (${escapeHtml(student.parentName.trim())})`
        : ''
    const phoneDigits = student.phone.replace(/\D/g, '')
    const phone = escapeHtml(formatPhone(phoneDigits))
    return `• <b>${name}</b>${parent}, тел. <a href="tel:${phoneDigits}">${phone}</a> — «${escapeHtml(
      subscription.tariffName,
    )}», до ${formatDateRu(subscription.endDate)} (${leftText(daysLeft)})`
  })

  return [
    `<b>Абонементы подходят к концу</b> (${items.length})`,
    '',
    ...lines,
    '',
    'Продлить и посмотреть детали: /admin → Ученики',
  ].join('\n')
}

/* ---------------------------- Валидация ---------------------------- */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате YYYY-MM-DD')

const subscriptionInputSchema = z.object({
  id: z.string().min(1).max(64),
  tariffName: z.string().trim().min(1).max(120),
  startDate: isoDate,
  endDate: isoDate,
  remindedAt: z.string().nullable().optional(),
})

export const studentInputSchema = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .transform((value) => value.replace(/\D/g, ''))
    .pipe(z.string().regex(/^[78]\d{10}$/, 'Телефон: 11 цифр, начиная с 7 или 8')),
  kind: z.enum(['child', 'adult']),
  parentName: z.string().trim().max(120).optional(),
  birthDate: z.union([isoDate, z.literal('')]).optional(),
  healthNotes: z.string().max(2000).optional(),
  notes: z.string().max(2000).optional(),
  subscriptions: z.array(subscriptionInputSchema).max(50).default([]),
})

export type StudentInput = z.infer<typeof studentInputSchema>
