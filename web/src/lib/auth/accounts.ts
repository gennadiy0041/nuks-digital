import "server-only";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { DEFAULT_SETTINGS, DEMO_SPECIALIST } from "@nuks/engine";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { clientIp } from "@/lib/auth/client-ip";
import { prisma } from "@/lib/db";
import { seedDemoOrganization } from "@/lib/demo-seed";

/** Демо-песочница живёт сутки, потом удаляется целиком (организация, дети, занятия, пользователь). */
export const DEMO_TTL_HOURS = 24;
/** Не больше N демо-входов в час с одного адреса. */
export const DEMO_MAX_PER_HOUR = 15;
/**
 * Общий потолок демо-входов в час со всех адресов: каждая песочница — три ребёнка с историей занятий,
 * и база не должна заполняться ими быстрее, чем их удаляет суточная очистка (даже если адреса подменяют).
 */
export const DEMO_GLOBAL_MAX_PER_HOUR = 120;

export class DemoRateLimitError extends Error {
  constructor(message = "Слишком много демо-входов с этого адреса. Попробуйте через час.") {
    super(message);
  }
}

/** Общий потолок демо-входов исчерпан (наследует DemoRateLimitError: для посетителя — «попробуйте через час»). */
export class DemoCapacityError extends DemoRateLimitError {
  constructor() {
    super("Слишком много демо-входов за последний час. Попробуйте позже.");
  }
}

function slugify(value: string): string {
  const map: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
    н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ъ: "",
    ы: "y", ь: "", э: "e", ю: "yu", я: "ya", ә: "a", ғ: "g", қ: "q", ң: "n", ө: "o", ұ: "u", ү: "u", һ: "h", і: "i",
  };
  return (
    value
      .toLowerCase()
      .split("")
      .map((ch) => map[ch] ?? ch)
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "org"
  );
}

/** Случайный 4-значный код выхода из детского режима (без очевидных «1234», «0000» и т. п.). */
function randomExitPin(): string {
  const weak = new Set(["1234", "0000", "1111", "4321", "1212", "2580"]);
  let pin = "1234";
  while (weak.has(pin)) pin = String(randomInt(0, 10_000)).padStart(4, "0");
  return pin;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  kind: "center" | "private";
  orgName?: string;
  city?: string;
  title?: string;
}

/**
 * Регистрация специалиста или центра: пользователь + организация (он руководитель) + активная организация в сессии.
 * Ставит cookie сессии (nextCookies). Бросает APIError Better Auth, если email занят или пароль слабый.
 */
export async function registerAccount(input: RegisterInput) {
  const h = await headers();
  const res = await auth.api.signUpEmail({
    body: { name: input.name, email: input.email, password: input.password },
    headers: h,
  });

  const organizationId = randomUUID();
  const orgName =
    input.kind === "private" ? `${input.name} — частная практика` : input.orgName?.trim() || `Центр ${input.name}`;

  try {
    await prisma.$transaction([
      prisma.organization.create({
        data: {
          id: organizationId,
          name: orgName,
          slug: `${slugify(orgName)}-${organizationId.slice(0, 6)}`,
          kind: input.kind,
          city: input.city?.trim() || null,
        },
      }),
      prisma.member.create({
        data: {
          id: randomUUID(),
          organizationId,
          userId: res.user.id,
          role: "owner",
          title: input.title?.trim() || null,
        },
      }),
      prisma.auditLog.create({ data: { organizationId, actorId: res.user.id, action: "account.register" } }),
      // Код выхода из детского режима — случайный, а не общий «1234» (его видно в панели «Экран для ребёнка» и в Настройках).
      prisma.specialistSettings.create({
        data: {
          userId: res.user.id,
          organizationId,
          weights: { ...DEFAULT_SETTINGS.weights },
          target: DEFAULT_SETTINGS.target,
          sessionMin: DEFAULT_SETTINGS.sessionMin,
          gamification: DEFAULT_SETTINGS.gamification,
          showScores: DEFAULT_SETTINGS.showScores,
          kidExitPin: randomExitPin(),
        },
      }),
    ]);
  } catch (e) {
    // Без организации аккаунт бесполезен (и email уже занят) — откатываем пользователя целиком.
    await prisma.user.delete({ where: { id: res.user.id } }).catch(() => {});
    throw e;
  }

  if (res.token) {
    await prisma.session.updateMany({ where: { token: res.token }, data: { activeOrganizationId: organizationId } });
  }
  return { userId: res.user.id, organizationId };
}

