/**
 * Общие настройки e2e (конфиг Playwright, global-setup и спеки): база и администратор платформы.
 * Без импорта @playwright/test — файл читает и конфиг.
 */

/** База e2e: локально — nuks_e2e на встроенном PostgreSQL (pnpm db:start), в CI — DATABASE_URL сервиса. */
export function e2eDatabaseUrl(): string {
  const local = process.env.E2E_DATABASE_URL || "postgresql://postgres:postgres@localhost:54329/nuks_e2e";
  return process.env.CI ? (process.env.DATABASE_URL ?? local) : local;
}

/** Администратор платформы в e2e (ADMIN_EMAILS веб-сервера, раздел /admin). Аккаунт создаёт сид. */
export const E2E_ADMIN_EMAIL = "qa-4@nuks.local";

/** Адреса пользователей, которых создают сами тесты (родители, специалисты по приглашению): e2e-<вид>-<время>@example.test. */
export const E2E_USER_EMAIL_LIKE = "e2e-%@example.test";
