import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  getStudents: vi.fn(),
  upsertStudent: vi.fn(),
  deleteStudent: vi.fn(),
  runStudentReminders: vi.fn(),
}))

vi.mock('../src/lib/storage.js', () => ({
  getStudents: mocks.getStudents,
  upsertStudent: mocks.upsertStudent,
  deleteStudent: mocks.deleteStudent,
}))

vi.mock('../src/lib/studentsReminder.js', () => ({
  runStudentReminders: mocks.runStudentReminders,
}))

vi.mock('../src/lib/adminAuth.js', () => ({
  hasValidAdminSession: vi.fn(() => true),
}))

import handler from '../api/students.js'

function mockRes() {
  const json = vi.fn()
  const setHeader = vi.fn()
  const status = vi.fn(() => ({ json, setHeader }))
  return { status, json, setHeader }
}

const req = (method: string, extra: Record<string, unknown> = {}) =>
  ({ method, headers: { cookie: 'c', 'x-csrf-token': 't' }, query: {}, ...extra }) as never

const validStudent = {
  name: 'Иван Иванов',
  phone: '+7 (912) 345-67-89',
  kind: 'child',
  parentName: 'Мария',
  subscriptions: [
    { id: 'sub1', tariffName: 'Абонемент на 8 занятий', startDate: '2026-12-01', endDate: '2026-12-31' },
  ],
}

describe('students API', () => {
  beforeEach(() => {
    mocks.getStudents.mockReset().mockResolvedValue([])
    mocks.upsertStudent.mockReset()
    mocks.deleteStudent.mockReset()
    mocks.runStudentReminders.mockReset()
  })

  it('lists students', async () => {
    const res = mockRes()
    await handler(req('GET'), res as never)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(mocks.getStudents).toHaveBeenCalled()
  })

  it('creates a student and normalises the phone', async () => {
    mocks.upsertStudent.mockImplementation(async (input: unknown) => ({ id: 'st1', ...(input as object) }))
    const res = mockRes()
    await handler(req('POST', { body: validStudent }), res as never)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(mocks.upsertStudent).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '79123456789', name: 'Иван Иванов' }),
    )
  })

  it('rejects an invalid student', async () => {
    const res = mockRes()
    await handler(req('POST', { body: { ...validStudent, phone: 'abc' } }), res as never)
    expect(res.status).toHaveBeenCalledWith(400)
    expect(mocks.upsertStudent).not.toHaveBeenCalled()
  })

  it('deletes by id and requires the id', async () => {
    const okRes = mockRes()
    await handler(req('DELETE', { query: { id: 'st1' } }), okRes as never)
    expect(mocks.deleteStudent).toHaveBeenCalledWith('st1')

    const badRes = mockRes()
    await handler(req('DELETE', { query: {} }), badRes as never)
    expect(badRes.status).toHaveBeenCalledWith(400)
  })

  it('runs reminders on demand', async () => {
    mocks.runStudentReminders.mockResolvedValue({ date: '2026-12-14', due: 1, sent: 'sent', studentNames: ['Иван'] })
    const res = mockRes()
    await handler(req('POST', { query: { action: 'remind' } }), res as never)

    expect(res.status).toHaveBeenCalledWith(200)
    expect(mocks.runStudentReminders).toHaveBeenCalled()
  })
})
