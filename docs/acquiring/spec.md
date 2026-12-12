# Спецификация: посадочная страница оплаты + эквайринг Точка Банка

**Проект:** planetaup.ru · **Редакция:** 2026-12-12 · **Статус:** на согласование
**Требования:** [`requirements.md`](./requirements.md) · **Код-граф:** [`graph.md`](./graph.md)
**API банка:** [`../research/tochka-acquiring-api.md`](../research/tochka-acquiring-api.md)

Документ описывает, **как** строим: решения, архитектуру, контракты, модель данных,
потоки, конфигурацию, деплой и тесты. Требования («что») — в `requirements.md`.

---

## 1. Исходное состояние (проверено 2026-12-12)

| Что | Факт |
|---|---|
| Сайт | `https://planetaup.ru`, HTTPS + Let's Encrypt, HTTP→HTTPS редирект |
| Прод | VPS `94.228.166.220`, `/opt/planetup`, **не git-репозиторий** (деплой копированием) |
| Контейнеры | `nginx` (80/443) → `site` (Express + SPA из `dist/`) → `minio` (CMS-состояние + фото) |
| Данные | CMS-состояние `state/*.json` в MinIO, заявки и сессии — там же |
| Гит | `origin/main` = `ea2c945`, совпадает с продом (проверено по sha1 всех файлов) |
| Локальная сборка | `npm ci` ✅, `npm run build` ✅ (tsc + vite, 896 мс), `npm run test` ⚠️ 27/164 падают — **до наших изменений** (см. §12.1) |
| Оплата | Отсутствует. Все CTA → форма заявки (`/api/submit-form`) |

---

## 2. Архитектура (целевая)

```
                       ┌──────────────────────────────────────────┐
   Браузер ── HTTPS ──▶│ nginx :443  (planetaup.ru, TLS)          │
                       │  /              → site:3000              │
                       │  /storage/      → minio:9000             │
                       │  /api/pay/      → pay:8080   (Java)      │
                       └───────┬──────────────┬───────────────────┘
                               │              │
                    ┌──────────▼───┐   ┌──────▼─────────┐
                    │ site (Node)  │   │ pay (Spring)   │
                    │ SPA + API    │   │ заказы, чеки   │
                    │ /payment HTML│   │ вебхуки банка  │
                    └──────┬───────┘   └───┬────────┬───┘
                           │               │        │
                      ┌────▼────┐     ┌────▼────┐   │ HTTPS
                      │  minio  │     │postgres │   │
                      │ CMS/фото│     │ orders  │   │
                      └─────────┘     └─────────┘   ▼
                                              Точка: enter.tochka.com/uapi
```

Почему так:
- **Отдельный Java-сервис** — требование к стеку интеграции; он же изолирует платёжную
  логику и секреты от публичного Node-слоя и позволяет деплоить/откатывать оплату отдельно.
- **`/api/pay/*`** — сервис живёт под тем же origin, поэтому: нет CORS, работает
  `SameSite=Lax`-cookie админки (`Path=/api`), банку отвечает HTTPS:443 без отдельного домена.
- **Postgres рядом** — заказы требуют транзакций, уникальных индексов и аудита;
  JSON-в-MinIO для денег не годится.

---

## 3. Решения (и отброшенные альтернативы)

### A1. Посадочная страница — серверный HTML в Express, не SPA-маршрут

| Вариант | Итог |
|---|---|
| React-маршрут `/payment` | HTML пустой без JS; модератор банка/робот видит пустоту. ✗ |
| Статика, генерируемая на билде | Цены из CMS протухают до следующего деплоя. ✗ |
| Свой поддомен `pay.planetaup.ru` | Второй сертификат, второй деплой, дублирование стилей. ✗ |
| **HTML-роут `GET /payment` в Express** | Живые цены, работает без JS, тот же origin. ✓ |

Реализация: чистая функция `renderPaymentPage(data) → string` в `src/lib/paymentPage.ts`
(рендер без побочных эффектов, тестируется юнит-тестом), вызов из `server/server.ts`
и из `api/payment.ts` (для случая Vercel). Инлайн-CSS, без внешних шрифтов и картинок —
страница должна открываться на любом устройстве и в любом браузере модератора.

### A2. Цены для оплаты — числовое поле в CMS

`Subscription.price` — строка для показа («3 200 ₽»). Парсить её для платёжного запроса
нельзя (пробелы/НБСП, «₽»). Поэтому в схему `Subscription` добавляется
`amountRub?: number` (целые рубли, > 0), редактируемое в админке; валидация zod,
миграция данных — из текущих цен. Строка `price` остаётся для отображения.

