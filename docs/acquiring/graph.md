# Код-граф разработки: эквайринг Точка Банка

**Живой документ.** Обновляется по мере работы: статус узла меняется вместе с кодом.
**Версия:** 2026-12-12 · **Спецификация:** [`spec.md`](./spec.md) · **Требования:** [`requirements.md`](./requirements.md)

## Как ведём

- Узел = один артефакт кода (файл, класс, контейнер, миграция), который можно сдать отдельно.
- У каждого узла: ID (не меняется), путь, этап, статус, «зависит от».
- Рёбра только направленные — «зависит от». Если A нельзя начать без B, ребро B → A.
- Статусы: `planned` (не начат) · `wip` (в работе) · `done` (в git, тесты зелёные) ·
  `blocked` (нужно внешнее решение) · `exists` (уже в проекте, не трогаем).
- Новая работа без узла — сначала узел, потом код.

## Карта (Mermaid)

```mermaid
graph TD
  subgraph E1["Э1 · посадочная страница"]
    N02[paymentCatalog.ts] --> N01[paymentPage.ts]
    N01 --> N03[server: GET /payment]
    N01 --> N04[api/payment.ts]
    N03 --> N08[[tests: payment-page]]
    N05[Footer link] --> N03
    N06[SubscriptionsSection link] --> N03
    N07[sitemap/robots] --> N03
  end

  subgraph E2S["Э2 · сайт"]
    N11[types: amountRub] --> N10[cmsSchema: amountRub]
    N10 --> N12[Admin: поле цены]
    N10 --> N13[migration: amountRub]
    N10 --> N14[PaymentForm]
    N14 --> N15[status /payment/return]
    N14 --> N03
  end

  subgraph E2J["Э2 · pay-service (Java)"]
    N20[Spring skeleton] --> N21[Flyway + Postgres]
    N20 --> N22[Order entity/repo]
    N21 --> N22
    N20 --> N23[TochkaClient]
    N23 --> N24[ReceiptBuilder]
    N20 --> N25[WebhookController + JwtVerifier]
    N22 --> N26[OrderService: state machine]
    N23 --> N26
    N24 --> N26
    N25 --> N26
    N20 --> N27[AdminSessionVerifier]
    N27 --> N28[AdminOrdersController]
    N26 --> N30[Notifier: Resend]
    N20 --> N31[RateLimiter]
    N28 --> N29[RefundService]
    N26 --> N29
  end

  subgraph E2I["Э2 · инфраструктура"]
    N40[docker-compose: pay+pg] --> N41[nginx /api/pay]
    N41 --> N42[.env.docker]
    N41 --> N43[регистрация вебхука]
    N41 --> N44[деплой/откат]
  end

  subgraph QA["Проверки"]
    N50[[WireMock contract]] --> N23
    N51[[JWT verify tests]] --> N25
    N52[[E2E mock]] --> N26
    N53[[Lighthouse]] --> N03
  end

  N26 --> N14
  N40 --> N20
```

## Узлы

### Э1. Посадочная страница

