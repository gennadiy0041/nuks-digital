/**
 * Сид для локальной разработки и e2e: постоянный демо-специалист с демо-центром.
 * Вход: demo@nuks.local / demo-password-2026 (только локально; на сервере демо создаётся кнопкой «Попробовать демо»).
 * Запуск: pnpm --filter web db:seed
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { DEMO_SPECIALIST } from "@nuks/engine";
import { createPrismaClient } from "../src/lib/db-client";
import { seedDemoOrganization } from "../src/lib/demo-seed";

const PASSWORD = "demo-password-2026";
/** demo@ — для ручной проверки; qa-1…qa-4@ — отдельные центры для параллельных проверок (агенты, e2e). */
const ACCOUNTS = ["demo", "qa-1", "qa-2", "qa-3", "qa-4"].map((name) => ({ name, email: `${name}@nuks.local` }));

async function seedAccount(db: ReturnType<typeof createPrismaClient>, email: string, slug: string) {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    // Пересоздаём организацию целиком (каскадом удалятся дети и занятия)
    const memberships = await db.member.findMany({ where: { userId: existing.id } });
    await db.organization.deleteMany({ where: { id: { in: memberships.map((m) => m.organizationId) } } });
    await db.user.delete({ where: { id: existing.id } });
  }

  const userId = randomUUID();
  const organizationId = randomUUID();
  const memberId = randomUUID();
  const passwordHash = await hash(PASSWORD, { memoryCost: 19_456, timeCost: 2, parallelism: 1, algorithm: 2 });

  await db.user.create({
    data: {
      id: userId,
      name: DEMO_SPECIALIST.name,
      email,
      emailVerified: true,
      accounts: {
        create: { id: randomUUID(), accountId: userId, providerId: "credential", password: passwordHash },
      },
    },
  });
  await db.organization.create({
    data: {
      id: organizationId,
      name: DEMO_SPECIALIST.center,
      slug,
      kind: "center",
      city: "Кокшетау",
      isDemo: false,
      members: {
        create: { id: memberId, userId, role: "owner", title: DEMO_SPECIALIST.title },
      },
    },
  });
  await seedDemoOrganization(db, { organizationId, memberId, userId, now: new Date() });
}

async function main() {
  const db = createPrismaClient();
  try {
    for (const a of ACCOUNTS) {
      await seedAccount(db, a.email, `local-${a.name}`);
      console.log(`Seeded ${a.email} / ${PASSWORD} with 3 demo children`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