### A3. Авторизация в банке — JWT-ключ, не OAuth 2.0

OAuth 2.0 нужен платформам, действующим от имени чужих компаний. У нас один мерчант —
берём JWT-ключ из интернет-банка: `Authorization: Bearer <jwt>` без refresh-логики.
Цена решения: раз в N месяцев ключ перевыпускается вручную (вместе с ним меняется
`client_id`, надо переписать вебхук) — фиксируем в рантбуке.

### A4. Чеки — `payments_with_receipt`, фискализация на стороне Точки

ИП на УСН «доходы», НДС нет. Передаём: `taxSystemCode=usn_income`,
`Client{name,email,phone}`, `Items[{name, amount, quantity:1, vatType:"none",
paymentMethod:"full_payment", paymentObject:"service", measure}]`.
Свой ОФД/касса не нужны. Точные enum-ы чека подтверждаем у банка (Q3 в `requirements.md`).

### A5. Способы оплаты — `paymentMode: ["sbp","card"]`

Минимум и максимум пользы: карты МИР/Visa/Mastercard и СБП по QR. `dolyame`, `tinkoff`
(T-Pay), цифровой рубль не включаем — меньше сценариев возврата и сверки.

### A6. Идемпотентность — на своём номере заказа

`paymentLinkId` (номер заказа мерчанта, ≤45 симв.) = `PU-<yyMMdd>-<publicId>`. Повторный
вебхук ищет заказ по `paymentLinkId` + `operationId` и не меняет терминальный статус.
Отдельного `Idempotency-Key` у Точки в публичной доке нет — не полагаемся.

### A7. Админ-доступ к заказам — та же сессия, проверяется в Java

Токен админки (`planetup_admin_session`) — `base64url(JSON).base64url(HMAC-SHA256)`
с секретом `ADMIN_SESSION_SECRET`. Формат простой, поэтому Java проверяет его сам
(`AdminSessionVerifier`), без прокси-хопа. Мутации требуют `x-csrf-token`.
Так в системе остаётся **один** способ аутентификации админа.

---

## 4. Этап 1: страница `/payment`

### 4.1. Источник данных

```
GET /payment
  → getContent()            (src/lib/storage.ts → MinIO state/cms-content.json)
  → renderPaymentPage()      (src/lib/paymentPage.ts, чистый HTML)
  → 200 text/html; charset=utf-8
```

- Контент берём целиком (`CmsData`), из него: `subscriptions` (фильтр онлайн-тарифов),
  `settings` (контакты), `texts`.
- Кэш: заголовок `Cache-Control: public, max-age=60, stale-while-revalidate=300`
  + in-memory кэш отрендеренной строки на 60 сек (TTL; при параллельных запросах
  загрузка контента дедуплицируется).
- Fallback: если MinIO недоступен — рендерим из статического `src/data/content.ts`
  (тот же приём, что `src/api/cms.ts`), страница не падает никогда.

### 4.2. Каталог онлайн-тарифов

`src/lib/paymentCatalog.ts`:

```ts
export const ONLINE_SUBSCRIPTION_IDS = ['month-4', 'month-8', 'month-12'] as const
export function onlineSubscriptions(content: CmsData): Subscription[]
```

Правило: показываем тарифы из списка, у которых `amountRub > 0`; порядок — по `sortOrder`.
Список — одна константа, расширяется одной строкой (или заменяется CMS-флагом на Э2.3).
На этапе 1 `amountRub` ещё не существует: фильтр по `id`, а цена берётся из строки `price`.
Условие `amountRub > 0` включается на этапе 2 вместе с платежами.

### 4.3. Состав страницы (порядок блоков)

1. Шапка: логотип-текст «Планета UP», ссылка «На главную», телефон.
2. H1 «Оплата занятий» + подзаголовок.
3. **Услуги и цены** — таблица: тариф, что входит, срок, цена ₽.
4. **Как оплатить** — карта МИР/Visa/Mastercard, СБП по QR; оплата на защищённой
   странице банка-эквайера (АО «Точка Банк»? — уточнить юр. формулировку у банка),
   данные карты на сайте не вводятся и не хранятся; 3-D Secure.
5. **Как получить услугу** — услуга оказывается по адресу студии, доставка не
   осуществляется; абонемент активируется после оплаты, первое занятие — по записи;
   чек приходит на e-mail.
