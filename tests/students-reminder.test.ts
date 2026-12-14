import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  getStudents: vi.fn(),
  markSubscriptionReminded: vi.fn(),
  sendTelegramText: vi.fn(),
}))

vi.mock('../src/lib/storage.js', () => ({
  getStudents: mocks.getStudents,
  markSubscriptionReminded: mocks.markSubscriptionReminded,
}))

vi.mock('../src/lib/telegram.js', () => ({
  sendTelegramText: mocks.sendTelegramText,
}))

import { runStudentReminders } from '../src/lib/studentsReminder'

const expiringStudent = {
  id: 'st1',
  name: 'Иван Иванов',
  phone: '+79123456789',
  kind: 'child' as const,
  parentName: 'Мария Иванова',
  subscriptions: [
    { id: 'sub1', tariffName: 'Абонемент на 8 занятий', startDate: '2026-12-01', endDate: '2026-12-17', remindedAt: null },
  ],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

const now = new Date('2026-12-14T09:00:00Z') // 14.12.2026 по Москве

describe('runStudentReminders', () => {
  beforeEach(() => {
    mocks.getStudents.mockReset()
    mocks.markSubscriptionReminded.mockReset()
    mocks.sendTelegramText.mockReset()
  })

  it('does nothing when nobody is expiring', async () => {
    mocks.getStudents.mockResolvedValue([
      { ...expiringStudent, subscriptions: [{ ...expiringStudent.subscriptions[0], endDate: '2026-12-30' }] },
    ])

    const result = await runStudentReminders({ now })

    expect(result).toMatchObject({ date: '2026-12-14', due: 0, sent: 'none' })
    expect(mocks.sendTelegramText).not.toHaveBeenCalled()
  })

  it('sends one digest and marks every reminded subscription', async () => {
    mocks.getStudents.mockResolvedValue([expiringStudent])
    mocks.sendTelegramText.mockResolvedValue('sent')

    const result = await runStudentReminders({ now })

    expect(result.due).toBe(1)
    expect(result.sent).toBe('sent')
    expect(mocks.sendTelegramText).toHaveBeenCalledTimes(1)
    const text = mocks.sendTelegramText.mock.calls[0][0] as string
    expect(text).toContain('Иван Иванов')
    expect(text).toContain('осталось 3 дн.')
    expect(mocks.markSubscriptionReminded).toHaveBeenCalledWith('st1', 'sub1', now.toISOString())
  })

  it('does not mark when Telegram is unavailable, so it retries tomorrow', async () => {
    mocks.getStudents.mockResolvedValue([expiringStudent])
    mocks.sendTelegramText.mockResolvedValue('failed')

    const result = await runStudentReminders({ now })

    expect(result.sent).toBe('failed')
    expect(mocks.markSubscriptionReminded).not.toHaveBeenCalled()
  })

  it('does not resend the next day once reminded', async () => {
    mocks.getStudents.mockResolvedValue([
      { ...expiringStudent, subscriptions: [{ ...expiringStudent.subscriptions[0], remindedAt: now.toISOString() }] },
    ])

    const result = await runStudentReminders({ now })

    expect(result).toMatchObject({ due: 0, sent: 'none' })
    expect(mocks.sendTelegramText).not.toHaveBeenCalled()
  })
})
