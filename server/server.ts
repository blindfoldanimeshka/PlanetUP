import express, { type Request, type Response } from 'express'
import compression from 'compression'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { existsSync } from 'node:fs'

import uploadHandler from '../api/upload.js'
import contentHandler from '../api/content.js'
import submitFormHandler from '../api/submit-form.js'
import submissionsHandler from '../api/submissions.js'
import sessionHandler from '../api/admin/session.js'
import legalHandler from '../api/legal.js'
import studentsHandler from '../api/students.js'
import { createPagesRouter } from './pagesRouter.js'
import { runStudentReminders } from '../src/lib/studentsReminder.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const distDir = resolve(root, 'dist')
const PORT = Number(process.env.PORT || 3000)

const app = express()
app.use(express.json({ limit: '8mb' }))
app.use(express.urlencoded({ extended: true, limit: '8mb' }))

// Compress text responses (HTML/JS/CSS/JSON) for weak-device bandwidth savings.
// `compression` honours Accept-Encoding and skips already-compressed payloads.
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false
      return compression.filter(req, res)
    },
  }),
)

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, ts: Date.now() })
})

/**
 * Mount a Vercel-style `(req, res) => void` handler under an Express route.
 * VercelRequest/VercelResponse are just Node req/res, so Express' req/res are
 * structurally compatible at runtime. We cast through `unknown` to keep `tsc -b`
 * happy without fighting the two different (but runtime-identical) types.
 */
type ApiHandler = (req: Request, res: Response) => unknown | Promise<unknown>
function mount(route: string, handler: ApiHandler): void {
  app.all(route, (req: Request, res: Response) => {
    Promise.resolve((handler as unknown as (req: Request, res: Response) => unknown)(req, res)).catch(
      (err: unknown) => {
        console.error(`[${route}] error:`, err)
        if (!res.headersSent) res.status(500).json({ error: 'Internal error' })
      },
    )
  })
}

mount('/api/upload', uploadHandler as unknown as ApiHandler)
mount('/api/content', contentHandler as unknown as ApiHandler)
mount('/api/submit-form', submitFormHandler as unknown as ApiHandler)
mount('/api/submissions', submissionsHandler as unknown as ApiHandler)
mount('/api/admin/session', sessionHandler as unknown as ApiHandler)
mount('/api/legal', legalHandler as unknown as ApiHandler)
mount('/api/students', studentsHandler as unknown as ApiHandler)

// Server-rendered legal/payment pages: no JavaScript, live CMS prices.
// Must be mounted before the SPA static handler below.
app.use(createPagesRouter())

// Serve the SPA (built by `vite build` into dist/).
if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (_req: Request, res: Response) => {
    res.sendFile(resolve(distDir, 'index.html'))
  })
} else {
  app.get('*', (_req: Request, res: Response) => {
    res
      .status(200)
      .send('SPA not built. Run `npm run build` first, or mount dist/ in production.')
  })
}

app.listen(PORT, () => {
  console.log(`[site] listening on http://localhost:${PORT} (blob driver=minio)`)
})

// ── Ежедневная проверка окончания абонементов ─────────────────────────────
// Раз в час смотрим, не наступил ли новый день по Москве; если да — ищем
// абонементы, кончающиеся в ближайшие 7 дней, и шлём заказчице один дайджест
// в Telegram. Повторно за день не запускаем; повторная отправка защищена
// отметкой remindedAt на абонементе.
const REMINDER_TICK_MS = 60 * 60 * 1000
let lastReminderRunDate = ''

async function reminderTick(): Promise<void> {
  const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10)
  if (today === lastReminderRunDate) return
  lastReminderRunDate = today
  const result = await runStudentReminders()
  if (result.due > 0) {
    console.log(`[students] reminders for ${result.date}: due=${result.due} sent=${result.sent}`)
  }
}

if (process.env.STUDENTS_REMINDER_SCHEDULER !== 'off') {
  reminderTick().catch((err) => console.error('[students] reminder tick failed:', err))
  setInterval(() => {
    reminderTick().catch((err) => console.error('[students] reminder tick failed:', err))
  }, REMINDER_TICK_MS).unref()
}
