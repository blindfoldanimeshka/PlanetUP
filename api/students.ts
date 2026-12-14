import type { VercelRequest, VercelResponse } from '@vercel/node'
import { deleteStudent, getStudents, upsertStudent } from '../src/lib/storage.js'
import { hasValidAdminSession } from '../src/lib/adminAuth.js'
import { studentInputSchema } from '../src/lib/students.js'
import { runStudentReminders } from '../src/lib/studentsReminder.js'

/**
 * Ученики и их абонементы (только админка).
 *
 *  GET    /api/students                 — список
 *  POST   /api/students                 — создать/обновить (тело — StudentInput)
 *  POST   /api/students?action=remind   — прогнать проверку напоминаний сейчас
 *  DELETE /api/students?id=...          — удалить
 *
 * Все методы требуют админ-сессию; мутации — ещё и x-csrf-token.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0')

    if (!hasValidAdminSession(req.headers.cookie, req.headers['x-csrf-token'])) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }

    if (req.method === 'GET') {
      res.status(200).json(await getStudents())
      return
    }

    if (req.method === 'POST' && req.query?.action === 'remind') {
      res.status(200).json(await runStudentReminders())
      return
    }

    if (req.method === 'POST') {
      const parsed = studentInputSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid student data', details: parsed.error.flatten().fieldErrors })
        return
      }
      res.status(200).json(await upsertStudent(parsed.data))
      return
    }

    if (req.method === 'DELETE') {
      const id = req.query?.id
      if (typeof id !== 'string' || !id) {
        res.status(400).json({ error: 'id required' })
        return
      }
      await deleteStudent(id)
      res.status(200).json({ ok: true })
      return
    }

    res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    console.error('Students API error:', err)
    res.status(500).json({ error: 'Internal error' })
  }
}
