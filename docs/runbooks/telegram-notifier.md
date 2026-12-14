# Рантбук: Telegram-уведомления о заявках

Короткий ответ: новая заявка с сайта по-прежнему уходит письмом (Resend) и сохраняется
в админке (`/admin` → «Заявки»), а **дополнительно** приходит сообщением в Telegram.
Telegram — необязательный канал: нет переменных окружения — поведение как раньше.

## Схема

```
api/submit-form.ts (VPS, РФ)
   │  POST https://tg-proxy.<subdomain>.workers.dev/notify
   │  x-proxy-secret: <TELEGRAM_PROXY_SECRET>
   │  { text: "<b>Новая заявка — ребёнок</b>…", parse_mode: "HTML" }
   ▼
Cloudflare Worker `tg-proxy`  (infra/cloudflare/tg-proxy/worker.js)
   │  секреты: BOT_TOKEN, PROXY_SECRET, CHAT_ID
   │  POST https://api.telegram.org/bot<BOT_TOKEN>/sendMessage
   ▼
Telegram → чат получателя
```

Почему через Worker: с российского VPS `api.telegram.org` недоступен (ADR-0004).
Worker — единственный выход, он же держит токен бота у себя: на сайте лежит только
URL и общий секрет.

**Почему у `site` два интерфейса (IPv4 + IPv6).** С РФ-адресов `*.workers.dev` по IPv4
режется DPI: TCP-соединение устанавливается, а TLS-рукопожатие виснет до таймаута.
По IPv6 Worker отвечает за ~0.2 с, поэтому сервис `site` подключён к compose-сети
`ipv6` (подсеть из префикса VPS, `IPV6_SUBNET`, по умолчанию `2a12:5940:e553:2::/64`).
Сеть `default` (IPv4) остаётся — для nginx, MinIO и Resend.

## Что уходит в Telegram

Минимум персональных данных: **статус, имя, телефон** и строка «Детали — в
административной панели». Возраст, имя родителя, травмы, опыт и источник — только
в `/admin`. Это осознанное решение по 152-ФЗ: в мессенджер не утекают данные о
ребёнке и здоровье.

## Переменные окружения (сервер, `.env.docker`)

| Переменная | Значение |
|---|---|
| `TELEGRAM_PROXY_URL` | `https://tg-proxy.andryxacorejz.workers.dev` |
| `TELEGRAM_PROXY_SECRET` | общий секрет с воркером (`PROXY_SECRET` в Cloudflare) |

Пустые значения = канал выключен. Токен бота (`BOT_TOKEN`) на сайте **не хранится**.

## Воркер `tg-proxy`

- Аккаунт Cloudflare: `ba7b3a1d5a67dfe374694b0fe9a22522`, имя скрипта `tg-proxy`.
- Исходник: `infra/cloudflare/tg-proxy/worker.js` (деплоится в Dashboard → Workers →
  tg-proxy → Quick edit или `wrangler deploy`).
- Секреты (Dashboard → Settings → Variables and Secrets):
  - `BOT_TOKEN` — токен бота `@PlantUPBot` от @BotFather;
  - `PROXY_SECRET` — случайная строка, та же в `TELEGRAM_PROXY_SECRET` на сайте;
  - `CHAT_ID` — чат/группа получателя по умолчанию.
- Эндпоинты: `GET /health` → `{ok:true}`; `POST /notify` (заголовок `x-proxy-secret`,
  тело `{text, parse_mode?}`) → `sendMessage`. Открытого прокси к Bot API больше нет:
  всё, что не `/notify`, отвечает 404.

### Сменить получателя

Поменять секрет `CHAT_ID` в Cloudflare — сайт трогать не нужно. Чтобы узнать chat_id
нового получателя: пусть он напишет боту `/start` (или добавьте бота в группу и
напишите там), затем запросить у Bot API `getUpdates`.

### Проверка из VPS

```bash
curl -s https://tg-proxy.andryxacorejz.workers.dev/health                  # {"ok":true}
curl -s -X POST https://tg-proxy.andryxacorejz.workers.dev/notify \
  -H 'content-type: application/json' -H "x-proxy-secret: $TELEGRAM_PROXY_SECRET" \
  -d '{"text":"Проверка","parse_mode":"HTML"}'
```

Ожидаем `200 {"ok":true,…}`.

## Поведение и лимиты (важно)

- Один запрос, без ретраев, таймаут **2.5 сек** (`AbortSignal.timeout`).
- Ошибка Telegram/воркера **не влияет** на ответ формы: пользователь всегда получает
  `200`, заявка сохранена и письмо отправлено.
- Форма отвечает не дольше, чем раньше + максимум 2.5 с (обычно ~0.3 с).
- В лог пишется только статус/текст ошибки, без секрета и токена.

## Если что-то не приходит

| Симптом | Проверить |
|---|---|
| В логах `Telegram notify failed: HTTP 401` | `PROXY_SECRET` в Cloudflare ≠ `TELEGRAM_PROXY_SECRET` на сайте |
| `HTTP 404` | Воркер старой версии или неверный путь (ожидается `/notify`) |
| `HTTP 400 chat_id_missing` | Не задан секрет `CHAT_ID` в воркере |
| Таймаут 2.5 с | С VPS недоступен `*.workers.dev` — проверить `curl` с сервера |
| Сообщений нет, ошибок тоже | Пустые `TELEGRAM_PROXY_*` в контейнере (`docker compose exec site printenv \| grep TELEGRAM`) |
| В логах `aborted due to timeout`, curl с хоста работает | У `site` нет IPv6: `docker compose exec site cat /sys/class/net/eth0/mtu` не покажет сеть — проверить `docker compose exec site ip -6 addr`; сеть `ipv6` в compose должна быть подключена |
