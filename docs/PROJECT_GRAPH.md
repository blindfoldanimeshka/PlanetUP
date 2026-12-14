# PlanetUP — Карта проекта (Project Graph)

> Назначение: полная карта проекта за один проход — архитектура, потоки, файлы,
> тесты, грабли, история. Обновлялся: 2026-08-23. Для быстрого старта читай
> `CLAUDE.md` (корень) → этот файл → `CONTEXT.md` (глоссарий).

## 1. Проект и стек

Сайт-визитка студии акробатики «Планета UP»: веб-админка `/admin` (CMS) + email-уведомления о заявках (Resend).
React 19 · Vite 8 · Tailwind 4 · TS strict · Framer Motion 13 · Radix/animate-ui.
Бэкенд: Vercel Serverless (`api/*`) + Upstash Redis (контент/сессии/заявки) + Vercel Blob (фото).
Тесты: Vitest, 2 проекта — `unit` (node, `*.test.ts`) и `dom` (jsdom, `*.test.tsx`). Всего 163 теста.

Команды: `npm run build` (tsc -b && vite build) · `test` · `typecheck` · `lint` (oxlint) · `check:secrets`.
Деплой: push в `main` → Vercel production автоматически; CI `.github/workflows/ci.yml` = lint+test+build.

## 2. История по эпохам (для git-археологии)

| Эпоха | Коммиты | Что произошло |
|---|---|---|
| 08.12–13 | `2ef3b19..5bcc7a1` | Галерея, booking API, Redis CMS, первый `/admin`, seed |
| 08.14 | `68b455b..2b4bf4a` | Серверные сессии (HMAC cookie), CSRF, rate limits, **CSP** (`9b734f0`), аккордеон-CRUD |
| 08.15–18 | — | Стабильно; клиент редактировала тренеров с фото через data-URL |
| 08.19–20 | `3fd95fb..f7f58be` | security-audit, shadcn/animate-ui тулчейн, AdminSidebar, strict TS, deps bump |
| 08.22 утро | `ca69e00..ce5c340` | CMS-тексты, все секции из CMS, **миграция фото на Vercel Blob** + 5 хотфиксов подряд (auth→CSP→server-side put→base64 JSON); фикс сессий (13-символьные секреты) |
| 08.22 вечер | `db4ffdc` | SameSite=Lax для cookie (PUT без него терял cookie) |
| 08.23 | `e679ce4..536d28c` | Фикс «не меняются фото»: кнопки Заменить/Удалить были за hover-гейтом (тач не видел); тостер ошибок; частичная мульти-загрузка альбома |

## 3. Структура

```
api/
├── admin/session.ts      POST/GET/DELETE /api/admin/session — логин, HMAC-cookie, CSRF
├── content.ts            GET контент / PUT (админ): cmsDataSchema strict, MAX_BODY_SIZE=1MB
├── submissions.ts        заявки: GET/PATCH/DELETE (сессия)
├── submit-form.ts        публичная форма → Resend (email); honeypot, rate limit
└── upload.ts             POST base64{data,type} → @vercel/blob put() → {url}; сессия+CSRF; ≤4MB
src/
├── pages/Admin.tsx       ~1300 строк: логин, CRUD-редакторы всех секций, save, тосты
├── components/admin/     AdminSidebar, PhotoDropzones (загрузка/замена фото), toast(+Context)
├── components/ui|animate-ui/  shadcn-скелет + animate-ui примитивы (sidebar, sheet…)
├── sections/             10 секций лендинга (+ index.ts barrel), рендерятся из CMS
├── lib/
│   ├── storage.ts        ЕДИНАЯ точка Redis: getContent/setContent, mutate(), CRUD, sessions, submissions
│   ├── adminAuth.ts      createAdminSession, hasValidAdminSession(cookie,csrf), cookie: Path=/api, Lax
│   ├── cmsSchema.ts      zod strict схема всего CmsData (PUT-валидация)
│   ├── cmsNormalize.ts   merge дефолтов из src/data/content.ts при чтении
│   ├── imageUpload.ts    compressImageToWebp → base64 POST /api/upload → url
│   ├── imageCompress.ts  canvas downscale ≤1600px → webp(0.82)/jpeg fallback; source ≤25MB
│   └── validation|escapeHtml|cmsSync|cn…
├── api/cms.ts            getCmsData(): fetch /api/content → normalizeCmsData → fallback статика
├── types/cms.ts          CmsData и все сущности — договор Redis↔API↔фронт
└── data/content.ts       статичный fallback-контент (используется и как дефолты normalize)
tests/                    13 файлов; dom-проект: photo-dropzones, admin-toast
scripts/                  seed-redis.ts, optimize-media.mjs, check-env-secrets.mjs
vercel.json               CSP + security headers (!), SPA rewrite
vite-plugin-local-api.ts  dev-мок api/* (локальный запуск без Vercel)
```

## 4. Критические потоки (хопы)

**Чтение контента:** `App.tsx → src/api/cms.ts:getCmsData → GET /api/content → storage.getContent(Redis) → normalizeCmsData` ; ошибка → статика.

**Логин админки:** `Admin.tsx:login → POST /api/admin/session {password} → adminAuth.createAdminSession → Set-Cookie HttpOnly SameSite=Lax Path=/api Max-Age=2h + {csrfToken} → sessionStorage('planetup_admin_csrf')`.

