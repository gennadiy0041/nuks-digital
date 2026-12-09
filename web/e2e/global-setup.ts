import { execSync } from "node:child_process";
import { purgeTestUsers } from "./db";
import { e2eDatabaseUrl } from "./env";

/**
 * Перед e2e: применить миграции (без сброса базы) и пересоздать тестовые центры qa-1…qa-4@nuks.local
 * с тремя демо-детьми — сид идемпотентен и трогает только свои аккаунты. Затем удалить пользователей,
 * оставшихся от прерванных прогонов (e2e-…@example.test: родители и специалисты по приглашениям).
 * Локально — база nuks_e2e (pnpm db:start должен быть запущен). В CI — база сервиса postgres.
 */
export default async function globalSetup() {
  const env = { ...process.env, DATABASE_URL: e2eDatabaseUrl() };
  execSync("pnpm exec prisma migrate deploy", { stdio: "inherit", env });
  execSync("pnpm exec tsx prisma/seed.ts", { stdio: "inherit", env });
  const purged = await purgeTestUsers();
  if (purged > 0) console.log(`e2e: removed ${purged} leftover test user(s)`);
}
