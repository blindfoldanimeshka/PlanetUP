# Посадочная страница оплаты (`/payment`) — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Отдавать на `https://planetaup.ru/payment` готовую HTML-страницу с тарифами из CMS, реквизитами и условиями оплаты/возврата — пригодную для модерации Точка Банка, плюс публичную оферту на `/oferta`.

**Architecture:** Страница рендерится на сервере из данных CMS (`getContent()` из MinIO) чистой функцией в строку HTML с инлайн-CSS в визуальном стиле сайта (тёмная «космическая» тема, Playfair Display + Inter, акцент `#A855F7`). Тот же рендер переиспользуется в Vercel-функции. JavaScript на странице не нужен и не используется.

**Tech Stack:** TypeScript strict, Express 4 (прод-VPS), Vercel-функции, Vitest (`unit`/`dom` проекты), MinIO-состояние CMS.

**Spec:** `docs/acquiring/spec.md` (§4) · **Требования:** `docs/acquiring/requirements.md` (§3.1) · **Граф:** `docs/acquiring/graph.md` (узлы N01–N08)

## Global Constraints

- Палитра (значения из `src/index.css`, не менять): фон `#0a0a0a`, поверхность `#141414`, текст `#f2f2f2`, muted `#888888`, акцент `#A855F7`, рамка `#262626`, ошибка `#ef4444`.
- Шрифты как на сайте: `'Inter', system-ui, -apple-system, sans-serif` (текст), `'Playfair Display', Georgia, serif` (заголовки). Подключение — тот же Google Fonts, что в `src/index.css`, с `display=swap` и системными fallback.
- Контейнер: `max-width: 72rem` (`max-w-6xl`), боковые отступы `1rem`. Вертикальные отступы секций `3rem` (мобилка) / `5rem` (≥768px).
- Карточка: `background: rgba(255,255,255,.08)`, `border: 1px solid rgba(255,255,255,.15)`, `border-radius: 1rem`, `padding: 1.5rem`, `backdrop-filter: blur(12px)`.
- Кнопка-акцент: фон `#A855F7`, текст `#0a0a0a`, `border-radius: .75rem`, `padding: .625rem 1.25rem`, `font-weight: 600`.
- H1/H2: Playfair Display, `font-weight: 900`, `letter-spacing: -0.03em`, `font-size: clamp(2rem, 5vw, 3.5rem)`, по центру, под заголовком акцентная черта 40×4 px.
- Страница: **без `<script>`**, без внешних картинок, без запросов к API. Любой текст из CMS проходит через `escapeHtml()`.
- Язык всего текста — русский. Телефон в формате `+7 (962) 908-05-54`.
- Кэш ответа `/payment` и `/oferta`: `Cache-Control: public, max-age=60, stale-while-revalidate=300`, in-memory TTL 60 000 мс.
- Если CMS недоступна — страница рендерится из статического `siteContent` (`src/data/content.ts`), а не падает.

## Review Focus

1. XSS: название/описание тарифа из админки содержит `<script>` или кавычку — в HTML попадает экранированный текст, тега нет.
2. CMS вернула пустой список тарифов или битый тариф без `price` — страница всё равно отдаёт 200 и блок «Услуги и цены» с честным текстом, а не «undefined».
3. MinIO лежит / `getContent()` кинул исключение — `/payment` отдаёт 200 из статического fallback, а не 500.
4. Длинное название тарифа (200+ символов) и длинные условия — таблица не ломает вёрстку на 320 px.
5. JavaScript выключен: весь контент (цены, реквизиты, возврат) присутствует в HTML-исходнике.
6. Оферта на `/oferta`: файл `OFERTA.md` отсутствует в контейнере — роут отдаёт 200 с текстом-заглушкой и пишет ошибку в лог, а не падает.

---

### Task 1: Каталог онлайн-тарифов

**Files:**
- Create: `src/lib/paymentCatalog.ts`
- Test: `tests/payment-catalog.test.ts`

**Interfaces:**
- Consumes: `CmsData`, `Subscription` из `src/types/cms.ts`; `siteContent` из `src/data/content.ts`.
- Produces: `ONLINE_SUBSCRIPTION_IDS: readonly string[]`, `onlineSubscriptions(content: CmsData | null | undefined): Subscription[]`.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/payment-catalog.test.ts
import { describe, it, expect } from 'vitest'
import { onlineSubscriptions, ONLINE_SUBSCRIPTION_IDS } from '../src/lib/paymentCatalog'
import { siteContent } from '../src/data/content'