6. **Возврат** — условия и сроки (оферта, п. 5.3–5.5): заявление, возврат за
   неиспользованные занятия, 10 календарных дней, на карту 3–7 дней.
7. **Оферта и документы** — ссылки: оферта, политика конфиденциальности, согласие на ПДн.
8. **Реквизиты** — ИП, ИНН, ОГРНИП, адрес, р/с, банк, БИК, телефон, e-mail.
9. Подвал: © год, ссылки.

> На Э1 кнопок оплаты нет (требование F1.9). Вместо них — строка «Онлайн-оплата
> подключается; сейчас — в студии или по счёту», чтобы страница не выглядела
> нерабочей при модерации.

### 4.4. Технические требования к странице

- Один файл: HTML + `<style>` (инлайн), без JS, без внешних картинок.
- Палитра — из `src/index.css` (единый источник правды): фон `#0a0a0a`, поверхность `#141414`,
  текст `#f2f2f2`, muted `#888888`, акцент `#a855f7`, рамка `#262626`.
  Шрифты: `'Inter'` (текст), `'Playfair Display'` (заголовки) — тот же Google Fonts-запрос,
  что в `src/index.css`.
- Семантика: `<main>`, `<h1>`, `<h2>`, `<table>` для цен, `<footer>`; `lang="ru"`.
- Мета: уникальные `title`/`description`, `link rel=canonical`, `og:*`.
- Доступность: контраст ≥ 4.5:1, таблица с `<caption>`, ссылки различимы без цвета.
- `sitemap.xml`: добавить `/payment`; `robots.txt` — не закрывать.
- CSP: инлайн-стили уже разрешены (`style-src 'unsafe-inline'` в `vercel.json`), JS нет.

### 4.5. Ссылки с сайта

- Подвал (`src/components/Footer.tsx`): «Оплата и документы» → `/payment`.
- Секция «Абонементы» (`src/sections/SubscriptionsSection.tsx`): на карточках
  онлайн-тарифов кнопка «Условия оплаты» → `/payment` (с Э2 — «Оплатить»).
- Прямые ссылки в оферте не трогаем.

---

## 5. Этап 2: платёжный сервис (Java)

### 5.1. Сервис

| Параметр | Значение |
|---|---|
| Каталог | `pay-service/` (Maven, отдельный билд-контекст) |
| Стек | Java 21, Spring Boot 3.x (`web`, `validation`, `data-jpa`, `actuator`), Flyway, Postgres 17, Jackson, `nimbus-jose-jwt` |
| Порт | 8080 (только внутри docker-сети) |
| Пакет | `ru.planetaup.pay` |
| Образ | `Dockerfile.pay` — multi-stage (`maven:3.9-eclipse-temurin-21` → `eclipse-temurin:21-jre`), non-root |
| Профили | `prod`, `local`, `mock` (провайдер-заглушка без сети) |

Слои: `web` (контроллеры) → `service` (сценарии) → `tochka` (HTTP-клиент банка) /
`repo` (JPA) / `notify` (Resend). Никакой бизнес-логики в контроллерах.

### 5.2. Эндпоинты

| Метод | Путь | Назначение | Auth |
|---|---|---|---|
| `GET` | `/pay/health` | health + версия | — |
| `POST` | `/pay/orders` | создать заказ и платёжную ссылку | — (rate limit) |
| `GET` | `/pay/orders/{publicId}` | статус заказа для страницы «спасибо» | — |
| `GET` | `/pay/return` | редирект с банка → страница статуса | — |
| `POST` | `/pay/webhooks/tochka` | вебхук банка (тело — JWT-строка) | подпись RS256 |
| `GET` | `/pay/admin/orders` | список заказов (фильтр/поиск/пагинация) | cookie+CSRF |
| `GET` | `/pay/admin/orders/{id}` | карточка заказа | cookie+CSRF |
| `POST` | `/pay/admin/orders/{id}/refund` | возврат (Э2.3, опционально) | cookie+CSRF |

Внешний префикс `/api/pay` добавляет nginx (`proxy_pass http://pay:8080/`).
Внутренние пути сервиса — без `/api`.

**POST /pay/orders**

