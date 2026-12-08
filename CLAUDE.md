# NUKS Digital — правила проекта

Веб-платформа для специалистов коррекционно-развивающих занятий (дефектологи, психологи, логопеды), детей с ЗПР 4–10 лет
и их родителей по методике НУКС (В. В. Захлебаева, Ю. И. Панчук). В цифру переносятся только Н (нейрофизические)
и У (когнитивные) упражнения; КС (краниосакральные техники) не цифруется и родителям не показывается.
Система не ставит диагнозов и не является медицинским изделием. Решение на каждом шаге принимает специалист.

Источник правды для логики: `docs/NUKS_SPEC.md`. Арт-библия зверушек: `docs/CHARACTERS.md`. Прогресс: `docs/PROGRESS.md`.
Общаемся с владельцем проекта по-русски, коротко и по делу.

## Стек (версии закреплены точно — не обновлять без причины)
- pnpm 10 workspace: `web/` (Next.js 16.5 App Router, React 19.3, TypeScript 5.9 strict, Tailwind 4, shadcn/ui на Radix),
  `packages/engine/` (`@nuks/engine` — AI-модуль, чистый TS без БД и сети, Vitest).
- PostgreSQL 17 + Prisma **7.10.1** (генератор `prisma-client`, клиент в `web/src/generated/prisma`, адаптер `@prisma/adapter-pg`,
  конфиг `web/prisma.config.ts`). `prisma@latest` — это RC Prisma 8: никогда не ставить без версии, только `pnpm --filter web exec prisma …`.
- TypeScript 5.9.3: `typescript@latest` (7.x, нативный) ломает ESLint и Next — не ставить.
- Better Auth 1.7 (email+пароль, argon2id, плагин organization), next-intl 4 без префикса локали (cookie `NEXT_LOCALE`),
  zod 4, Recharts 3, qrcode.react, Playwright + @axe-core/playwright.

## Команды (из корня)
- `pnpm db:start` — локальный PostgreSQL 17 (embedded-postgres, порт 54329, данные в `%LOCALAPPDATA%\nuks-digital\pgdata17`). Держит процесс.
- `pnpm --filter web exec prisma migrate dev --name <имя>` — миграция; `pnpm db:seed` — локальный демо-специалист `demo@nuks.local` / `demo-password-2026`.
- `pnpm dev` — Next на :3000. Несколько dev-серверов одновременно: `NEXT_DIST_DIR=.next-<имя> pnpm --filter web exec next dev -p <порт>`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (движок, включая тест «1 000 тестовых профилей без нарушений»), `pnpm build`, `pnpm test:e2e`.

## Структура web/src
- `app/(marketing)` — лендинг, `/privacy`, `/login`, `/register`, `/demo`. `app/app/**` — кабинет специалиста (требует входа).
  `app/kid/**` — детский режим. `app/api/**` — auth, health, kid.
- `lib/auth` — Better Auth (`index.ts`), `context.ts`: `requireAuth()`, `childScope(ctx)`; `accounts.ts`: регистрация и демо-песочница.
- `lib/dal/*` — ВЕСЬ доступ к данным. `access.ts`: `getAccessibleChild`, `getAccessibleLesson`, `assertChildWritable`.
- `lib/engine-adapter.ts` — строки БД ↔ типы движка (zod для JSON-колонок). `lib/demo-seed.ts` — три демо-ребёнка из §8.
- `lib/coaches.ts`, `components/coach-image.tsx` — зверушки-тренеры. `components/ai-badge.tsx` — плашки «AI-модуль предложил…» и «демо».
- `messages/<locale>/<namespace>.json` — тексты (namespaces: common, marketing, cabinet, lesson, kid). kk/en откатываются на ru.

## Правила
1. **Изоляция данных.** Любой запрос к детям, оценкам, занятиям идёт через `lib/dal` и ограничен `childScope(ctx)` /
   `getAccessible*`. Проверка — на сервере в каждой странице, Server Action и route handler; `proxy.ts` — только редирект.
   В Prisma `undefined` в `where` молча игнорируется — всегда передавайте `organizationId` явно.
2. **Минимум данных ребёнка:** имя или псевдоним, год и месяц рождения, цели, ограничения без диагнозов. ИИН не собирать.
   Отозванное согласие (`child.status = "stopped"`) останавливает запись: `assertChildWritable`. Доступ к профилю пишется в журнал.
3. **Движок** — чистые детерминированные функции: без `Date.now()`, `Math.random()`, I/O. Время — параметром, случайность — `mulberry32(seed)`.
   Публичный API — только `packages/engine/src/index.ts`; сигнатуры не ломать.
4. **Контент методики**: каталог и чек-лист — демо, в интерфейсе помечены «демо». Не придумывать упражнения, диагнозы,
   клинические утверждения и обещания эффекта. Не выдавать демо за результаты методики. КС — только заблокированная карточка.
5. **Детский режим**: кнопки ≥ 64 px, минимум текста, у каждой инструкции озвучка и «Послушать ещё раз»; только поддержка —
   никаких красных крестиков и слова «неправильно»; ничего не мигает чаще 3 раз в секунду; `prefers-reduced-motion`;
   звуки мягкие и выключаются; никаких внешних ссылок, рекламы, аналитики; на экране только имя ребёнка.
6. **Без внешних запросов** с клиента: шрифты через `next/font` (самохостинг), CSP в `next.config.ts`. Данные детей не уходят во внешние API.
7. **i18n**: весь текст интерфейса — через next-intl (`useTranslations` / `getTranslations`), русский по умолчанию.
8. UI кабинета — shadcn/ui из `components/ui`, токены из `app/globals.css` (палитра войлока). Детский режим — свои компоненты.
9. Коммиты — Conventional Commits, маленькими рабочими шагами. Секреты только в `.env` (в `.gitignore`).
10. Демо для жюри — песочница на посетителя (`createDemoAccount`), удаляется через 24 ч. Реальные дети — только на сервере в РК
    (закон РК о персональных данных, ст. 12); Railway — только демо с вымышленными данными.

## Окружение (Windows)
- Медленная сеть: установки запускать в фоне, `.npmrc` с повторами. Docker нет — Docker-образ собирается в CI.
- Blender 4.4: `C:\Program Files\Blender Foundation\Blender 4.4\blender.exe` (путь — в `.env` как `BLENDER_PATH`). GPU RTX 3050 6 ГБ.
- Python 3.13 — `py -3.13` (по умолчанию `python` — 3.10). Pillow есть.
