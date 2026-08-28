// Archived 2026-08 — Telegram blocked in RF; email (Resend) only now. NOT referenced by any live code.
//
// These functions were removed from api/submit-form.ts because api.telegram.org is
// unreachable from the RF region and the 3x HTML + 3x plain-text retry loop caused
// 504 hangs on POST /api/submit-form. Kept here for reference only.
import type { BookingFormData } from '../src/lib/validation.js'
import { formatPhone } from '../src/lib/validation.js'

// Snapshot of sourceLabels as it existed when the Telegram formatters were removed.
// The live copy lives in api/submit-form.ts (telegram entry kept as a data label).
const sourceLabels: Record<string, string> = {
  vk: 'ВКонтакте',
  instagram: 'Instagram',
  telegram: 'Telegram',
  friends: 'От друзей/знакомых',
  search: 'Поиск в интернете',
  advert: 'Реклама',
  other: 'Другое',
}

function formatPhoneE164(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `+${digits}`
}

// Telegram-safe HTML escaping: only b/i/u/s/a/span-class tags are allowed
// in parse_mode='HTML', so <, >, & and quotes must be escaped before send.
function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatTelegramMessage(data: BookingFormData): string {
  const common = [
    `<b>Телефон:</b> <a href="tel:${formatPhoneE164(data.phone)}">${escapeTelegramHtml(formatPhone(data.phone.replace(/\D/g, '')))}</a>`,
    `<b>Откуда узнали:</b> ${escapeTelegramHtml(sourceLabels[data.source] ?? data.source)}`,
  ]

  if (data.formType === 'child') {
    return [
      '<b>Новая заявка — ребёнок</b>',
      '',
      `<b>Имя ребёнка:</b> ${escapeTelegramHtml(data.childName)}`,
      `<b>Возраст:</b> ${escapeTelegramHtml(data.age)}`,
      `<b>Был ли опыт:</b> ${data.hasExperience === 'yes' ? 'Да' : 'Нет'}`,
      ...(data.hasExperience === 'yes' && data.experienceDetails
        ? [`<b>Опыт:</b> ${escapeTelegramHtml(data.experienceDetails)}`]
        : []),
      ...common,
      `<b>Имя родителя:</b> ${escapeTelegramHtml(data.parentName)}`,
    ].join('\n')
  }

  return [
    '<b>Новая заявка — взрослый</b>',
    '',
    `<b>Имя:</b> ${escapeTelegramHtml(data.name)}`,
    `<b>Возраст:</b> ${escapeTelegramHtml(data.age)}`,
    ...(data.previousSportExperience
      ? [`<b>Спортивный опыт:</b> ${escapeTelegramHtml(data.previousSportExperience)}`]
      : []),
    ...(data.injuries
      ? [`<b>Травмы / ограничения:</b> ${escapeTelegramHtml(data.injuries)}`]
      : []),
    ...common,
  ].join('\n')
}

function formatPlainTextFallback(data: BookingFormData): string {
  const common = [
    `Телефон: ${formatPhone(data.phone.replace(/\D/g, ''))}`,
    `Откуда узнали: ${sourceLabels[data.source] ?? data.source}`,
  ]

  if (data.formType === 'child') {
    return [
      'Новая заявка — ребёнок',
      '',
      `Имя ребёнка: ${data.childName}`,
      `Возраст: ${data.age}`,
      `Был ли опыт: ${data.hasExperience === 'yes' ? 'Да' : 'Нет'}`,
      ...(data.hasExperience === 'yes' && data.experienceDetails
        ? [`Опыт: ${data.experienceDetails}`]
        : []),
      ...common,
      `Имя родителя: ${data.parentName}`,
    ].join('\n')
  }

  return [
    'Новая заявка — взрослый',
    '',
    `Имя: ${data.name}`,
    `Возраст: ${data.age}`,
    ...(data.previousSportExperience
      ? [`Спортивный опыт: ${data.previousSportExperience}`]
      : []),
    ...(data.injuries ? [`Травмы / ограничения: ${data.injuries}`] : []),
    ...common,
  ].join('\n')
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function sendTelegramNotification(
  botToken: string,
  chatId: string,
  data: BookingFormData
): Promise<void> {
  if (!/^\d+:[A-Za-z0-9_-]{35}$/.test(botToken)) {
    throw new Error('Invalid TELEGRAM_BOT_TOKEN format')
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`
  const htmlText = formatTelegramMessage(data)

  const payload = {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  }

  const lastError = await trySend(url, payload)
  if (lastError) {
    // Fallback to plain text — often HTML parse errors come from unexpected input.
    const fallbackPayload = {
      chat_id: chatId,
      text: formatPlainTextFallback(data),
      disable_web_page_preview: true,
    }
    const fallbackError = await trySend(url, fallbackPayload)
    if (fallbackError) {
      throw new Error(
        `Telegram send failed (HTML and plain text): ${fallbackError.message}`
      )
    }
  }
}

async function trySend(
  url: string,
  payload: Record<string, unknown>
): Promise<Error | null> {
  const maxAttempts = 3
  let lastError: Error | null = null

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const bodyText = await res.text()
      let body: Record<string, unknown> | null = null
      try {
        body = JSON.parse(bodyText)
      } catch {
        // Non-JSON response
      }

      if (!res.ok) {
        const description = body?.description ?? bodyText
        throw new Error(`HTTP ${res.status}: ${description}`)
      }

      if (body && body.ok === false) {
        const description = String(body.description ?? 'Unknown Telegram error')
        throw new Error(`Telegram API error: ${description}`)
      }

      return null
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))
      if (attempt < maxAttempts) {
        await sleep(500 * attempt)
      }
    }
  }

  return lastError
}