```json
{ "tariffId": "month-8", "customerName": "Иванов Иван", "phone": "+79161234567",
  "email": "ivan@example.com", "consent": true, "offerAccepted": true }
```
Ответ `201`:
```json
{ "orderId": "3f1c…", "publicId": "PU-261212-3F1C9A", "amountRub": 5600,
  "paymentLink": "https://…", "expiresAt": "2026-12-19T10:00:00Z" }
```
Ошибки: `400` (валидация/нет согласия), `409` (тариф не продаётся онлайн),
`429` (лимит), `502` (банк недоступен — «попробуйте через минуту»).

**POST /pay/webhooks/tochka**: `Content-Type: text/plain`, тело — JWT.
Ответ всегда `200 {"ok":true}` после сохранения в `webhook_inbox` (обработка атомарна);
`401` — только если подпись не сошлась (тогда банк повторит, и это правильное поведение).

### 5.3. Клиент Точки

| Операция | Запрос |
|---|---|
| Создать платёжную ссылку с чеком | `POST {base}/acquiring/v1.0/payments_with_receipt` |
| Статус операции | `GET {base}/acquiring/v1.0/payments/{operationId}` |
| Возврат | `POST {base}/acquiring/v1.0/payments/{operationId}/refund` |
| Торговые точки (проверка конфига) | `GET {base}/acquiring/v1.0/retailers?customerCode=` |

`base` = `https://enter.tochka.com/uapi` (prod) / `https://enter.tochka.com/sandbox/v2` (sandbox).
Тело создания (ключевые поля):

```json
{ "Data": {
  "customerCode": "300000092", "merchantId": "200000000001056",
  "amount": 5600.00, "purpose": "Абонемент «8 занятий» — Планета UP",
  "paymentMode": ["sbp","card"], "paymentLinkId": "PU-261212-3F1C9A",
  "redirectUrl": "https://planetaup.ru/api/pay/return?order=PUBLICID",
  "failRedirectUrl": "https://planetaup.ru/payment?fail=1",
  "ttl": 10080,
  "taxSystemCode": "usn_income",
  "Client": { "name": "Иванов Иван", "email": "ivan@example.com", "phone": "+79161234567" },
  "Items": [{ "name": "Абонемент на 8 занятий", "amount": "5600.00", "quantity": 1,
              "vatType": "none", "paymentMethod": "full_payment",
              "paymentObject": "service", "measure": "шт." }] } }
```

Правила клиента: connect 5 с / read 15 с; `Authorization: Bearer <jwt>`;
`400/401/403` — ошибка конфигурации (алерт в лог, не ретраим); `5xx`/таймаут — `502`
наружу; тело запроса и ответа (кроме JWT) — в лог на уровне DEBUG, `operationId` — в INFO.

### 5.4. Вебхук: верификация и обработка

1. Прочитать тело как строку, `Content-Type: text/plain`.
2. Проверить JWT: RS256, публичный ключ из `TOCHKA_WEBHOOK_PUBLIC_KEY`
   (PEM) либо `TOCHKA_WEBHOOK_PUBLIC_KEY_URL` (кэш 24 ч). Проверяем подпись,
   при наличии `exp/nbf/iss` — их; алгоритмы кроме RS256 отвергаем.
3. Разобрать payload (`webhookType=acquiringInternetPayment`).
4. Транзакция: `INSERT` в `webhook_inbox` (уникальность по `jti`/hash тела) →
   найти заказ по `paymentLinkId` → если статус не терминальный, применить
   переход по `status` (`APPROVED`/`AUTHORIZED`) → событие в `order_events`.
5. После коммита — письма (вне транзакции, ошибки глотаем в лог).
6. Ответ `200`. Повторная доставка — no-op.

Неизвестный `paymentLinkId` → сохранить в `webhook_inbox` со статусом `UNMATCHED`
и алерт (не 4xx: пусть банк считает доставленным, разбираемся вручную).

### 5.5. Модель данных (Postgres, Flyway)

```sql
orders (
  id             uuid primary key,
  public_id      text unique not null,          -- PU-261212-3F1C9A, он же paymentLinkId
  tariff_id      text not null,
  tariff_name    text not null,
  amount_rub     integer not null check (amount_rub > 0),
  customer_name  text not null,
  customer_email text not null,
  customer_phone text not null,
  status         text not null,                 -- NEW|LINK_CREATED|PAID|AUTHORIZED|EXPIRED|REFUNDED|FAILED
  operation_id   text unique,                   -- operationId банка
  payment_link   text,
  payment_type   text,                          -- card|sbp
  paid_at        timestamptz,
  refunded_rub   integer not null default 0,
  consent_at     timestamptz not null,
  offer_version  text not null,
  client_ip      inet,
  user_agent     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
order_events (id bigserial pk, order_id uuid fk, type text, payload jsonb, created_at timestamptz);
webhook_inbox (id bigserial pk, received_at timestamptz, signature_valid bool,
               body_sha256 text unique, payload jsonb, order_id uuid null,
               processing_status text, error text);
```

