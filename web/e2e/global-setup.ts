import { execSync } from "node:child_process";

/**
 * Перед e2e: свежая схема и сид (qa-1…qa-4@nuks.local — отдельные центры с тремя демо-детьми).
 * Локально — база nuks_e2e (pnpm db:start должен быть запущен). В CI — база сервиса postgres.
 */
export default async function globalSetup() {
  const url = process.env.CI
    ? process.env.DATABASE_URL
    : process.env.E2E_DATABASE_URL || "postgresql://postgres:postgres@localhost:54329/nuks_e2e";
  const env = { ...process.env, DATABASE_URL: url };
  execSync("pnpm exec prisma migrate reset --force", { stdio: "inherit", env });
  execSync("pnpm exec tsx prisma/seed.ts", { stdio: "inherit", env });
}
