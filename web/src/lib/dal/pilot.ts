import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { clientIp } from "@/lib/auth/client-ip";
import { prisma } from "@/lib/db";

/**
 * DAL публичной части сайта: заявки на пилот с лендинга и ограничение частоты публичных форм
 * (заявка, вход, регистрация). Данных детей здесь нет.
 *
 * IP-адрес не храним: только хэш с секретом (как у демо-входа в lib/auth/accounts.ts).
 * Счётчики лежат в таблице rateLimit (её же использует Better Auth) под своими ключами с префиксом «nuks:».
 * Better Auth применяет свой лимит только к HTTP-запросам на /api/auth/*, а Server Actions вызывают auth.api
 * напрямую — поэтому формы входа и регистрации ограничиваются здесь.
 */

export interface PilotRequestInput {
  name: string;
  org?: string | null;
  city?: string | null;
  role?: string | null;
  contact: string;
  message?: string | null;
}

/** Сохраняет заявку на пилот. Возвращает только id и время — содержимое заявки читает команда вне приложения. */
export async function createPilotRequest(input: PilotRequestInput) {
  return prisma.pilotRequest.create({
    data: {
      name: input.name,
      org: input.org || null,
      city: input.city || null,
      role: input.role || null,
      contact: input.contact,
      message: input.message || null,
    },
    select: { id: true, createdAt: true },
  });
}

/* ───────────────────────── Ограничение частоты ───────────────────────── */

export interface RateRule {
  /** Окно в секундах (фиксированное, от первой попытки). Не больше часа: Better Auth чистит строки старше своего самого длинного окна (1 ч). */
  window: number;
  max: number;
}

export const RATE_RULES = {
  /** Заявки на пилот с одного адреса. */
  pilot: { window: 3600, max: 6 },
  /** Неудачные попытки входа с одного адреса. */
  loginIp: { window: 900, max: 20 },
  /** Неудачные попытки входа в один аккаунт. */
  loginEmail: { window: 900, max: 8 },
  /** Регистрации с одного адреса. */
  register: { window: 3600, max: 20 },
} as const satisfies Record<string, RateRule>;

function secretHash(value: string): string {
  return createHash("sha256")
    .update(`${value}:${process.env.BETTER_AUTH_SECRET ?? ""}`)
    .digest("hex")
    .slice(0, 32);
}

/** Обезличенный ключ клиента по IP (за прокси — первый адрес из x-forwarded-for). */
export function clientKey(h: Headers): string {
  // Только адрес, который ставит наш прокси (X-Real-IP): X-Forwarded-For задаёт сам клиент (lib/auth/client-ip.ts).
  return secretHash(`ip:${clientIp(h)}`);
}

/** Обезличенный ключ аккаунта (email в таблице счётчиков не хранится). */
export function emailKey(email: string): string {
  return secretHash(`email:${email.trim().toLowerCase()}`);
}

const rowKey = (scope: string, key: string) => `nuks:${scope}:${key}`;

export interface RateResult {
  allowed: boolean;
  /** Через сколько секунд можно повторить (0, если разрешено). */
  retryAfter: number;
}

/** Проверка без списания попытки: лимит исчерпан? */
export async function isRateLimited(scope: string, key: string, rule: RateRule, now = Date.now()): Promise<RateResult> {
  const row = await prisma.rateLimit.findUnique({ where: { key: rowKey(scope, key) } });
  if (!row) return { allowed: true, retryAfter: 0 };
  const start = Number(row.lastRequest);
  const windowMs = rule.window * 1000;
  if (now - start >= windowMs || row.count < rule.max) return { allowed: true, retryAfter: 0 };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((start + windowMs - now) / 1000)) };
}

/**
 * Списывает попытку. Окно фиксированное: `lastRequest` хранит начало окна (мс).
 * Увеличение счётчика — одним условным UPDATE, поэтому параллельные запросы не проскакивают лимит.
 */
export async function consumeRateLimit(scope: string, key: string, rule: RateRule, now = Date.now()): Promise<RateResult> {
  const k = rowKey(scope, key);
  const windowStart = BigInt(now - rule.window * 1000);

  // 1) Окно ещё идёт и лимит не исчерпан → +1.
  const bumped = await prisma.rateLimit.updateMany({
    where: { key: k, lastRequest: { gt: windowStart }, count: { lt: rule.max } },
    data: { count: { increment: 1 } },
  });
  if (bumped.count > 0) return { allowed: true, retryAfter: 0 };

  // 2) Окно истекло (или строки нет) → новое окно с первой попытки.
  const restarted = await prisma.rateLimit.updateMany({
    where: { key: k, lastRequest: { lte: windowStart } },
    data: { count: 1, lastRequest: BigInt(now) },
  });
  if (restarted.count > 0) return { allowed: true, retryAfter: 0 };

  const existing = await prisma.rateLimit.findUnique({ where: { key: k } });
  if (!existing) {
    try {
      await prisma.rateLimit.create({ data: { id: randomUUID(), key: k, count: 1, lastRequest: BigInt(now) } });
      return { allowed: true, retryAfter: 0 };
    } catch {
      // Параллельный запрос успел создать строку — считаем по ней.
      return consumeRateLimit(scope, key, rule, now);
    }
  }

  // 3) Окно идёт, лимит исчерпан.
  const start = Number(existing.lastRequest);
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((start + rule.window * 1000 - now) / 1000)) };
}

/** Сбрасывает счётчик (например, после успешного входа). */
export async function resetRateLimit(scope: string, key: string): Promise<void> {
  await prisma.rateLimit.deleteMany({ where: { key: rowKey(scope, key) } });
}