Индексы: `orders(status, created_at desc)`, `orders(customer_phone)`,
`orders(customer_email)`, `order_events(order_id, created_at)`.
Хранение: 3 года (налоговый учёт), `ON DELETE` не каскадим — историю не теряем.

### 5.6. Уведомления

Через Resend (`https://api.resend.com/emails`), от `hello@planetaup.ru`:
- **админу** (`NOTIFICATION_EMAIL`): новая оплата — тариф, сумма, покупатель, способ, `operationId`;
- **покупателю**: подтверждение оплаты (тариф, сумма, срок действия абонемента, адрес студии,
  телефон) с оговоркой, что фискальный чек приходит отдельно от банка.

Письма не блокируют ответ на вебхук; ошибки — в лог с `orderId`.

### 5.7. Лимиты и защита

- Создание заказа: 5/час на IP (in-memory bucket; инстанс один).
- `POST /pay/orders` принимает только `application/json`, тело ≤ 8 КБ.
- Вебхук — единственный публичный эндпоинт без лимита (иначе банк получит 429 и будет
  ретраить 30×10 с); защищён подписью.
- Валидация: имя 2–100, телефон `^\+7\d{10}$`, e-mail по RFC-упрощённому, `consent===true`.
- Секреты — только env, `spring.jpa.show-sql=false`, JWT в логах маскируется.

---

## 6. Изменения в существующем коде

| Файл | Изменение | Этап |
|---|---|---|
| `src/lib/paymentPage.ts` | **новый**: `renderPaymentPage(data, opts)`, `escapeHtml` внутри | Э1 |
| `src/lib/paymentCatalog.ts` | **новый**: список онлайн-тарифов + фильтрация | Э1 |
| `server/server.ts` | `app.get('/payment', …)` до `express.static` | Э1 |
| `api/payment.ts` | **новый**: Vercel-обёртка того же рендера | Э1 |
| `src/components/Footer.tsx` | ссылка «Оплата и документы» | Э1 |
| `src/sections/SubscriptionsSection.tsx` | кнопка на карточках онлайн-тарифов | Э1 |
| `public/sitemap.xml` (если есть) | + `/payment` | Э1 |
| `src/types/cms.ts`, `src/lib/cmsSchema.ts` | поле `amountRub` в `Subscription` | Э2 |
| `src/pages/Admin.tsx` | поле «Цена для онлайн-оплаты, ₽» в редакторе абонементов | Э2 |
| `docker-compose.yml` | сервисы `pay`, `postgres`; env | Э2 |
| `docker/nginx.443.conf` | `location /api/pay/` | Э2 |
| `Dockerfile.pay`, `pay-service/**` | **новый** сервис | Э2 |
| `.env.docker.example` | новые переменные | Э2 |

Схема БД и миграции в существующий MinIO-контент не вторгаются: заказы живут отдельно.

---

## 7. Конфигурация

**Э1** — новых переменных нет.

**Э2** (`.env.docker`):

| Переменная | Пример | Кто использует |
|---|---|---|
| `TOCHKA_API_BASE` | `https://enter.tochka.com/uapi` | pay |
| `TOCHKA_JWT_TOKEN` | `eyJ…` | pay |
| `TOCHKA_CLIENT_ID` | из интернет-банка | pay (вебхук-регистрация) |
| `TOCHKA_CUSTOMER_CODE` | `300000092` | pay |
| `TOCHKA_MERCHANT_ID` | `200000000001056` | pay |
| `TOCHKA_WEBHOOK_PUBLIC_KEY` / `_URL` | PEM / URL ключа | pay |
| `PAY_PUBLIC_BASE_URL` | `https://planetaup.ru` | pay (redirectUrl) |
| `PAY_DB_URL/USER/PASSWORD` | `jdbc:postgresql://postgres:5432/pay` | pay |
| `ADMIN_SESSION_SECRET` | тот же, что у site | pay (проверка сессии) |
| `RESEND_API_KEY`, `NOTIFICATION_EMAIL` | как у site | pay |

Правило `ADMIN_SESSION_SECRET` ≥ 16 символов — общее с сайтом (уже ловили инцидент).

---

## 8. Этап 1: как проверяем локально

