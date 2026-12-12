# Рантбук: страницы `/payment` и `/oferta`

Две серверные страницы существуют ради модерации Точка Банка и будущей онлайн-оплаты.
Обе отдаются готовым HTML **без JavaScript** — так их видят и модератор, и поисковый робот.

| URL | Что это | Откуда контент |
|---|---|---|
| `/payment` | Витрина: тарифы, способы оплаты, условия оказания услуги, возврат, реквизиты | Тарифы — из CMS (админка `/admin`), тексты — `src/data/paymentLegal.ts` |
| `/oferta` | Публичная оферта целиком | `OFERTA.md` из корня репозитория |
| `/soglasie` | Согласие на обработку персональных данных (152-ФЗ) | `PERSONAL DATA.md` из корня репозитория |

## Как это работает

```
GET /payment
  → server/pagesRouter.ts            (Express, монтируется ДО express.static)
  → src/lib/pagesCache.ts            (кэш HTML 60 сек, fallback на статический контент)
  → src/lib/paymentPage.ts           (рендер: тарифы + юридические блоки)
  → src/lib/pageShell.ts             (общий каркас: шапка, подвал, CSS-токены сайта)
```

`/oferta` и `/soglasie` идут по той же цепочке: `pagesCache → legalPage → markdown → pageShell`.

Vercel-путь — то же самое через `api/payment.ts` / `api/oferta.ts` + rewrites в `vercel.json`.
В `npm run dev` страницы обслуживает `vite-plugin-local-api.ts` теми же функциями.

## Кэш

`Cache-Control: public, max-age=60, stale-while-revalidate=300` + in-memory кэш 60 сек.
Смена цены в админке видна на странице в пределах минуты. Принудительно — перезапуск
контейнера `site` (или ожидание минуты).

## Добавить тариф в онлайн-продажу

1. Убедиться, что тариф есть в CMS: `/admin` → «Абонементы» (id тарифа вида `month-4`).
2. Открыть `src/lib/paymentCatalog.ts` и добавить id в `ONLINE_SUBSCRIPTION_IDS`.
3. Прогнать `npx vitest run --project unit tests/payment-catalog.test.ts` — тест списка
   придётся обновить вместе с константой.
4. Задеплоить `site`.

Обратное — убрать id из списка. Тариф останется на сайте, но кнопка «Условия оплаты»
сменится обратно на «Записаться».

## Обновить оферту и согласие

Оферта — `OFERTA.md`, согласие на ПДн — `PERSONAL DATA.md`, оба в корне. Рендер — минимальный
markdown: `#`–`###`, абзацы, списки `-`/`•`, `**жирный**`, `_курсив_`, линии из `___`.
Пункты вида `1.1. …` автоматически становятся отдельными абзацами. HTML внутри файла
экранируется и тегом не станет. После правки — деплой (файлы копируются в образ
командами `COPY` в `Dockerfile.site`).

## Если страница отдаёт заглушку

| Симптом | Причина | Что делать |
|---|---|---|
| На `/payment` вместо цен «Уточняйте по телефону» | MinIO недоступен или в CMS нет тарифов из списка | `docker compose logs site`, проверить MinIO, проверить список тарифов в админке |
| На `/oferta` «Документ временно недоступен» | Нет `OFERTA.md` / `PERSONAL DATA.md` в образе (старый образ) | Пересобрать `site`, проверить `COPY` в `Dockerfile.site` |
| 500 «Страница временно недоступна» | Исключение в рендере | `docker compose logs site | grep '\[pages\]'` — в логе текст ошибки |

Страница не должна отдавать 500 из-за недоступной CMS: если видите 500 — это баг рендера,
а не сети.

## Проверка перед деплоем

```bash
npm run build
npx vitest run --project unit tests/payment-page.test.ts tests/offer-page.test.ts \
  tests/pages-cache.test.ts tests/pages-routes.test.ts tests/payment-links.test.tsx
curl -sI http://localhost:8080/payment | head -5     # после docker compose up
curl -s  http://localhost:8080/oferta | head -c 200
```

Ожидаем: `200`, `content-type: text/html`, `cache-control: …max-age=60…`.
