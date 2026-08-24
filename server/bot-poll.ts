import { getAdminState, isAdmin } from '../src/lib/storage.js'
import { handleCommand, handleCallback } from '../api/tg/bot.js'
import { tgFetch, sendMessage } from '../api/tg/webhook.js'

const token = process.env.TELEGRAM_BOT_TOKEN
if (!token) {
  throw new Error('[bot] TELEGRAM_BOT_TOKEN is required')
}
const TOKEN: string = token

interface TgPhotoSize {
  file_id: string
}
interface TgUpdateLike {
  update_id: number
  message?: { chat?: { id?: number }; text?: string; photo?: TgPhotoSize[] }
  callback_query?: { id: string; data?: string; message?: { chat?: { id?: number } } }
}

const POLL_TIMEOUT = 30
const ALLOWED_UPDATES = ['message', 'callback_query']
let lastUpdateId = 0

async function poll(): Promise<void> {
  const data = (await tgFetch(TOKEN, 'getUpdates', {
    offset: lastUpdateId + 1,
    timeout: POLL_TIMEOUT,
    allowed_updates: ALLOWED_UPDATES,
  })) as { ok: boolean; result?: TgUpdateLike[] }

  if (!data.ok || !data.result) return

  for (const update of data.result) {
    lastUpdateId = update.update_id

    const msg = update.message
    const cq = update.callback_query

    if (msg) {
      const chatId = msg.chat?.id
      if (chatId == null) continue
      const text = msg.text?.trim()
      const photo = msg.photo

      if (!(await isAdmin(chatId))) {
        await sendMessage(TOKEN, chatId, '⛔ Нет доступа. Обратитесь к администратору сайта.')
        continue
      }

      // Photo upload — only when we're expecting one (mirrors webhook.ts).
      if (photo && photo.length > 0) {
        const state = await getAdminState(chatId)
        if (state?.action === 'awaitingPhoto') {
          await handleCallback(TOKEN, chatId, { type: 'photo', photo }, state)
          continue
        }
      }

      if (text?.startsWith('/')) {
        await handleCommand(TOKEN, chatId, text)
        continue
      }

      const state = await getAdminState(chatId)
      if (state) {
        await handleCallback(TOKEN, chatId, { type: 'text', text: text ?? '' }, state)
        continue
      }

      await sendMessage(
        TOKEN,
        chatId,
        'Напишите /start для показа меню или выберите раздел для редактирования.',
      )
    } else if (cq) {
      const chatId = cq.message?.chat?.id
      if (chatId == null) continue
      const data2 = cq.data

      if (!(await isAdmin(chatId))) continue

      const state = await getAdminState(chatId)
      await handleCallback(TOKEN, chatId, { type: 'callback', data: data2 }, state ?? undefined)
      await tgFetch(TOKEN, 'answerCallbackQuery', { callback_query_id: cq.id })
    }
  }
}

async function main(): Promise<void> {
  // Long-polling conflicts with a registered webhook; remove it on startup.
  try {
    await tgFetch(TOKEN, 'deleteWebhook', { drop_pending_updates: true })
  } catch (err) {
    console.error('[bot] deleteWebhook failed (continuing):', err)
  }
  console.log('[bot] long-polling started')
  let running = true
  while (running) {
    try {
      await poll()
    } catch (err) {
      console.error('[bot] poll error, retrying in 5s:', err)
      await new Promise((r) => setTimeout(r, 5000))
    }
  }
}

main().catch((err) => {
  console.error('[bot] fatal:', err)
  process.exit(1)
})
