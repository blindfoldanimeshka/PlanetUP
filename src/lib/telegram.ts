import type { BookingFormData } from './validation.js'
import { formatPhone } from './validation.js'

/**
 * Telegram-уведомления о новых заявках.
 *
 * Запрос уходит НЕ в api.telegram.org (из РФ он недоступен, см. ADR-0004),
 * а в Cloudflare Worker `tg-proxy`, который держит токен бота у себя и
 * пересылает одно сообщение в Telegram. Сайт знает только URL и общий
 * секрет (`x-proxy-secret`).
 *
 * Правила, чтобы не повторить 504-инцидент:
 *  - без TELEGRAM_PROXY_URL / TELEGRAM_PROXY_SECRET — тихо пропускаем;
 *  - один запрос, без ретраев, жёсткий таймаут 2.5 сек;
 *  - функция никогда не бросает: заявка уже сохранена и письмо уже ушло.
 *
 * Персональные данные: в мессенджер уходят только статус заявки, имя и
 * телефон. Возраст, родитель, травмы, опыт и источник — только в /admin.
 */

export type TelegramResult = 'sent' | 'skipped' | 'failed'

function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function formatTelegramNotification(data: BookingFormData): string {
  const isChild = data.formType === 'child'
  const name = isChild ? data.childName : data.name

  return [
    `<b>Новая заявка — ${isChild ? 'ребёнок' : 'взрослый'}</b>`,
    '',
    `<b>Имя:</b> ${escapeTelegramHtml(name)}`,
    `<b>Телефон:</b> <a href="tel:${data.phone.replace(/\D/g, '')}">${escapeTelegramHtml(
      formatPhone(data.phone.replace(/\D/g, '')),
    )}</a>`,
    '',
    'Детали — в административной панели.',
  ].join('\n')
}

const DEFAULT_TELEGRAM_TIMEOUT_MS = 2500

/**
 * Отправляет произвольный HTML-текст в чат заказчицы через воркер-прокси.
 * `timeoutMs` по умолчанию 2.5 с (чтобы форма заявки не ждала Telegram);
 * фоновые напоминания передают больший таймаут — им скорость не важна.
 */
export async function sendTelegramText(
  text: string,
  env: NodeJS.ProcessEnv = process.env,
  options: { timeoutMs?: number } = {},
): Promise<TelegramResult> {
  const proxyUrl = env.TELEGRAM_PROXY_URL?.trim()
  const secret = env.TELEGRAM_PROXY_SECRET?.trim()
  if (!proxyUrl || !secret) return 'skipped'

  try {
    const res = await fetch(`${proxyUrl.replace(/\/+$/, '')}/notify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-proxy-secret': secret,
      },
      body: JSON.stringify({
        text,
        parse_mode: 'HTML',
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TELEGRAM_TIMEOUT_MS),
    })
    if (!res.ok) {
      console.error('Telegram notify failed: HTTP', res.status)
      return 'failed'
    }
    return 'sent'
  } catch (err) {
    console.error('Telegram notify failed:', err instanceof Error ? err.message : err)
    return 'failed'
  }
}

export async function notifyTelegram(
  data: BookingFormData,
  env: NodeJS.ProcessEnv = process.env,
): Promise<TelegramResult> {
  return sendTelegramText(formatTelegramNotification(data), env)
}
