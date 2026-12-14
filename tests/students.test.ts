import { describe, it, expect } from 'vitest'
import type { Student, StudentSubscription } from '../src/types/students'
import {
  addDays,
  currentSubscription,
  daysUntil,
  expiringList,
  formatReminderMessage,
  moscowToday,
  reminderCandidates,
  subscriptionStatus,
  studentInputSchema,
} from '../src/lib/students'

function sub(partial: Partial<StudentSubscription>): StudentSubscription {
  return {
    id: 's1',
    tariffName: 'Абонемент на 8 занятий',
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    ...partial,
  }
}

function student(partial: Partial<Student>): Student {
  return {
    id: 'st1',
    name: 'Иван Иванов',
    phone: '+79123456789',
    kind: 'child',
    parentName: 'Мария Иванова',
    subscriptions: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...partial,
  }
}

describe('dates', () => {
  it('computes today in Moscow time (UTC+3)', () => {
    expect(moscowToday(new Date('2026-12-14T20:59:00Z'))).toBe('2026-12-14')
    expect(moscowToday(new Date('2026-12-14T21:00:00Z'))).toBe('2026-12-15')
  })

  it('adds days across month boundaries', () => {
    expect(addDays('2026-12-25', 10)).toBe('2027-01-04')
  })

  it('counts days until a date', () => {
    expect(daysUntil('2026-12-15', '2026-12-14')).toBe(1)
    expect(daysUntil('2026-12-14', '2026-12-14')).toBe(0)
    expect(daysUntil('2026-12-10', '2026-12-14')).toBe(-4)
  })
})

describe('subscription status', () => {
  it('picks the latest subscription by end date', () => {
    const s = student({
      subscriptions: [sub({ id: 'old', endDate: '2026-11-01' }), sub({ id: 'new', endDate: '2026-12-20' })],
    })
    expect(currentSubscription(s)?.id).toBe('new')
  })

  it('marks an expiring subscription inside the 7-day window', () => {
    const s = student({ subscriptions: [sub({ endDate: '2026-12-18' })] })
    expect(subscriptionStatus(s, '2026-12-14')).toMatchObject({ state: 'expiring', daysLeft: 4 })
    expect(subscriptionStatus(s, '2026-12-18')).toMatchObject({ state: 'expiring', daysLeft: 0 })
  })

  it('marks expired and active subscriptions', () => {
    expect(subscriptionStatus(student({ subscriptions: [sub({ endDate: '2026-12-13' })] }), '2026-12-14').state).toBe('expired')
    expect(subscriptionStatus(student({ subscriptions: [sub({ endDate: '2026-12-25' })] }), '2026-12-14').state).toBe('active')
    expect(subscriptionStatus(student({}), '2026-12-14').state).toBe('none')
  })
})

describe('reminders', () => {
  it('lists only students whose current subscription expires within 7 days', () => {
    const list = [
      student({ id: 'a', name: 'Анна', subscriptions: [sub({ endDate: '2026-12-17' })] }),
      student({ id: 'b', name: 'Борис', subscriptions: [sub({ endDate: '2026-12-30' })] }),
      student({ id: 'c', name: 'Вера', subscriptions: [sub({ endDate: '2026-12-10' })] }),
    ]
    expect(expiringList(list, '2026-12-14').map((i) => i.student.id)).toEqual(['a'])
  })

  it('skips subscriptions that were already reminded', () => {
    const list = [
      student({ id: 'a', subscriptions: [sub({ endDate: '2026-12-17', remindedAt: '2026-12-14T10:00:00.000Z' })] }),
      student({ id: 'b', subscriptions: [sub({ endDate: '2026-12-17', remindedAt: null })] }),
    ]
    expect(reminderCandidates(list, '2026-12-14').map((i) => i.student.id)).toEqual(['b'])
  })

  it('formats a telegram digest with escaped names and days left', () => {
    const items = expiringList(
      [student({ name: 'Иван <Иванов>', subscriptions: [sub({ endDate: '2026-12-17' })] })],
      '2026-12-14',
    )
    const message = formatReminderMessage(items)
    expect(message).toContain('Иван &lt;Иванов&gt;')
    expect(message).toContain('+7 (912) 345-67-89')
    expect(message).toContain('17.12.2026')
    expect(message).toContain('осталось 3 дн.')
  })
})

describe('studentInputSchema', () => {
  const valid = {
    name: 'Иван Иванов',
    phone: '+79123456789',
    kind: 'child',
    parentName: 'Мария',
    healthNotes: '',
    subscriptions: [
      { id: 'x', tariffName: 'Абонемент на 8 занятий', startDate: '2026-12-01', endDate: '2026-12-31' },
    ],
  }

  it('accepts a valid student', () => {
    expect(studentInputSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects a bad phone or date', () => {
    expect(studentInputSchema.safeParse({ ...valid, phone: 'abc' }).success).toBe(false)
    expect(
      studentInputSchema.safeParse({
        ...valid,
        subscriptions: [{ ...valid.subscriptions[0], endDate: '31.12.2026' }],
      }).success,
    ).toBe(false)
  })
})