describe('paymentCatalog', () => {
  it('selects only monthly abonements, sorted by sortOrder', () => {
    const list = onlineSubscriptions(siteContent)
    expect(list.map((s) => s.id)).toEqual(['month-4', 'month-8', 'month-12'])
    expect(list.every((s) => ONLINE_SUBSCRIPTION_IDS.includes(s.id))).toBe(true)
  })

  it('excludes trial, single, individual and split', () => {
    const ids = onlineSubscriptions(siteContent).map((s) => s.id)
    for (const id of ['trial', 'single', 'individual', 'split']) {
      expect(ids).not.toContain(id)
    }
  })

  it('returns an empty list for missing content', () => {
    expect(onlineSubscriptions(null)).toEqual([])
    expect(onlineSubscriptions(undefined)).toEqual([])
  })

  it('respects sortOrder from CMS, not id order', () => {
    const shuffled = {
      ...siteContent,
      subscriptions: [...siteContent.subscriptions].reverse(),
    }
    expect(onlineSubscriptions(shuffled).map((s) => s.id)).toEqual(['month-4', 'month-8', 'month-12'])
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/payment-catalog.test.ts`
Expected: FAIL — `Failed to resolve import "../src/lib/paymentCatalog"`.

- [ ] **Step 3: Реализовать модуль**

```ts
// src/lib/paymentCatalog.ts
import type { CmsData, Subscription } from '../types/cms'

export const ONLINE_SUBSCRIPTION_IDS: readonly string[] = ['month-4', 'month-8', 'month-12']

export function onlineSubscriptions(content: CmsData | null | undefined): Subscription[] {
  if (!content?.subscriptions) return []
  return content.subscriptions
    .filter((s) => ONLINE_SUBSCRIPTION_IDS.includes(s.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
}
```

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/payment-catalog.test.ts`
Expected: PASS (4 теста).

- [ ] **Step 5: Коммит**

```bash
git add src/lib/paymentCatalog.ts tests/payment-catalog.test.ts
git commit -m "feat(payment): catalog of online-sale subscriptions"
```

---

### Task 2: Мини-рендер markdown для оферты

**Files:**
- Create: `src/lib/markdown.ts`
- Test: `tests/markdown.test.ts`

**Interfaces:**
- Produces: `renderMarkdown(source: string): string` — поддержка `#`/`##`/`###`, `-`/`•` списков, пустых строк (абзацы), `**жирного**`, `_курсива_`; весь прочий текст экранируется.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/markdown.test.ts
import { describe, it, expect } from 'vitest'
import { renderMarkdown } from '../src/lib/markdown'

describe('renderMarkdown', () => {
  it('renders headings by level', () => {
    expect(renderMarkdown('# ПУБЛИЧНАЯ ОФЕРТА')).toBe('<h1>ПУБЛИЧНАЯ ОФЕРТА</h1>')
    expect(renderMarkdown('## 1. ОБЩИЕ ПОЛОЖЕНИЯ')).toBe('<h2>1. ОБЩИЕ ПОЛОЖЕНИЯ</h2>')
  })

  it('groups consecutive lines into one paragraph', () => {
    expect(renderMarkdown('Первая строка\nВторая строка')).toBe('<p>Первая строка Вторая строка</p>')
  })

  it('renders bullet lists', () => {
    expect(renderMarkdown('•	фамилия, имя;\n•	телефон')).toBe('<ul><li>фамилия, имя;</li><li>телефон</li></ul>')
  })

  it('renders bold and escapes raw html', () => {
    expect(renderMarkdown('**жирный** и <script>x</script>')).toBe('<p><strong>жирный</strong> и &lt;script&gt;x&lt;/script&gt;</p>')
  })

  it('returns empty string for empty input', () => {
    expect(renderMarkdown('')).toBe('')
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/markdown.test.ts`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать**

Алгоритм: нормализовать `\r\n` → `\n`; разбить на строки; буферизовать абзац и список; на `#`-строке закрыть буферы и отдать заголовок; на `-`/`•`-строке — элемент списка; пустая строка закрывает буферы. Для инлайн-разметки: сначала `escapeHtml()` на всём тексте строки, затем заменить `\*\*(.+?)\*\*` → `<strong>$1</strong>` и `_(.+?)_` → `<em>$1</em>`. Импорт: `import { escapeHtml } from './escapeHtml'`.

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/markdown.test.ts`
Expected: PASS (5 тестов).

- [ ] **Step 5: Коммит**

```bash
git add src/lib/markdown.ts tests/markdown.test.ts
git commit -m "feat(payment): minimal markdown renderer for the public offer"
```

---

### Task 3: Реквизиты и юридические тексты

**Files:**
- Create: `src/data/paymentLegal.ts`
- Test: `tests/payment-legal.test.ts`

**Interfaces:**
- Produces: `REQUISITES: { label: string; value: string }[]`, `PAYMENT_METHODS: string[]`, `SERVICE_DELIVERY: string[]`, `REFUND_TERMS: string[]`, `PENDING_NOTE: string`, `OFFER_URL: '/oferta'`, `PRIVACY_URL: '/privacy'`.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/payment-legal.test.ts
import { describe, it, expect } from 'vitest'
import { REQUISITES, REFUND_TERMS, PAYMENT_METHODS, SERVICE_DELIVERY } from '../src/data/paymentLegal'

describe('paymentLegal', () => {
  it('has the full merchant identity required by the bank', () => {
    const text = REQUISITES.map((r) => `${r.label}: ${r.value}`).join('\n')
    for (const needle of ['Даничек Александра Алексеевна', '380802941700', '324508100567767', 'БИК', '044525104']) {
      expect(text).toContain(needle)
    }
  })

  it('mentions cards and SBP', () => {
    const text = PAYMENT_METHODS.join(' ')
    expect(text).toMatch(/МИР/)
    expect(text).toMatch(/СБП/)
  })

  it('states that the service is provided on site, no delivery', () => {
    expect(SERVICE_DELIVERY.join(' ')).toMatch(/доставка не осуществляется/i)
  })

  it('describes the refund order with the contractual 10-day term', () => {
    expect(REFUND_TERMS.join(' ')).toMatch(/10 \(десяти\) календарных дней/)
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/payment-legal.test.ts`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать данные**

Значения брать дословно из `OFERTA.md` (раздел 8 «РЕКВИЗИТЫ ИСПОЛНИТЕЛЯ») и §5.3–5.5. Состав:
- `REQUISITES`: Исполнитель, ИНН, ОГРНИП, Адрес оказания услуг, Расчётный счёт, Корр. счёт, БИК, Телефон, E-mail.
- `PAYMENT_METHODS` (4 пункта): карты МИР/Visa/Mastercard; СБП по QR; карта вводится на защищённой странице банка-эквайера (АО «Точка Банк»), сайт данные карты не получает и не хранит; подтверждение операции по 3-D Secure.
- `SERVICE_DELIVERY` (4 пункта): услуга оказывается по адресу студии, доставка не осуществляется; абонемент активируется после оплаты; первое занятие — по предварительной записи; фискальный чек приходит на e-mail.
- `REFUND_TERMS` (3 пункта): заявление на возврат с реквизитами; возврат за неиспользованные занятия в течение 10 (десяти) календарных дней с даты получения заявления; на карту зачисление 3–7 календарных дней (до 30 по правилам платёжных систем).
- `PENDING_NOTE`: `'Онлайн-оплата на сайте подключается. Сейчас абонемент можно приобрести в студии или по счёту — позвоните нам.'`

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/payment-legal.test.ts`
Expected: PASS (4 теста).

- [ ] **Step 5: Коммит**

```bash
git add src/data/paymentLegal.ts tests/payment-legal.test.ts
git commit -m "feat(payment): merchant requisites and legal copy for the landing page"
```

---

### Task 4: Рендер страницы `/payment`

**Files:**
- Create: `src/lib/paymentPage.ts`
- Test: `tests/payment-page.test.ts`

**Interfaces:**
- Consumes: `onlineSubscriptions()` (Task 1), `REQUISITES`/`PAYMENT_METHODS`/`SERVICE_DELIVERY`/`REFUND_TERMS`/`PENDING_NOTE`/`OFFER_URL`/`PRIVACY_URL` (Task 3), `escapeHtml` (`src/lib/escapeHtml.ts`), `CmsData`/`Subscription`.
- Produces: `renderPaymentPage(content: CmsData | null, options?: { now?: Date }): string`.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/payment-page.test.ts
import { describe, it, expect } from 'vitest'
import { renderPaymentPage } from '../src/lib/paymentPage'
import { siteContent } from '../src/data/content'

const html = renderPaymentPage(siteContent, { now: new Date('2026-12-12T00:00:00Z') })

describe('renderPaymentPage', () => {
  it('is a complete russian html document without scripts', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<html lang="ru">')
    expect(html).toContain('<meta charset="utf-8">')
    expect(html).toContain('name="viewport"')
    expect(html).not.toContain('<script')
  })

  it('has unique seo meta', () => {
    expect(html).toContain('<title>Оплата занятий — Планета UP</title>')
    expect(html).toContain('name="description"')
    expect(html).toContain('rel="canonical" href="https://planetaup.ru/payment"')
  })

  it('renders every online tariff with its cms price', () => {
    for (const needle of ['Абонемент на 4 занятия', '3 200 ₽', 'Абонемент на 8 занятий', '5 600 ₽', 'Абонемент на 12 занятий', '7 500 ₽']) {
      expect(html).toContain(needle)
    }
    expect(html).not.toContain('Пробное занятие')
  })

  it('contains the blocks required for bank moderation', () => {
    for (const needle of ['Услуги и цены', 'Как оплатить', 'Как получить услугу', 'Возврат', 'Реквизиты', '380802941700', '324508100567767', 'href="/oferta"', 'href="/privacy"']) {
      expect(html).toContain(needle)
    }
  })

  it('escapes cms strings', () => {
    const hostile = {
      ...siteContent,
      subscriptions: siteContent.subscriptions.map((s) =>
        s.id === 'month-8' ? { ...s, name: '<script>alert(1)</script>', price: '5 600 ₽' } : s,
      ),
    }
    const out = renderPaymentPage(hostile)
    expect(out).not.toContain('<script>alert(1)</script>')
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('survives empty cms content', () => {
    const out = renderPaymentPage(null)
    expect(out).toContain('Услуги и цены')
    expect(out).toContain('Уточняйте по телефону')
    expect(out).not.toContain('undefined')
  })

  it('matches the site visual system', () => {
    expect(html).toContain('#a855f7')
    expect(html).toContain("'Playfair Display'")
    expect(html).toContain('max-width:72rem')
    expect(html).toContain('© 2026')
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/payment-page.test.ts`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать рендер**

Структура `renderPaymentPage`:
1. `<head>`: charset, viewport, `title` (фикс. строка выше), description `'Абонементы студии «Планета UP»: цены, условия оплаты картой и через СБП, порядок возврата и реквизиты ИП.'`, canonical, `og:title`/`og:description`/`og:type=website`, Google Fonts (`Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;700;900`, `display=swap`), `<style>` — CSS-переменные палитры, cosmic-фоны через `radial-gradient`, `@media (min-width:768px)` для отступов, стили таблицы, карточек, кнопки, `:focus-visible`.
2. `<header>`: текст-логотип «Планета UP» (Playfair, 700), справа ссылка «На главную» → `/`, телефон из `content.settings.phone` (fallback `+7 (962) 908-05-54`).
3. `<main>`: H1 «Оплата занятий» + подзаголовок `'Абонементы студии «Планета UP». Оплата картой или через СБП на защищённой странице банка.'` + акцентная черта.
4. Блок «Услуги и цены»: `<table>` c `<caption class="sr-only">`, колонки «Тариф», «Что входит», «Условия», «Цена». Строка на каждый тариф из `onlineSubscriptions(content)`: `name`, `description`, `conditions`, `price`. Если список пуст — `<p>Уточняйте по телефону: …</p>`.
5. Блок-плашка с `PENDING_NOTE` (стиль «info»: акцентная рамка, фон `rgba(168,85,247,.08)`).
6. Блок «Как оплатить» — `<ul>` из `PAYMENT_METHODS`.
7. Блок «Как получить услугу» — `<ul>` из `SERVICE_DELIVERY`.
8. Блок «Возврат» — `<ul>` из `REFUND_TERMS`.
9. Блок «Документы» — три ссылки: «Публичная оферта» → `OFFER_URL`, «Политика конфиденциальности» → `PRIVACY_URL`, «Согласие на обработку ПДн» → `CONSENT_URL` (`/soglasie`).
10. Блок «Реквизиты» — `<dl>` из `REQUISITES`.
11. `<footer>`: `© ${year} Планета UP`, где `year = (options?.now ?? new Date()).getUTCFullYear()`, ссылки «На главную», «Оплата», «Оферта», «Согласие», «Политика», e-mail из реквизитов.
12. Все значения из CMS и данных — через `escapeHtml()`.

CSS-переменные в `<style>`: `--bg:#0a0a0a; --surface:#141414; --text:#f2f2f2; --muted:#888; --accent:#a855f7; --border:#262626;` — значения в нижнем регистре, тест это проверяет.

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/payment-page.test.ts`
Expected: PASS (7 тестов).

- [ ] **Step 5: Коммит**

```bash
git add src/lib/paymentPage.ts tests/payment-page.test.ts
git commit -m "feat(payment): server-rendered payment landing page"
```

---

### Task 5: Страница оферты `/oferta`

**Files:**
- Create: `src/lib/offerPage.ts`
- Test: `tests/offer-page.test.ts`

**Interfaces:**
- Consumes: `renderMarkdown()` (Task 2), `escapeHtml`.
- Produces: `renderOfferPage(markdown: string | null, options?: { now?: Date }): string` — тот же визуальный каркас, что у `/payment`, но тело — результат `renderMarkdown`.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/offer-page.test.ts
import { describe, it, expect } from 'vitest'
import { renderOfferPage } from '../src/lib/offerPage'

describe('renderOfferPage', () => {
  it('wraps rendered markdown into the site shell', () => {
    const html = renderOfferPage('# ПУБЛИЧНАЯ ОФЕРТА\n\nТекст оферты.')
    expect(html).toContain('<html lang="ru">')
    expect(html).toContain('<h1>ПУБЛИЧНАЯ ОФЕРТА</h1>')
    expect(html).toContain('<p>Текст оферты.</p>')
    expect(html).not.toContain('<script')
  })

  it('has its own seo meta and canonical', () => {
    const html = renderOfferPage('# Оферта')
    expect(html).toContain('<title>Публичная оферта — Планета UP</title>')
    expect(html).toContain('rel="canonical" href="https://planetaup.ru/oferta"')
  })

  it('shows a readable fallback when the document is missing', () => {
    const html = renderOfferPage(null)
    expect(html).toContain('Документ временно недоступен')
    expect(html).toContain('href="/payment"')
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/offer-page.test.ts`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать**

Вынести общий каркас в `src/lib/pageShell.ts`: `renderPageShell(options: { title: string; description: string; canonicalPath: string; now?: Date; body: string }): string` — `<head>`, `<style>`, `<header>`, `<footer>`, те же токены. Затем `paymentPage.ts` и `offerPage.ts` используют общий каркас (после этого прогон `tests/payment-page.test.ts` обязан остаться зелёным).

`renderOfferPage`: `body = markdown ? renderMarkdown(markdown) : '<h1>Публичная оферта</h1><p>Документ временно недоступен. Тарифы и условия оплаты — на странице <a href="/payment">Оплата занятий</a>.</p>'`.

- [ ] **Step 4: Прогнать оба теста**

Run: `npx vitest run --project unit tests/payment-page.test.ts tests/offer-page.test.ts`
Expected: PASS (10 тестов).

- [ ] **Step 5: Коммит**

```bash
git add src/lib/pageShell.ts src/lib/paymentPage.ts src/lib/offerPage.ts tests/offer-page.test.ts
git commit -m "feat(payment): shared page shell and public offer page renderer"
```

---

### Task 6: Кэш и загрузка данных для роутов

**Files:**
- Create: `src/lib/pagesCache.ts`
- Test: `tests/pages-cache.test.ts`

**Interfaces:**
- Consumes: `renderPaymentPage()`, `renderOfferPage()`, `getContent()` (`src/lib/storage.ts`), `siteContent`.
- Produces: `createPaymentHtml(): Promise<string>`, `createOfferHtml(): Promise<string>` — функции без аргументов, каждая со своим in-memory кэшем 60 с, fallback на `siteContent` и на заглушку оферты.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/pages-cache.test.ts
import { describe, it, expect, vi } from 'vitest'
import { createCachedRenderer } from '../src/lib/pagesCache'

describe('createCachedRenderer', () => {
  it('renders once and reuses the html within ttl', async () => {
    const load = vi.fn(async () => 'data')
    const render = vi.fn((d: string) => `<p>${d}</p>`)
    let clock = 1000
    const get = createCachedRenderer({ load, render, ttlMs: 60_000, now: () => clock })

    expect(await get()).toBe('<p>data</p>')
    clock += 30_000
    expect(await get()).toBe('<p>data</p>')
    expect(load).toHaveBeenCalledTimes(1)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('re-renders after ttl expires', async () => {
    const load = vi.fn(async () => 'a')
    const render = vi.fn((d: string) => d)
    let clock = 0
    const get = createCachedRenderer({ load, render, ttlMs: 60_000, now: () => clock })

    await get()
    clock += 60_001
    await get()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('falls back to static content when load throws', async () => {
    const load = vi.fn(async () => { throw new Error('minio down') })
    const render = vi.fn((d: string | null) => (d === null ? 'fallback' : 'live'))
    const get = createCachedRenderer({ load, render, ttlMs: 1000, now: () => 0 })

    expect(await get()).toBe('fallback')
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/pages-cache.test.ts`
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Реализовать**

```ts
export interface CachedRendererOptions<T> {
  load: () => Promise<T | null>
  render: (data: T | null) => string
  ttlMs: number
  now?: () => number
}
export function createCachedRenderer<T>(options: CachedRendererOptions<T>): () => Promise<string>
```
Поведение: при первом вызове `await load()`; если `load` бросил — считать данные `null` и отрендерить `render(null)`, ошибку `console.error`-нуть; кэшировать результат на `ttlMs`. Параллельные вызовы не должны дублировать `load` (хранить in-flight `Promise`).

В этом же файле:
```ts
export const createPaymentHtml = () => createCachedRenderer<CmsData>({ load: getContent, render: (d) => renderPaymentPage(d ?? siteContent), ttlMs: 60_000 })()
export const createOfferHtml = () => createCachedRenderer<string>({ load: readOfferMarkdown, render: renderOfferPage, ttlMs: 60_000 })()
```
где `readOfferMarkdown()` читает `OFERTA.md` из корня процесса (`node:fs/promises`, `resolve(process.cwd(), 'OFERTA.md')`), при ошибке — `null` и `console.error`.

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/pages-cache.test.ts`
Expected: PASS (3 теста).

- [ ] **Step 5: Коммит**

```bash
git add src/lib/pagesCache.ts tests/pages-cache.test.ts
git commit -m "feat(payment): cached page renderers with static fallback"
```

---

### Task 7: Роуты `/payment` и `/oferta` в Express (+ образ)

**Files:**
- Modify: `server/server.ts` (после `app.get('/api/health')`, до `express.static`)
- Modify: `Dockerfile.site` (добавить `COPY OFERTA.md ./OFERTA.md`)
- Test: `tests/pages-routes.test.ts`

**Interfaces:**
- Consumes: `createPaymentHtml`, `createOfferHtml` (Task 6).
- Produces: HTTP 200 `text/html; charset=utf-8` на `GET /payment` и `GET /oferta`; заголовок `Cache-Control: public, max-age=60, stale-while-revalidate=300`.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/pages-routes.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

describe('payment routes', () => {
  beforeEach(() => vi.resetModules())

  it('serves payment html with cache headers', async () => {
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: async () => '<!doctype html><html lang="ru"><body>/payment</body></html>',
      createOfferHtml: async () => '<!doctype html><html lang="ru"><body>/oferta</body></html>',
    }))
    const { createPagesRouter } = await import('../server/pagesRouter.js')
    const router = createPagesRouter()
    const res = await callRouter(router, '/payment')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.headers['cache-control']).toContain('max-age=60')
    expect(res.body).toContain('/payment')
  })
})
```

`callRouter` — локальный хелпер в тесте: поднимает `express()` с `router`, слушает на `127.0.0.1:0`, делает `fetch`, закрывает сервер. Тест импортирует `../server/pagesRouter.js`, поэтому роуты выносятся в отдельный файл.

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/pages-routes.test.ts`
Expected: FAIL — `server/pagesRouter` не найден.

- [ ] **Step 3: Реализовать `server/pagesRouter.ts` и подключить**

```ts
// server/pagesRouter.ts
import { Router } from 'express'
import { createPaymentHtml, createOfferHtml } from '../src/lib/pagesCache.js'

function htmlHandler(getHtml: () => Promise<string>) {
  return async (_req: unknown, res: any) => {
    try {
      const html = await getHtml()
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
      res.type('text/html; charset=utf-8').status(200).send(html)
    } catch (err) {
      console.error('[pages] render failed:', err)
      res.type('text/html; charset=utf-8').status(500).send('<!doctype html><html lang="ru"><body><p>Страница временно недоступна.</p></body></html>')
    }
  }
}

export function createPagesRouter() {
  const router = Router()
  const payment = createPaymentHtml()
  const offer = createOfferHtml()
  router.get(['/payment', '/payment/'], htmlHandler(payment))
  router.get(['/oferta', '/oferta/'], htmlHandler(offer))
  return router
}
```

В `server/server.ts`: `app.use(createPagesRouter())` **до** `express.static(distDir)`.
В `Dockerfile.site`: после `COPY src ./src` добавить `COPY OFERTA.md ./OFERTA.md`.

- [ ] **Step 4: Прогнать тест и собрать**

Run: `npx vitest run --project unit tests/pages-routes.test.ts` → PASS
Run: `npm run build` → Expected: сборка без ошибок типов.

- [ ] **Step 5: Коммит**

```bash
git add server/pagesRouter.ts server/server.ts Dockerfile.site tests/pages-routes.test.ts
git commit -m "feat(payment): serve /payment and /oferta as server-rendered html"
```

---

### Task 8: Vercel-функции и rewrites

**Files:**
- Create: `api/payment.ts`, `api/oferta.ts`
- Modify: `vercel.json`
- Test: `tests/pages-vercel.test.ts`

**Interfaces:**
- Consumes: `createPaymentHtml`, `createOfferHtml`.
- Produces: `GET /api/payment`, `GET /api/oferta` → HTML 200.

- [ ] **Step 1: Написать падающий тест**

```ts
// tests/pages-vercel.test.ts
import { describe, it, expect, vi } from 'vitest'

function res() {
  const headers: Record<string, string> = {}
  return {
    headers,
    statusCode: 0,
    body: '',
    setHeader(k: string, v: string) { headers[k.toLowerCase()] = v },
    status(c: number) { this.statusCode = c; return this },
    send(b: string) { this.body = b; return this },
  }
}

describe('vercel payment function', () => {
  it('returns html with cache header', async () => {
    vi.doMock('../src/lib/pagesCache', () => ({
      createPaymentHtml: async () => '<html lang="ru">pay</html>',
      createOfferHtml: async () => '<html lang="ru">offer</html>',
    }))
    const { default: handler } = await import('../api/payment')
    const response = res()
    await handler({ method: 'GET', headers: {} } as any, response as any)
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/html')
    expect(response.headers['cache-control']).toContain('max-age=60')
  })

  it('rejects non-GET', async () => {
    const { default: handler } = await import('../api/payment')
    const response = res()
    await handler({ method: 'POST', headers: {} } as any, response as any)
    expect(response.statusCode).toBe(405)
  })
})
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run --project unit tests/pages-vercel.test.ts`
Expected: FAIL — `api/payment` не найден.

- [ ] **Step 3: Реализовать**

`api/payment.ts` и `api/oferta.ts` — по образцу существующих функций: модульная константа `const html = createPaymentHtml()` (кэш живёт между вызовами тёплой функции), `if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })`, затем `setHeader('Cache-Control', …)`, `res.setHeader('Content-Type', 'text/html; charset=utf-8')`, `res.status(200).send(await html())`, `try/catch` → 500 с заглушкой.

`vercel.json` — в `rewrites` **перед** общим правилом добавить:
```json
{ "source": "/payment", "destination": "/api/payment" },
{ "source": "/oferta", "destination": "/api/oferta" },
```

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run --project unit tests/pages-vercel.test.ts`
Expected: PASS (2 теста).

- [ ] **Step 5: Коммит**

```bash
git add api/payment.ts api/oferta.ts vercel.json tests/pages-vercel.test.ts
git commit -m "feat(payment): vercel entrypoints for /payment and /oferta"
```

---

### Task 9: Ссылки с сайта, sitemap, robots

**Files:**
- Modify: `src/components/Footer.tsx` (ссылки «Оплата» и «Оферта» рядом с «Политика»)
- Modify: `src/sections/SubscriptionsSection.tsx` (на онлайн-тарифах — ссылка «Условия оплаты» вместо модалки записи)
- Modify: `public/sitemap.xml` (+ `/payment`, `/oferta`)
- Test: `tests/payment-links.test.tsx`, `tests/sitemap.test.ts`

**Interfaces:**
- Consumes: `onlineSubscriptions()` (Task 1).
- Produces: навигационные ссылки на `/payment` и `/oferta`; sitemap содержит оба URL.

- [ ] **Step 1: Написать падающие тесты**

```tsx
// tests/payment-links.test.tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Footer } from '../src/components/Footer'
import { siteContent } from '../src/data/content'

describe('payment links', () => {
  it('footer links to payment and offer', () => {
    render(<Footer settings={siteContent.settings} />)
    expect(screen.getByRole('link', { name: 'Оплата' })).toHaveAttribute('href', '/payment')
    expect(screen.getByRole('link', { name: 'Оферта' })).toHaveAttribute('href', '/oferta')
  })
})
```

```ts
// tests/sitemap.test.ts
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('sitemap', () => {
  const xml = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')
  it('lists payment and offer pages', () => {
    expect(xml).toContain('<loc>https://planetaup.ru/payment</loc>')
    expect(xml).toContain('<loc>https://planetaup.ru/oferta</loc>')
  })
})
```

- [ ] **Step 2: Убедиться, что тесты падают**

Run: `npx vitest run tests/payment-links.test.tsx tests/sitemap.test.ts`
Expected: FAIL — нет ссылок «Оплата»/«Оферта», в sitemap нет URL.

- [ ] **Step 3: Реализовать**

- `Footer.tsx`: добавить две ссылки тем же классом, что «Политика»: `<a href="/payment">Оплата</a>`, `<a href="/oferta">Оферта</a>`.
- `SubscriptionsSection.tsx`: в `SubscriptionCard` добавить проп `online: boolean`. Если `online` — рендерить `<a href="/payment" className="…">Условия оплаты</a>` вместо `<Button onClick={openBookingModal}>`; иначе — прежняя кнопка. В `SubscriptionsSection` вычислять `const onlineIds = new Set(onlineSubscriptions(cms).map((s) => s.id))` и передавать `online={onlineIds.has(sub.id)}`.
- `sitemap.xml`: две записи `<url>` с `changefreq monthly`, `priority 0.6`.

- [ ] **Step 4: Прогнать тесты**

Run: `npx vitest run tests/payment-links.test.tsx tests/sitemap.test.ts`
Expected: PASS (2 теста).

- [ ] **Step 5: Коммит**

```bash
git add src/components/Footer.tsx src/sections/SubscriptionsSection.tsx public/sitemap.xml tests/payment-links.test.tsx tests/sitemap.test.ts
git commit -m "feat(payment): link the payment and offer pages from the site"
```

---

### Task 10: Локальная приёмка и граф

**Files:**
- Modify: `docs/acquiring/graph.md` (статусы N01–N08 → `done`, запись в журнал)
- Create: `docs/runbooks/payment-landing.md`

**Interfaces:**
- Consumes: всё предыдущее.

- [ ] **Step 1: Прогнать полный набор проверок**

Run: `npx vitest run --project unit` → PASS
Run: `npx vitest run --project dom` → PASS (кроме известных 4 падений `hero-cms`, см. `spec.md` §12.1)
Run: `npm run build` → PASS
Run: `npm run lint` → без новых ошибок

- [ ] **Step 2: Проверить страницу локально (Vite dev)**

Run: `npm run dev`, открыть `http://localhost:5173/payment` с выключенным JS.
Expected: видны цены 3 200 / 5 600 / 7 500 ₽, реквизиты, возврат; с включённым JS — то же самое.

- [ ] **Step 3: Проверить через docker compose (как в проде)**

Run: `docker compose --env-file .env.docker up --build -d`
Expected: `curl -sI http://localhost:8080/payment` → `200`, `content-type: text/html`, `cache-control: …max-age=60…`;
`curl -s http://localhost:8080/oferta | head -c 200` → HTML с «ПУБЛИЧНАЯ ОФЕРТА».

- [ ] **Step 4: Написать рантбук**

`docs/runbooks/payment-landing.md`: как открыть страницу, откуда берутся цены, как добавить тариф в онлайн-продажу (`ONLINE_SUBSCRIPTION_IDS`), как обновить оферту, что делать если страница отдаёт заглушку.

- [ ] **Step 5: Обновить граф и закоммитить**

`docs/acquiring/graph.md`: N01–N08 → `done`, дата в журнале.

```bash
git add docs/acquiring/graph.md docs/runbooks/payment-landing.md
git commit -m "docs(payment): runbook for the payment landing page + graph status"
```
