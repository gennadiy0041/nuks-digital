import "server-only";
import { createHash } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { organization } from "better-auth/plugins";
import { IP_ADDRESS_OPTIONS } from "@/lib/auth/client-ip";
import { prisma } from "@/lib/db";
import { consumeRateLimit, emailKey, isRateLimited, RATE_RULES, resetRateLimit } from "@/lib/dal/pilot";

/** argon2id, базовые параметры OWASP (19 MiB, t=2, p=1). `algorithm: 2` — это Argon2id (const enum нельзя при isolatedModules). */
const ARGON2 = { memoryCost: 19_456, timeCost: 2, parallelism: 1, algorithm: 2 } as const;

const baseURL = process.env.BETTER_AUTH_URL || "http://localhost:3000";

/**
 * Эндпоинты Better Auth, открытые по HTTP (/api/auth/*). Интерфейс работает через Server Actions и серверные компоненты:
 * они вызывают auth.api.* напрямую (без request), и это правило их не касается.
 * По HTTP остаются вход по паролю (e2e и API-клиенты; лимит неудачных попыток на аккаунт — общий с формой входа) и выход.
 * Остальное — 404: регистрация в обход формы и согласия; эндпоинты плагина organization (удаление центра вместе
 * с детьми и журналом, приглашения и роли — мимо журнала действий); /get-session и /list-sessions (отдают токен сессии).
 */
const HTTP_PATHS: ReadonlySet<string> = new Set(["/sign-in/email", "/sign-out", "/ok", "/error"]);

/** Ключ счётчика неудачных входов в аккаунт — тот же, что у формы входа (login/actions.ts). */
function signInAccountKey(body: unknown): string | null {
  const email = (body as { email?: unknown } | null | undefined)?.email;
  return typeof email === "string" && email.trim() ? emailKey(email) : null;
}

/** Самое длинное окно лимитов в таблице rateLimit — 1 ч (демо-вход, заявки, регистрация). */
const RATE_LIMIT_MAX_AGE_MS = 3_600_000;
const RATE_LIMIT_PRUNE_EVERY_MS = 10 * 60_000;
let lastRateLimitPrune = 0;

/**
 * Счётчики Better Auth в общей таблице rateLimit, но ключ «адрес|путь» хранится только хэшем с секретом:
 * IP-адресов в базе нет (docs/PRIVACY.md). Раз в 10 минут удаляются счётчики старше часа — раньше их чистил
 * встроенный счётчик Better Auth, на него же рассчитывают lib/dal/pilot.ts и lib/dal/kid.ts.
 */
const hashedRateLimitStorage = {
  async consume(key: string, rule: { window: number; max: number }) {
    const now = Date.now();
    if (now - lastRateLimitPrune > RATE_LIMIT_PRUNE_EVERY_MS) {
      lastRateLimitPrune = now;
      void prisma.rateLimit
        .deleteMany({ where: { lastRequest: { lt: BigInt(now - RATE_LIMIT_MAX_AGE_MS) } } })
        .catch((e) => console.error("auth: rate limit prune failed", e));
    }
    const hashed = createHash("sha256")
      .update(`ba:${key}:${process.env.BETTER_AUTH_SECRET ?? ""}`)
      .digest("hex")
      .slice(0, 32);
    const res = await consumeRateLimit("auth", hashed, rule, now);
    return { allowed: res.allowed, retryAfter: res.allowed ? null : res.retryAfter };
  },
};

export const auth = betterAuth({
  appName: "NUKS Digital",
  baseURL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [baseURL],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    password: {
      hash: (password) => hash(password, ARGON2),
      verify: ({ hash: hashed, password }) => verify(hashed, password),
    },
  },
  user: {
    additionalFields: {
      locale: { type: "string", defaultValue: "ru", input: false },
      isDemo: { type: "boolean", defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    // По умолчанию включено только в production. Счётчики в БД — общие для всех инстансов.
    customStorage: hashedRateLimitStorage,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      // По HTTP регистрация закрыта (HTTP_PATHS); правило оставлено на случай, если её откроют.
      "/sign-up/email": { window: 3600, max: 10 },
    },
  },
  advanced: {
    ipAddress: IP_ADDRESS_OPTIONS,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!ctx.request) return; // auth.api.* из кода приложения
      if (!HTTP_PATHS.has(ctx.path)) throw new APIError("NOT_FOUND");
      if (ctx.path === "/sign-in/email") {
        const key = signInAccountKey(ctx.body);
        if (key && !(await isRateLimited("login-email", key, RATE_RULES.loginEmail)).allowed) {
          throw new APIError("TOO_MANY_REQUESTS", { message: "Too many failed sign-in attempts. Try again later." });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (!ctx.request || ctx.path !== "/sign-in/email") return;
      const key = signInAccountKey(ctx.body);
      if (!key) return;
      const returned = ctx.context.returned;
      if (!isAPIError(returned)) await resetRateLimit("login-email", key);
      // 401 — неверный email или пароль; отказы проверки Origin (403) и формата (400) пароль не проверяли
      else if (returned.statusCode === 401) await consumeRateLimit("login-email", key, RATE_RULES.loginEmail);
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // Активная организация — первая по времени вступления. Для новых аккаунтов её проставляет регистрация.
        // IP-адрес и User-Agent в сессии не храним (docs/PRIVACY.md: «IP-адреса не храним»).
        before: async (session) => {
          const member = await prisma.member.findFirst({
            where: { userId: session.userId },
            orderBy: { createdAt: "asc" },
            select: { organizationId: true },
          });
          return {
            data: { ...session, ipAddress: null, userAgent: null, activeOrganizationId: member?.organizationId ?? null },
          };
        },
      },
    },
  },
  plugins: [
    // Центры создаёт только регистрация (lib/auth/accounts.ts); удаления центра через Better Auth нет.
    organization({ allowUserToCreateOrganization: false, disableOrganizationDeletion: true }),
    // nextCookies — последним: позволяет auth.api.* в Server Actions ставить cookie сессии.
    nextCookies(),
  ],
});

export type Auth = typeof auth;
