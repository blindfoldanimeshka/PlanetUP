# Оптимизация для слабых устройств и медленного интернета

План из `docs/agents/` → реализован поэтапно (P0/P1/P2/P3). Цель: сайт остаётся
отзывчивым на старых телефонах, сотовой сети и при ограниченной памяти, не ломая
продакшен на Vercel.

## Что уже сделано

### P0 — изоляция self-host Docker от продакшена (root cause сломанных картинок)
- Локальный blob-драйвер пишет **абсолютные** URL через `PUBLIC_BASE_URL`
  (вместо относительных `/uploads/...`, которые не открывались на Vercel).
- Ключи Redis изолируются префиксом `CMS_KEY_PREFIX` (default `cms` → прод
  не меняется; в self-host ставь `local`).
- `migrate-thumbs` отказывается писать в `BLOB_DRIVER=local` без флага `--local`.

### P1 — лёгкий контент + недеструктивные операции
- `src/lib/contentManifest.ts` строит компактный манифест (только thumbnail-URL
  и тексты, без полноразмерных фото и альбомов).
- Хранится в Redis под `${CMS_KEY_PREFIX}:manifest`; перестраивается после
  seed / миграции / любой правки контента (`refreshContentManifest`).
- Эндпоинт `GET /api/content?view=manifest` отдаёт манифест с дольным кешем
  (`s-maxage=60`). Используется для первичной отрисовки и офлайн-фолбэка.
- `scripts/seed-redis.ts` **недеструктивный**: не перезаписывает существующий
  контент (флаг `--force` для перезаписи). Всегда обновляет манифест.

### P2 — адаптивные/ленивые изображения
- `src/lib/imageVariants.ts`: `buildSrcSet(original, thumb)` → `srcset` с двумя
  вариантами (`640w` + `1600w`) и подходящий `sizes`.
- Все фото-поверхности (`GallerySection`, `TeamSection`, `ReviewsSection`,
  `LifeSection`, `GroupCard`, `AccordionGallery`) получили `srcset`+`sizes`,
  `decoding="async"` и приоритет загрузки (`fetchpriority`) для первого экрана.

### P3 — сжатие + офлайн
- `server/server.ts`: gzip/brotli-мидлвар для текстовых ответов (Docker/локаль).
- `public/sw.js`: service worker кеш-фолбэк статики + попытка отдать
  `/api/content?view=manifest` офлайн. Регистрируется только в проде
  (`import.meta.env.PROD`), чтобы не мешать dev.

## Рекомендации для слабых устройств (эксплуатация)
- Self-host: обязательно `CMS_KEY_PREFIX=local` + `PUBLIC_BASE_URL`, иначе
  локальные загрузки испортят прод-контент.
- Для реального VPS подними отдельную БД Upstash (свои `UPSTASH_REDIS_REST_URL/
  TOKEN`) — полная изоляция, а не только префикс.
- Включи `prefers-reduced-motion` (уже поддержан) — на слабых GPU отключает
  тяжёлые анимации.
- Фото: полноразмерный вариант 1600px, thumbnail 640px WebP (q0.75). Не
  выкладывай исходники.

## Проверка
- `npm run test` — юнит-тесты (blobStore, imageVariants, manifest).
- `npm run build` — сборка SPA.
- `docker compose --env-file .env.docker up --build` — локально с изоляцией.
