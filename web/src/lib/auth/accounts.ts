import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { DEMO_SPECIALIST } from "@nuks/engine";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { seedDemoOrganization } from "@/lib/demo-seed";

/** Демо-песочница живёт сутки, потом удаляется целиком (организация, дети, занятия, пользователь). */
export const DEMO_TTL_HOURS = 24;
/** Не больше N демо-входов в час с одного адреса. */
export const DEMO_MAX_PER_HOUR = 15;

export class DemoRateLimitError extends Error {
  constructor() {
    super("Слишком много демо-входов с этого адреса. Попробуйте через час.");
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

function clientIp(h: Headers): string {
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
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

  const recent = await prisma.demoLogin.count({
    where: { ipHash, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
  });
  if (recent >= DEMO_MAX_PER_HOUR) throw new DemoRateLimitError();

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