1. `npm ci && npm run build` — сборка.
2. `npm run dev` (Vite + `vite-plugin-local-api.ts`) → `http://localhost:5173/payment`.
   Проверяем: страница видна при выключенном JS, цены совпадают с `src/data/content.ts`.
3. `npm run seed` (MinIO) → меняем цену в `/admin` → обновляем `/payment` → цена изменилась.
4. `docker compose --env-file .env.docker up --build` → `http://localhost:8080/payment`
   через nginx, как в проде.
5. Lighthouse mobile по `/payment`: Performance ≥ 90, A11y ≥ 95.

## 9. Этап 2: как проверяем локально

1. `pay-service` в профиле `mock`: провайдер возвращает фейковую ссылку и умеет
   отправить себе «вебхук» — прогоняем весь путь заказа без сети банка.
2. Contract-тесты на WireMock: реальные примеры запросов/ответов из
   `docs/research/tochka-acquiring-api.md` (создание, статус, возврат, ошибки 400/500).
3. Тест верификации вебхука: валидный JWT (сгенерированный тестовым RSA-ключом) → 200;
   подделанная подпись/`alg=none`/просроченный → 401.
4. Sandbox (`TOCHKA_API_BASE=…/sandbox/v2`, `Bearer sandbox.jwt.token`): проверяем,
   что запросы проходят и ответы парсятся (оплата в песочнице недоступна — сказано в доке).
5. E2E через docker compose: форма → заказ → mock-ссылка → «оплата» → вебхук →
   статус PAID в админке → письма в MailHog (добавить в dev-профиль).

## 10. Деплой

1. `git pull` на VPS (или копирование, как сейчас) → `docker compose build pay site && docker compose up -d`.
2. Flyway мигрирует БД при старте; данные в volume `pay_pgdata`.
3. nginx: добавить `location /api/pay/` и перезагрузить (`docker compose exec nginx nginx -s reload`).
4. Регистрация вебхука: `PUT /webhook/v1.0/{client_id}` c
   `{"webhooksList":["acquiringInternetPayment"],"url":"https://planetaup.ru/api/pay/webhooks/tochka"}`.
   Банк пришлёт тестовый вебхук и ждёт 200 → сервис должен быть уже поднят.
5. Откат: `docker compose up -d` предыдущего тега образа + `flyway` назад не откатываем
   (миграции только аддитивные).

---

## 11. Риски

| Риск | Влияние | Мера |
|---|---|---|
| Публичный ключ вебхука не выдан / URL не найден | Нельзя проверить подпись | Запросить у банка (Q1); временно — пиннинг ключа в env и алерт при смене |
| Неизвестны enum-ы чека (`measure`, `paymentObject`) | 400 на создании платежа | Запросить (Q3); fallback — `payments` без чека + касса в студии |
| `paymentLinkId` не уникален/банк отвергнет повтор | Дубль операции | Уникальный индекс + один активный линк на заказ |
| Прод не в git (деплой копированием) | Рассинхрон кода | Ввести деплой из git-тега; сейчас сверка по sha1 выполнена |
| Модерация банка потребует правок текста | Задержка Э2 | Все тексты — в одном модуле, правятся без кода |
| Расхождение цен CMS ↔ витрина | Отказ модерации | Один источник — `/api/content`, кэш 60 с |
| Секрет админки короче 16 символов в compose | Java не увидит сессию / Node не пустит в админку | Проверка длины на старте `pay` + `npm run check:secrets` |

---

## 12. Приложения

### 12.1. Состояние локальных проверок (2026-12-12)

- `npm ci` — ok (474 пакета).
- `npm run build` — ok (`tsc -b` без ошибок, vite 896 мс).
- `npm run test` — **27 из 164 падают на чистом `d68c156`** (проверено в отдельном
  worktree без наших изменений), причины:
  - `api/admin/session.ts:26,58` читает `req.headers['x-forwarded-proto']` без
    `?? {}`, а тесты подают запрос без `headers` → `TypeError`;
  - `tests/hero-cms.test.tsx` — «Element type is invalid» (сломан импорт компонента в dom-проекте).
  Это **не наши регрессии**, но локальный прогон красный. Предлагаю отдельным
  P0-коммитом (2 строки + импорт) — вне scope эквайринга, решение за заказчиком.

### 12.2. Что нужно от банка до Э2

См. `requirements.md` §8: публичный ключ, sandbox-креды, enum-ы чека, лимиты суммы, ОФД.
