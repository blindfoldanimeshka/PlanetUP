<div align="center">

# 🪐 Планета UP — Студия акробатики

[![Vercel](https://img.shields.io/badge/Vercel-Deployed-000?style=flat&logo=vercel)](https://planetaup.vercel.app)
[![CI](https://img.shields.io/github/actions/workflow/status/blindfoldanimeshka/PlanetUP/ci.yml?label=CI&logo=github)](https://github.com/blindfoldanimeshka/PlanetUP/actions)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178c6?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat&logo=react)](https://react.dev/)

**Сайт-визитка студии акробатики в Долгопрудном.**
Занятия для взрослых и детей, воздушная акробатика, акро-гимнастика, растяжка.

[🌐 Сайт](https://planetaup.vercel.app) · [📋 План реализации](docs/PLAN.md) · [📐 ADR](docs/adr/)

</div>

---

## ✨ Возможности

| Фронтенд | Бэкенд | Админка |
|-----------|--------|---------|
| 🎨 Космический дизайн с анимациями | 📩 Запись на пробное занятие | 🖥 Веб-админка `/admin` (CMS) |
| 🖼 Интерактивная галерея (accordion) | 📲 Уведомления в Telegram | 📅 Редактирование расписания |
| 📱 Адаптивный (mobile-first) | 📧 Email-копия через Resend | 💳 Управление абонементами |
| ♿ Accessibility (a11y) | 🛡 Honeypot + rate limit | 👥 Управление командой тренеров |
| ⚡ Статическая сборка (Vercel) | 🔒 Валидация (Zod) | 🖼 Загрузка фото через админку |

---

## 🚀 Быстрый старт

### Требования

- **Node.js 22+** (см. `.nvmrc`)
- **npm** (или pnpm/yarn)

### Установка

```bash
# 1. Клонировать
git clone https://github.com/blindfoldanimeshka/PlanetUP.git
cd PlanetUP

# 2. Установить зависимости
npm ci

# 3. Создать .env.local (см. раздел "Переменные окружения")
cp .env.example .env.local

# 4. Запустить dev-сервер
npm run dev
```

Открой [http://localhost:5173](http://localhost:5173)

### Основные команды

| Команда | Описание |
|---------|----------|
| `npm run dev` | Dev-сервер (Vite + локальный API) |
| `npm run build` | Production сборка (`tsc -b && vite build`) |
| `npm run preview` | Просмотр production сборки |
| `npm run test` | Unit-тесты (vitest) |
| `npm run lint` | Лinting (oxlint) |

---

## 🗂 Структура проекта

```
PlanetUP/
├── api/                          # Vercel Serverless Functions
│   ├── submit-form.ts            # Обработка формы записи → Telegram + Email (уведомление)
│   └── content.ts                # Публичный API контента (Redis)
├── src/
│   ├── components/               # UI-компоненты
│   │   ├── Hero.tsx              # Главный экран + форма записи
│   │   ├── Header.tsx            # Навигация (CardNav, hide-on-scroll)
│   │   ├── gallery/
│   │   │   └── AccordionGallery.tsx  # Интерактивная галерея
│   │   ├── groups/
│   │   │   ├── GroupCard.tsx     # Карточка группы
│   │   │   └── ScheduleTabs.tsx  # Табы расписания
│   │   └── ...
│   ├── sections/                 # Контентные секции
│   │   ├── AdultsSection.tsx
│   │   ├── KidsSection.tsx
│   │   ├── SubscriptionsSection.tsx
│   │   ├── TeamSection.tsx
│   │   ├── GallerySection.tsx
│   │   ├── LifeSection.tsx
│   │   ├── ReviewsSection.tsx
│   │   ├── FaqSection.tsx
│   │   └── ContactsSection.tsx
│   ├── data/
│   │   └── content.ts            # Статичный контент (fallback)
│   ├── lib/
│   │   ├── storage.ts            # Redis CRUD (Upstash)
│   │   ├── validation.ts         # Zod-схемы
│   │   └── scroll.ts             # Утилиты скролла
│   ├── hooks/
│   │   ├── useScrollDirection.ts
│   │   └── useReducedMotion.ts
│   └── index.css                 # Tailwind + анимации
├── public/media/                 # Оптимизированные медиа (WebP)
├── scripts/
│   ├── seed-storage.ts           # Сид контента в MinIO
│   └── telegram-test.mjs         # Тест Telegram API (уведомления)
├── tests/                        # Unit-тесты
│   ├── submit-form.test.ts
│   ├── validation.test.ts
│   └── content.test.ts
├── docs/
│   ├── PLAN.md                   # План реализации
│   └── adr/                      # Architecture Decision Records
└── .opencode/skills/             # AI-skills (ui-ux-pro-max)
```

---

## 🔧 Технологический стек

| Слой | Технология |
|------|-----------|
| **Framework** | React 19 + Vite 8 |
| **Styling** | Tailwind CSS 4 + CSS-анимации |
| **Animation** | Framer Motion 12, Anime.js 4 |
| **UI** | Radix UI (Dialog, Accordion, Tabs, DropdownMenu) |
| **Forms** | react-hook-form + Zod |
| **Backend** | Vercel Serverless Functions (Node.js) |
| **Storage** | MinIO — CMS-состояние (`state/*.json`) и фото (единое S3-хранилище) |
| **Notifications** | Telegram Bot API + Resend (email) |
| **CI/CD** | GitHub Actions + Vercel |
| **Testing** | Vitest, Playwright |

---

## 🔐 Переменные окружения

Создай `.env.local` из `.env.example`:

```env
# Telegram (бот уведомляет о новых заявках; нужны BOT_TOKEN + CHAT_ID)
TELEGRAM_BOT_TOKEN=твой_токен_от_BotFather
TELEGRAM_CHAT_ID=твой_chat_id

# Email через Resend (опционально)
RESEND_API_KEY=re_твой_ключ
NOTIFICATION_EMAIL=admin@example.com

# Admin-панель (/admin) — ТОЛЬКО сервер, высокая энтропия (16+ символов).
# Не используйте префикс VITE_ — эти значения не должны попадать в браузер.
ADMIN_PASSWORD=надёжный_пароль_админа
ADMIN_SESSION_SECRET=случайный_секрет_для_подписи_сессий
```

### Где взять значения

| Переменная | Источник |
|-----------|----------|
| `TELEGRAM_BOT_TOKEN` | [@BotFather](https://t.me/BotFather) → `/newbot` |
| `TELEGRAM_CHAT_ID` | Напиши боту `/start` → `https://api.telegram.org/bot<TOKEN>/getUpdates` |
| `RESEND_API_KEY` | [resend.com](https://resend.com) → API Keys |

---

## 🤖 Telegram-бот (уведомления)

Бот **только уведомляет** о новых заявках с формы записи — через `api/submit-form.ts`
(отправляет сообщение в Telegram + дублирует email через Resend). Управление контентом
сайта теперь целиком в веб-админке **`/admin`** (расписание, абонементы, команда, галерея,
отзывы и т.д.).

### Настройка

```bash
# 1. Сидни Redis контентом (один раз)
npm run seed

# 2. Проверь отправку уведомлений (нужен VPN, чтобы достучаться до Telegram API)
node scripts/telegram-test.mjs
```

Бот не слушает входящие сообщения и не требует webhook — достаточно переменных
`TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` в окружении.

---

## 📡 API Endpoints

| Endpoint | Метод | Описание |
|----------|-------|----------|
| `/api/submit-form` | `POST` | Запись на занятие → Telegram + Email |
| `/api/content` | `GET` | Получить весь контент (Redis) |

### Пример: отправка заявки

```json
POST /api/submit-form
Content-Type: application/json

{
  "formType": "child",
  "childName": "Иван Иванов",
  "age": "8",
  "hasExperience": "no",
  "phone": "79123456789",
  "parentName": "Мария Иванова",
  "source": "friends",
  "consent": true,
  "honeypot": ""
}
```

---

## 🧪 Тестирование

```bash
# Unit-тесты
npm run test

# Тест Telegram API (нужен VPN)
node scripts/telegram-test.mjs
```

Тесты покрывают: валидацию формы, rate limiting, honeypot, форматирование сообщений.

---

## 🚆 CI/CD

**GitHub Actions** (`.github/workflows/ci.yml`):
1. `npm ci`
2. `npm run lint`
3. `npm run test`
4. `npm run build`

**Vercel**:
- Push в `main` → production
- Pull request → preview deployment

---

## 📝 Управление контентом

Контент редактируется в веб-админке **`/admin`** (рекомендуется) и сохраняется в Redis —
изменения видны сразу после сохранения.

Локально (статичный fallback): отредактируй `src/data/content.ts` и заренди:
```bash
npm run seed
```

---

## 🐳 Docker (сайт в контейнерах)

Проект можно поднять локально или на VPS целиком в Docker — фронтенд, API и
хранилище фото в отдельных контейнерах. Продакшен на Vercel при этом не трогается:
MinIO — единственное хранилище: фото (`cms/*`) и CMS-состояние (`state/*.json`) живут в бакете. Локально nginx отдаёт картинки same-origin через `/storage/` (CSP `img-src 'self'`), на Vercel проде — напрямую через публичный туннель/домен MinIO.

### Быстрый старт

```bash
# 1. Собрать SPA локально (нужен dist/ — он копируется в образ сайта)
npm run build

# 2. Переменные окружения
cp .env.docker.example .env.docker
#    заполни TELEGRAM_BOT_TOKEN, ADMIN_PASSWORD, ADMIN_SESSION_SECRET, ...

# 3. Сборка и запуск (nginx :8080 → сайт + /storage/ → MinIO)
#    MinIO и nginx поднимаются по умолчанию (см. BLOB_DRIVER=minio в .env.docker).
docker compose --env-file .env.docker up --build
```

- **site** — Express-адаптер поверх `api/*` (mount тех же Vercel-функций) + отдача
  собранного SPA из `dist/`.
- **nginx** — реверс-прокси на `:8080`: `/` → site, `/storage/` → MinIO-бакет.
  Картинки отдаются same-origin, поэтому CSP `img-src 'self'` их пропускает.
- **minio** — S3-совместимое хранилище фото (бакет `planetup`, публичный на чтение;
  консоль — http://localhost:9001).

Открой [http://localhost:8080](http://localhost:8080). Админка — `/admin`.

### Переменные (Docker)

| Переменная | Назначение |
|-----------|-----------|
| `BLOB_LOCAL_DIR` | Каталог на диске (в volume), default `/app/uploads` |
| `BLOB_PUBLIC_PREFIX` | Публичный префикс URL, default `/uploads` |
| `MINIO_ENDPOINT` / `MINIO_PORT` | Хост/порт MinIO (в Docker — `minio` / `9000`, внутри сети; на Vercel — публичный туннель/домен, порт 443) |
| `MINIO_USE_SSL` | TLS для клиента (`false` внутри Docker, `true` на VPS) |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | Ключи доступа (в Docker совпадают с `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`) |
| `MINIO_BUCKET` | Бакет, default `planetup` |
| `MINIO_PUBLIC_URL` | Полный публичный base картинок **включая бакет**: Docker — `http://localhost:8080/storage/planetup`; Vercel — `https://<minio-host>/planetup` |
| `CMS_KEY_PREFIX` | Префикс ключей Redis для контента/заявок (`cms:content`). `local` изолирует инстанс от прод-контента в общем Redis |
| `PUBLIC_BASE_URL` | Абсолютный origin в stored-URL картинок (`http://localhost:8080` для локально, `https://domain` для VPS). Без него — относительные `/uploads/...` |
| `TELEGRAM_BOT_TOKEN` | Нужен `site` — уведомления о заявках в Telegram (submit-form) |
| `ADMIN_PASSWORD` / `ADMIN_SESSION_SECRET` | Доступ к `/admin` |

> ⚠️ При общем Redis с продакшеном обязательно ставь `CMS_KEY_PREFIX=local` и `PUBLIC_BASE_URL` —
> иначе локальные загрузки перезапишут прод-контент относительными URL, которые на Vercel не откроются.
> Rate-limits (заявки ≥1/мин/IP и логин админки 5 попыток/15 мин) работают in-memory per-instance и сбрасываются при рестарте процесса.

> 💡 В Docker картинки отдаются через nginx по пути `/storage/` — это **тот же origin**,
> что и сайт, поэтому CSP `img-src 'self'` их пропускает и локально, и на VPS. Если вынесешь
> MinIO на отдельный домен (без прокси), добавь его origin в `img-src` (прод — `https://…`).

Остальные переменные — см. раздел «Переменные окружения» выше.

---

## 📄 Лицензия

Private © 2025 Планета UP

---

<div align="center">

**[🌐 planetaup.vercel.app](https://planetaup.vercel.app)**

Made with 🪐 by [blindfoldanimeshka](https://github.com/blindfoldanimeshka)

</div>
