/**
 * Cloudflare Worker `tg-proxy` — единственный выход к Telegram Bot API из РФ.
 *
 * Зачем: с российского VPS `api.telegram.org` недоступен (см. ADR-0004),
 * а Cloudflare Worker до него достучаться может.
 *
 * Модель безопасности:
 *  - токен бота живёт ТОЛЬКО здесь, в секрете `BOT_TOKEN` (env);
 *  - снаружи доступен один эндпоинт `POST /notify` с заголовком
 *    `x-proxy-secret`, равным секрету `PROXY_SECRET`;
 *  - принимает только `{ text }` (до 4096 символов, HTML Telegram);
 *    `chat_id` берётся из секрета `CHAT_ID` или из тела;
 *  - открытого форварда `/bot<token>/...` больше нет — воркер не прокси.
 *
 * Секреты (wrangler secret / Dashboard → Settings → Variables and Secrets):
 *   BOT_TOKEN     — токен бота от @BotFather
 *   PROXY_SECRET  — общий секрет с сайтом (передаётся в x-proxy-secret)
 *   CHAT_ID       — чат/группа получателя по умолчанию
 *
 * Деплой: Cloudflare Dashboard → Workers → tg-proxy → Quick edit,
 * либо `wrangler deploy` с этим файлом.
 */

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const json = (payload, status) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true }, 200)
    }

    if (request.method !== 'POST' || url.pathname !== '/notify') {
      return json({ ok: false, error: 'not_found' }, 404)
    }

    const secret = request.headers.get('x-proxy-secret') || ''
    if (!env.PROXY_SECRET || !timingSafeEqual(secret, env.PROXY_SECRET)) {
      return json({ ok: false, error: 'unauthorized' }, 401)
    }

    if (!env.BOT_TOKEN) {
      return json({ ok: false, error: 'bot_token_missing' }, 500)
    }

    let body
    try {
      body = await request.json()
    } catch {
      return json({ ok: false, error: 'invalid_json' }, 400)
    }

    const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 4096) : ''
    if (!text) return json({ ok: false, error: 'text_required' }, 400)

    const chatId = body?.chat_id ?? env.CHAT_ID
    if (!chatId) return json({ ok: false, error: 'chat_id_missing' }, 400)

    const payload = {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }
    if (body?.parse_mode === 'HTML') payload.parse_mode = 'HTML'

    let tg
    try {
      tg = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    } catch (err) {
      return json({ ok: false, error: 'upstream_unreachable', detail: String(err).slice(0, 200) }, 502)
    }

    const textOut = await tg.text()
    return new Response(textOut, {
      status: tg.status,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  },
}