| ID | Путь / артефакт | Что делает | Статус | Зависит от |
|---|---|---|---|---|
| N01 | `src/lib/paymentPage.ts` | чистая функция `renderPaymentPage(data, opts) → string`; экранирование, инлайн-CSS | done | N02 |
| N02 | `src/lib/paymentCatalog.ts` | список онлайн-тарифов, фильтр из `CmsData` | done | — |
| N03 | `server/pagesRouter.ts` (монтируется в `server/server.ts`) | HTML-роуты `/payment`, `/oferta`, `/soglasie`, кэш 60 с, fallback на статический контент | done | N01, `getContent()` (exists) |
| N04 | `api/payment.ts` | Vercel-обёртка того же рендера | done | N01 |
| N05 | `src/components/Footer.tsx` | ссылка «Оплата»/«Оферта» | done | — |
| N06 | `src/sections/SubscriptionsSection.tsx` | кнопка «Условия оплаты» на онлайн-тарифах | done | N02 |
| N07 | `public/sitemap.xml`, `public/robots.txt` | добавить `/payment`, `/oferta`, не закрывать | done | N03 |
| N08 | `tests/*` (`payment-page`, `payment-catalog`, `payment-legal`, `markdown`, `offer-page`, `consent-page`, `legal-documents`, `pages-cache`, `pages-routes`, `pages-vercel`, `payment-links`, `sitemap`) | 39 юнит/dom тестов на всё выше (включая `/soglasie`) | done | N01–N07 |
| N09 | `src/lib/pageShell.ts` | общий каркас страниц: палитра сайта, Playfair/Inter, шапка/подвал, кэш-заголовки | done | — |
| N60 | `src/lib/markdown.ts` | мини-renderer оферты (`#`, списки, `**`, `_`, `___`) с экранированием | done | — |
| N61 | `src/lib/offerPage.ts` | страница `/oferta` из `OFERTA.md` + заглушка | done | N60, N09 |
| N62 | `api/oferta.ts` | Vercel-обёртка оферты | done | N61 |
| N63 | `src/lib/pagesCache.ts` | кэш HTML 60 с, in-flight дедуп, fallback при недоступной CMS | done | N01, N61 |
| N64 | `vite-plugin-local-api.ts` | `/payment`, `/oferta`, `/soglasie` в `npm run dev` | done | N04, N62 |
| N65 | `docs/runbooks/payment-landing.md` | рантбук: цены, список тарифов, оферта, диагностика | done | — |
| N66 | `src/components/admin/LegalEditor.tsx` (+ вкладка «Документы» в `Admin.tsx`/`AdminSidebar.tsx`) | правка оферты и согласия из админки, загрузка текущего текста | done | N10 (schema) |
| N67 | `api/legal.ts` (`GET /api/legal`) | отдаёт админке действующий текст документов (CMS или файл) | done | N27 (session), N63 |

### Э2. Сайт (Node/React)

| ID | Путь / артефакт | Что делает | Статус | Зависит от |
|---|---|---|---|---|
| N10 | `src/lib/cmsSchema.ts` | `amountRub: z.number().int().positive().optional()` в `Subscription` | planned | N11 |
| N11 | `src/types/cms.ts` | тип `Subscription.amountRub` | planned | — |
| N12 | `src/pages/Admin.tsx` | поле «Цена для онлайн-оплаты, ₽» | planned | N10 |
| N13 | `scripts/backfill-amount-rub.ts` | разовое заполнение цен из текущего прайса | planned | N10 |
| N14 | `src/components/payment/PaymentForm.tsx` | ФИО/телефон/e-mail, согласия, POST `/api/pay/orders`, редирект | planned | N10, N26 |
| N15 | `src/pages/PaymentReturn.tsx` | страница статуса заказа по `publicId` | planned | N26 |

### Э2. pay-service (Java, `pay-service/`)

| ID | Путь / артефакт | Что делает | Статус | Зависит от |
|---|---|---|---|---|
| N20 | `pay-service/pom.xml`, `Dockerfile.pay`, `application*.yml` | скелет Spring Boot 3 / Java 21, профили `prod/local/mock` | planned | — |
| N21 | `pay-service/src/main/resources/db/migration/V1__init.sql` | таблицы `orders`, `order_events`, `webhook_inbox` | planned | N20 |
| N22 | `…/order/Order.java`, `OrderRepository.java` | JPA-сущности, репозиторий, уникальные индексы | planned | N21 |
| N23 | `…/tochka/TochkaClient.java` | `POST payments_with_receipt`, `GET payments/{id}`, таймауты, ошибки | planned | N20 |
| N24 | `…/tochka/ReceiptBuilder.java` | `Client`, `Items`, `taxSystemCode=usn_income`, `vatType=none` | planned | N23 |
| N25 | `…/webhook/WebhookController.java`, `JwtVerifier.java` | приём `text/plain` JWT, RS256, идемпотентная запись | planned | N20 |
| N26 | `…/order/OrderService.java` | создание заказа, state machine, публичный API | planned | N22, N23, N24, N25 |
| N27 | `…/security/AdminSessionVerifier.java` | проверка `planetup_admin_session` (HMAC-SHA256) + CSRF | planned | N20 |
| N28 | `…/admin/AdminOrdersController.java` | список/карточка заказов | planned | N27, N22 |
| N29 | `…/refund/RefundService.java` | возврат через API банка (Э2.3) | planned | N26, N28 |
| N30 | `…/notify/ResendNotifier.java` | письма админу и покупателю | planned | N26 |
| N31 | `…/web/RateLimitFilter.java` | 5 заказов/час на IP | planned | N20 |

### Э2. Инфраструктура