/** Удаляет просроченные демо-песочницы. Вызывается при каждом демо-входе (и может вызываться по расписанию). */
export async function cleanupExpiredDemos(now = new Date()) {
  const expired = await prisma.organization.findMany({
    where: { isDemo: true, demoExpiresAt: { lt: now } },
    select: { id: true },
  });
  if (expired.length > 0) {
    await prisma.organization.deleteMany({ where: { id: { in: expired.map((o) => o.id) } } });
  }
  const userCutoff = new Date(now.getTime() - (DEMO_TTL_HOURS + 1) * 3_600_000);
  await prisma.user.deleteMany({ where: { isDemo: true, createdAt: { lt: userCutoff } } });
  await prisma.demoLogin.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 48 * 3_600_000) } } });
  // docs/PRIVACY.md: IP-адреса не храним. Новые сессии пишутся без адреса и User-Agent (lib/auth/index.ts);
  // здесь — просроченные сессии и то, что успело сохраниться в старых строках, а также счётчики старше самого
  // длинного окна (1 ч), включая прежние ключи Better Auth вида «адрес|путь».
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.session.updateMany({
    where: { OR: [{ ipAddress: { not: null } }, { userAgent: { not: null } }] },
    data: { ipAddress: null, userAgent: null },
  });
  await prisma.rateLimit.deleteMany({ where: { lastRequest: { lt: BigInt(now.getTime() - 3_600_000) } } });
  return { organizations: expired.length };
}

/**
 * Демо в один клик: свежая песочница «Демо-центр развития, г. Кокшетау» с Амиром, Алиной и Даниялом.
 * Каждый посетитель получает свою копию, поэтому члены жюри не мешают друг другу.
 */
export async function createDemoAccount() {
  const h = await headers();
  const ipHash = createHash("sha256")
    .update(`${clientIp(h)}:${process.env.BETTER_AUTH_SECRET ?? ""}`)
    .digest("hex")
    .slice(0, 32);

  const hourAgo = new Date(Date.now() - 3_600_000);
  const [recent, recentAll] = await Promise.all([
    prisma.demoLogin.count({ where: { ipHash, createdAt: { gte: hourAgo } } }),
    prisma.demoLogin.count({ where: { createdAt: { gte: hourAgo } } }),
  ]);
  if (recent >= DEMO_MAX_PER_HOUR) throw new DemoRateLimitError();
  if (recentAll >= DEMO_GLOBAL_MAX_PER_HOUR) throw new DemoCapacityError();

  await cleanupExpiredDemos();

  const id = randomBytes(6).toString("hex");
  const res = await auth.api.signUpEmail({
    body: {
      name: DEMO_SPECIALIST.name,
      email: `demo-${id}@demo.example.com`,
      password: randomBytes(18).toString("base64url"),
    },
    headers: h,
  });

  const now = new Date();
  const organizationId = randomUUID();
  const memberId = randomUUID();

  await prisma.$transaction([
    prisma.user.update({ where: { id: res.user.id }, data: { isDemo: true } }),
    prisma.organization.create({
      data: {
        id: organizationId,
        name: DEMO_SPECIALIST.center,
        slug: `demo-${id}`,
        kind: "center",
        city: "Кокшетау",
        isDemo: true,
        demoExpiresAt: new Date(now.getTime() + DEMO_TTL_HOURS * 3_600_000),
      },
    }),
    prisma.member.create({
      data: {
        id: memberId,
        organizationId,
        userId: res.user.id,
        role: "owner",
        title: DEMO_SPECIALIST.title,
      },
    }),
    prisma.demoLogin.create({ data: { ipHash } }),
  ]);

  if (res.token) {
    await prisma.session.updateMany({ where: { token: res.token }, data: { activeOrganizationId: organizationId } });
  }

  await seedDemoOrganization(prisma, { organizationId, memberId, userId: res.user.id, now });
  await prisma.auditLog.create({ data: { organizationId, actorId: res.user.id, action: "demo.create" } });
  return { userId: res.user.id, organizationId };
}
