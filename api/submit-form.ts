import type { VercelRequest, VercelResponse } from '@vercel/node'
import {
  bookingSchema,
  formatPhone,
  deepSanitize,
  type BookingFormData,
} from '../src/lib/validation.js'
import { escapeHtml } from '../src/lib/escapeHtml.js'
import { addSubmission, claimSubmissionRateLimit } from '../src/lib/storage.js'
import { notifyTelegram } from '../src/lib/telegram.js'

// Rate limiting — shared Upstash Redis (atomic SET NX EX); survives cold starts.
const sourceLabels: Record<string, string> = {
  vk: 'ВКонтакте',
  instagram: 'Instagram',
  telegram: 'Telegram',
  friends: 'От друзей/знакомых',
  search: 'Поиск в интернете',
  advert: 'Реклама',
  other: 'Другое',
}

function formatEmailHtml(data: BookingFormData): string {
  const rows: string[] = []

  if (data.formType === 'child') {
    rows.push(
      row('Тип заявки', 'Ребёнок'),
      row('Имя ребёнка', data.childName),
      row('Возраст', data.age),
      row('Был ли опыт', data.hasExperience === 'yes' ? 'Да' : 'Нет'),
      ...(data.hasExperience === 'yes' && data.experienceDetails
        ? [row('Опыт', data.experienceDetails)]
        : []),
      row('Телефон', formatPhone(data.phone.replace(/\D/g, ''))),
      row('Имя родителя', data.parentName),
      row('Откуда узнали', sourceLabels[data.source] ?? data.source)
    )
  } else {
    rows.push(
      row('Тип заявки', 'Взрослый'),
      row('Имя', data.name),
      row('Возраст', data.age),
      ...(data.previousSportExperience
        ? [row('Спортивный опыт', data.previousSportExperience)]
        : []),
      ...(data.injuries ? [row('Травмы / ограничения', data.injuries)] : []),
      row('Телефон', formatPhone(data.phone.replace(/\D/g, ''))),
      row('Откуда узнали', sourceLabels[data.source] ?? data.source)
    )
  }

  return [
    '<h2>Новая заявка на пробное занятие — Планета UP</h2>',
    '<table>',
    ...rows,
    '</table>',
  ].join('')
}

function row(label: string, value: string): string {
  return `<tr><td><b>${escapeHtml(label)}</b></td><td>${escapeHtml(value)}</td></tr>`
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Defense-in-depth: only accept JSON bodies. A non-JSON body could be
  // parsed into an unexpected shape by the JSON parser.
  const contentType = req.headers['content-type']
  if (typeof contentType !== 'string' || !contentType.includes('application/json')) {
    return res.status(415).json({ error: 'Unsupported Media Type' })
  }

  res.setHeader('Cache-Control', 'private, no-store, max-age=0')

  const contentLength = Number(req.headers['content-length'] ?? 0)
  if (contentLength > 64 * 1024) {
    return res.status(413).json({ error: 'Тело запроса слишком большое' })
  }

  const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
  const ipStr = Array.isArray(rawIp) ? rawIp[0].trim() : rawIp.trim()

  // Honeypot check — return 200 OK to avoid revealing detection
  if (req.body?.honeypot) {
    return res.status(200).json({ success: true })
  }

  // Rate limit: max 1 per minute per IP
  let allowed: boolean
  try {
    allowed = await claimSubmissionRateLimit(ipStr)
  } catch (err) {
    console.error('Booking rate limit unavailable:', err instanceof Error ? err.message : err)
    return res.status(503).json({ error: 'Service temporarily unavailable' })
  }
  if (!allowed) {
    return res.status(429).json({
      error: 'Слишком много заявок. Подождите минуту.',
    })
  }
  // Validate body (defense-in-depth: strip control chars from all inputs first)
  const parseResult = bookingSchema.safeParse(deepSanitize(req.body))
  if (!parseResult.success) {
    const isDev = process.env.NODE_ENV === 'development'
    return res.status(400).json({
      error: 'Некорректные данные',
      ...(isDev && { details: parseResult.error.flatten() }),
    })
  }

  const data = parseResult.data

  // Resend email copy
  const resendKey = process.env.RESEND_API_KEY
  const emailTo = process.env.NOTIFICATION_EMAIL
  if (resendKey && emailTo) {
    try {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: 'hello@planetaup.ru',
          to: emailTo,
          subject: 'Новая заявка на пробное занятие — Планета UP',
          html: formatEmailHtml(data),
        }),
      })
      if (!resendRes.ok) {
        const text = await resendRes.text().catch(() => '')
        console.error('Resend email failed:', resendRes.status, text)
      }
    } catch (err) {
      console.error(
        'Resend email failed:',
        err instanceof Error ? err.message : err
      )
    }
  }

  // Persist submission for the admin panel (non-fatal if storage fails)
  try {
    await addSubmission(data)
  } catch (err) {
    console.error('Failed to persist submission:', err instanceof Error ? err.message : err)
  }

  // Optional second channel: Telegram via the Cloudflare Worker proxy.
  // Never throws, bounded by a 2.5s timeout, skipped when env is not set.
  await notifyTelegram(data)

  return res.status(200).json({ success: true })
}