**Сохранение контента:** `Admin.tsx:save → PUT /api/content (cookie + x-csrf-token) → hasValidAdminSession → cmsDataSchema.safeParse (STRICT — лишние поля = 400!) → setContent`. Клиентский замок: `globalErrors>0` дизейблит кнопку для ВСЕЙ панели.

**Загрузка фото:** `ImageDropzone → uploadAdminImage: compressImageToWebp(FileReader dataURL→canvas→webp) → base64 JSON POST /api/upload → hasValidAdminSession → Buffer.from(b64) ≤4MB → @vercel/blob put(cms/<ts>.<ext>) → {url} → onChange в CmsData`.

**Ошибки UI:** всё через `useAdminToasts()` (toastContext) → стек справа сверху, role="alert", error 10s/success 5s.

**Уведомления:** `submit-form.ts → Resend (email)`. CMS — только веб-админка `/admin` (storage.ts).

**Форма записи:** `BookingForm → POST /api/submit-form → Zod+honeypot+rate-limit(1/IP/мин) → Resend (email)`.

## 5. Env-контракт

Серверные: `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (≥16 симв! иначе логин заблокирован — уже ловили),
`BLOB_READ_WRITE_TOKEN` + `BLOB_STORE_ID`, `UPSTASH_REDIS_REST_URL/TOKEN`,
`RESEND_API_KEY`, `NOTIFICATION_EMAIL`.
Клиентские `VITE_*` запрещены политикой секретов (CI проверяет). Пример: `.env.example`.

## 6. Тесты

unit(node): validation, submit-form, content-api, content, storage, submissions-api, admin-session-api, api-upload, image-compress.
dom(jsdom, setup-dom.ts): photo-dropzones (hover-gate регрессия), admin-toast (тосты).
Моки: `vi.mock('../src/lib/storage.js')` — пути ОТ ФАЙЛА ТЕСТА, суффикс `.js`; фабрики `vi.hoisted`; env через `stubEnv`.

## 7. Грабли (дорогое, выученное)

1. **vitest v4 projects НЕ наследуют root `resolve.alias`** — алиас `@` прописан в каждом проекте конфига.
2. **zod strict** на всём CmsData: добавил поле в тип — обнови схему, иначе PUT = 400 Invalid content data.
3. **Cookie Path=/api**: доступен только под /api/*; SameSite=Lax обязателен (иначе браузер не приложит к PUT).
4. **CSP** в vercel.json жёсткий: img-src `self data: https:` (Blob-URL ок), connect-src только self+yandex. Новые внешние домены = правка CSP.
5. **Обязательные фото** (`required: true` в SECTIONS, Admin.tsx) блокируют сохранение всей панели при пустом значении.
6. Кнопки действий у фото должны быть видимы БЕЗ hover (тач) — закреплено тестом photo-dropzones.
7. oxlint-ворнинги Admin.tsx (Date.now в render ~L545, setState-in-effect ~L910) — преждесуществующие, не трогать без нужды.
8. LF/CRLF warnings от git на Windows — шум, игнорировать.
9. `vercel env pull` кладёт значения В КАВЫЧКАХ — парсер обязан снимать кавычки (ловили фальшивый «невалидный токен»).
10. Владелец запретил локальный рантайм: проверки — через push → CI/CD (Vercel deploy Ready).

## 8. Известный долг / открытые вопросы (на 2026-08-23)

- DNS `planetaup.com` не настроен (NXDOMAIN) — сайт живёт на vercel.app; владелец перенастроит.
- Deployment Protection (SSO) закрывает даже продовый алиас — автоматическая проверка прода ограничена.
- Мусор в Redis-CMS: `trainers`: «Тренер 1»×4 (ids copy-1787401621xxx) + `test`; `testimonials`: «QA Test»; легаси data:-URL (~56KB) в `groups[adults-base].photoUrl`.
- gh CLI отсутствует; статус GH Actions смотреть в вебе/бейдже.

## 9. Где что искать

| Задача | Файлы |
|---|---|
| Тексты/контент секций | SECTIONS в `Admin.tsx`, `types/cms.ts`, `cmsSchema.ts`, `data/content.ts` |
| Фото-загрузка/отображение | `PhotoDropzones.tsx`, `imageUpload/imageCompress.ts`, `api/upload.ts`, CSP в vercel.json |
| Auth/сессии/401 | `adminAuth.ts`, `api/admin/session.ts`, `imageUpload.ts` (CSRF key) |
| Сохранение/валидация | `Admin.tsx:save/globalErrors`, `api/content.ts`, `cmsSchema.ts` |
| Уведомления | `submit-form.ts` → Resend (email) |
| Оплата/оферта (`/payment`, `/oferta`) | `server/pagesRouter.ts`, `src/lib/paymentPage.ts`, `src/lib/pagesCache.ts`, `src/lib/paymentLegal.ts`, `docs/runbooks/payment-landing.md`; эквайринг - `docs/acquiring/` |
| Ученики и напоминания | `src/lib/students.ts`, `src/lib/studentsReminder.ts`, `api/students.ts`, `src/components/admin/StudentsEditor.tsx`, `docs/runbooks/students.md` |
| Redis | `storage.ts` (только он), ключи: `cms:content`, `tg:*`, `rate:*` |
| Тосты/UX ошибок | `toastContext.ts`, `toast.tsx` |
