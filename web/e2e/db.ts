import { createRequire } from "node:module";
import { E2E_USER_EMAIL_LIKE, e2eDatabaseUrl } from "./env";

/**
 * Уборка за тестами прямо в базе e2e: удалить пользователей, которых тесты создали сами (родители и специалисты
 * по приглашениям, адреса e2e-…@example.test). Сессии, аккаунты, участие в центре и связь законного представителя
 * удаляются каскадом; дети и их история принадлежат центрам из сида и не трогаются.
 * Только для базы e2e (nuks_e2e локально, сервис postgres в CI) — других адресов здесь нет.
 */

interface PgClient {
  connect(): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<{ rowCount: number | null }>;
  end(): Promise<void>;
}

// pg без своих типов (а @types/pg в web не установлен) — берём через require с минимальным интерфейсом.
const require = createRequire(import.meta.url);
const { Client } = require("pg") as { Client: new (config: { connectionString: string }) => PgClient };

async function withDb<T>(fn: (db: PgClient) => Promise<T>): Promise<T> {
  const db = new Client({ connectionString: e2eDatabaseUrl() });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

/** Удалить созданных тестом пользователей (только адреса e2e-…@example.test). Возвращает число удалённых. */
export async function deleteTestUsers(emails: string[]): Promise<number> {
  const list = emails.filter(Boolean).map((e) => e.toLowerCase());
  if (list.length === 0) return 0;
  return withDb(async (db) => {
    const res = await db.query(`DELETE FROM "user" WHERE email = ANY($1::text[]) AND email LIKE $2`, [list, E2E_USER_EMAIL_LIKE]);
    return res.rowCount ?? 0;
  });
}

/** Перед прогоном: удалить пользователей, оставшихся от прерванных прогонов. */
export async function purgeTestUsers(): Promise<number> {
  return withDb(async (db) => {
    const res = await db.query(`DELETE FROM "user" WHERE email LIKE $1`, [E2E_USER_EMAIL_LIKE]);
    return res.rowCount ?? 0;
  });
}
