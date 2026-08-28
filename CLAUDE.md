# CLAUDE.md — PlanetUP

Сайт студии акробатики «Планета UP»: React 19 + Vite 8 SPA + Vercel Serverless + Upstash Redis + Vercel Blob.
Админка: веб `/admin`. Уведомления о заявках — Email (Resend). Деплой: push в `main` → Vercel (CI: lint+test+build).

**Навигация**: `CONTEXT.md` (глоссарий) → `docs/PROJECT_GRAPH.md` (полная карта: потоки, файлы, тесты, грабли, долг). ADR — `docs/adr/`. Правила агентов — `AGENTS.md`.

## Команды
```bash
npm run build   # tsc -b && vite build  (строгий TS)
npm test        # vitest run — 163 теста, 2 проекта (unit/*.ts, dom/*.tsx)
npm run lint    # oxlint
```

## Правила выживания (полный список — PROJECT_GRAPH.md §7)
- Redis трогает ТОЛЬКО `src/lib/storage.ts`; API/бот идут через него.
- `cmsSchema.ts` zod **strict**: новое поле типа = обязательная правка схемы, иначе PUT → 400.
- Обязательные фото в SECTIONS (`Admin.tsx`) блокируют сохранение всей панели при пустом значении.
- Кнопки у фото видимы без hover (тач) — регрессия закреплена тестом.
- Cookie сессии: Path=/api, SameSite=Lax; секреты ≥16 симв. CSP жёсткий (`vercel.json`).
- Тесты: alias `@` задан per-project в vitest.config.ts; vi.mock-пути относительные с суффиксом `.js`.
- Не поднимать локальный рантайм: проверка через push → CI/CD (Vercel Ready).
- Известный долг (не считать новыми багами): мусорные элементы в Redis-CMS («Тренер 1»×4, test, QA Test), легаси data:-URL в groups[0], DNS planetaup.com не настроен, Deployment Protection на проде.
