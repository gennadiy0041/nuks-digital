import "server-only";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { getLocale, getMessages, getTimeZone, getTranslations } from "next-intl/server";
import ruTeam from "../../../messages/ru/team.json";

type Messages = Record<string, unknown>;

/** Переводчик раздела «Команда» в минимальном виде (серверный getTranslations и createTranslator совместимы). */
export interface TeamT {
  (key: string, values?: Record<string, string | number | Date>): string;
  rich(key: string, values?: Record<string, unknown>): React.ReactNode;
  raw(key: string): unknown;
  has(key: string): boolean;
}

/**
 * Тексты раздела руководителя, админки и приглашений — пространство "team" (messages/<locale>/team.json).
 * Пока "team" не зарегистрировано в i18n/config.ts (NAMESPACES), next-intl его не загружает — тогда берём ru-файл
 * напрямую. После регистрации работает обычный путь next-intl (kk/en с откатом на ru), а запасной ветки не будет.
 */
async function teamMessages(): Promise<Messages> {
  const all = (await getMessages()) as Messages;
  return (all.team as Messages | undefined) ?? (ruTeam as Messages);
}

export async function getTeamT(sub?: string): Promise<TeamT> {
  const namespace = sub ? `team.${sub}` : "team";
  const all = (await getMessages()) as Messages;
  if (all.team) return (await getTranslations(namespace)) as unknown as TeamT;
  const [locale, timeZone] = await Promise.all([getLocale(), getTimeZone()]);
  // Пространство задаётся строкой (типы сообщений в проекте не объявлены) — отсюда приведение.
  return createTranslator({ locale, timeZone, messages: { team: ruTeam as Messages }, namespace: namespace as never }) as unknown as TeamT;
}

/** Ветки team.json, нужные клиентским компонентам каждой области (в браузер уходят только они). */
export const TEAM_CLIENT_BRANCHES = {
  cabinet: ["nav", "roles", "roleTitles", "roleHints", "common", "members", "invite", "pending", "transfer", "exercises", "tariff"],
  admin: ["common", "admin"],
  join: ["common", "join"],
} as const satisfies Record<string, readonly string[]>;

/**
 * Тексты для клиентских компонентов раздела: "common" и выбранные ветки "team". Вложенный провайдер заменяет внешний,
 * поэтому клиентские компоненты внутри используют только их.
 */
export async function TeamIntlScope({ branches, children }: { branches: readonly string[]; children: React.ReactNode }) {
  const all = (await getMessages()) as Messages;
  const team = await teamMessages();
  const picked: Messages = {};
  for (const b of branches) if (team[b] !== undefined) picked[b] = team[b];
  return <NextIntlClientProvider messages={{ common: all.common ?? {}, team: picked }}>{children}</NextIntlClientProvider>;
}