| ID | Путь / артефакт | Что делает | Статус | Зависит от |
|---|---|---|---|---|
| N40 | `docker-compose.yml` | сервисы `pay`, `postgres` (+healthcheck, volume, logging) | planned | N20 |
| N41 | `docker/nginx.443.conf` | `location /api/pay/ → pay:8080` (до `location /`) | planned | N40 |
| N42 | `.env.docker.example` | блок `TOCHKA_*`, `PAY_*` | planned | N40 |
| N43 | `docs/runbooks/tochka-webhook.md` | регистрация/перевыпуск JWT и вебхука | planned | N41 |
| N44 | `docs/runbooks/deploy-pay.md` | деплой, миграции, откат | planned | N41, N43 |

### Проверки

| ID | Артефакт | Что проверяет | Статус | Зависит от |
|---|---|---|---|---|
| N50 | `pay-service/src/test/.../TochkaClientWireMockTest` | контракт с банком на реальных примерах | planned | N23 |
| N51 | `pay-service/src/test/.../JwtVerifierTest` | валидный/поддельный/просроченный JWT, `alg=none` | planned | N25 |
| N52 | `scripts/e2e-pay.sh` | заказ → mock-ссылка → вебхук → PAID | planned | N26, N30 |
| N53 | Lighthouse CI (ручной прогон) | `/payment`: Perf ≥ 90, A11y ≥ 95 | planned | N03 |

## Потоки данных (рёбра с содержимым)

| От | К | Что передаётся |
|---|---|---|
| `getContent()` (exists) | N01 | `CmsData` (тарифы, тексты, контакты) |
| N01 | HTTP-ответ | HTML-строка (кэш 60 с) |
| N02 | N01, N06 | отфильтрованные `Subscription[]` |
| N10 | N14, N12, N13 | `amountRub` |
| N14 | N26 | `{tariffId, ФИО, телефон, e-mail, согласия}` |
| N26 | N23 | сумма, назначение, `paymentLinkId`, redirectUrl, данные чека |
| N23 | Точка API | `POST /acquiring/v1.0/payments_with_receipt` |
| N25 | N26 | подтверждённый payload: `status`, `operationId`, `paymentLinkId`, `paymentType` |
| N26 | N22 | переход статуса заказа + событие |
| N26 | N30 | «оплачено»: заказ + покупатель |
| N15 | N26 | `GET /pay/orders/{publicId}` |
| N28 | N22 | выборка заказов (фильтр/поиск) |

## Вехи

| Веха | Состав | Критерий готовности |
|---|---|---|
| **M1 · витрина локально** | N01–N08 | `/payment` открывается без JS, цены из CMS, тесты зелёные |
| **M2 · витрина на проде** | N03, N05, N07, деплой | URL открыт, модерация банка может смотреть; заявка в банк отправлена |
| **M3 · скелет оплаты** | N20–N23, N40–N42 | в `mock`-профиле создаётся заказ и фейковая ссылка; compose поднимается |
| **M4 · сквозной путь** | N14, N15, N24–N26, N30, N50–N52 | E2E: форма → ссылка → вебхук → PAID → письма |
| **M5 · эксплуатация** | N12, N13, N27–N31, N43, N44, N29 | админ видит заказы, возвраты, рантбуки, бэкап БД |

## Журнал

| Дата | Событие |
|---|---|
| 2026-12-12 | Граф создан. Сверен прод ↔ гит (совпадают, `ea2c945`). Локально: build ok, 27 тестов падают **до** изменений (см. `spec.md` §12.1). |
| 2026-12-12 | **M1 готов**: N01–N09, N60–N65 → `done`. `/payment`, `/oferta`, `/soglasie` отдаются серверным HTML, новые тесты зелёные, вёрстка проверена скриншотами (1280/390/320 px). Ветка `feat/payment-landing`. |
| 2026-12-12 | Правки по ревью: битый тариф больше не роняет страницу (coercion + fallback-рендер), добавлена страница `/soglasie` и третья ссылка на `/payment`, оферта и согласие получили настоящие заголовки и абзацы, длинные названия переносятся на 320 px, телефон/почта берутся из CMS, HEAD разрешён на Vercel-функциях. |
| 2026-12-12 | Шапка серверных страниц приведена к шапке сайта (glass-pill, логотип, навигация). Оферта и согласие стали редактируемыми: `CmsData.legal` (markdown) + вкладка «Документы» в админке + `GET /api/legal` для загрузки текущего текста; приоритет CMS, файл — fallback. |
