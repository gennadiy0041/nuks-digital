import "server-only";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { TIME_ZONE } from "@/i18n/config";

/**
 * Тексты области «parent» (messages/<locale>/parent.json): кабинет родителя, вкладка «Семья», приглашения.
 *
 * Пока "parent" не перечислено в NAMESPACES (src/i18n/config.ts), next-intl не загружает этот файл в конфиг запроса —
 * тогда тексты подгружаются здесь (с откатом на ru, как в src/i18n/request.ts). Когда пространство появится в конфиге,
 * используется обычный путь next-intl, и эти обёртки можно заменить на getTranslations / IntlScope.
 */

type Messages = Record<string, unknown>;

function isRecord(v: unknown): v is Messages {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = isRecord(v) && isRecord(b) ? deepMerge(b, v) : v;
  }
  return out;
}

async function loadParentFile(locale: string): Promise<Messages> {
  try {
    return (await import(`../../../messages/${locale}/parent.json`)).default as Messages;
  } catch {
    return {};
  }
}

/** Все сообщения запроса + область "parent" (если конфиг next-intl её ещё не загрузил). */
async function messagesWithParent(): Promise<{ messages: Messages; locale: string }> {
  const [all, locale] = await Promise.all([getMessages() as Promise<Messages>, getLocale()]);
  if (isRecord(all.parent)) return { messages: all, locale };
  const ru = await loadParentFile("ru");
  const local = locale === "ru" ? {} : await loadParentFile(locale);
  return { messages: { ...all, parent: deepMerge(ru, local) }, locale };
}

/** Переводчик области parent (серверные компоненты и Server Actions): getParentT("view") → ключи parent.view.*. */
export interface ParentT {
  (key: string, values?: Record<string, string | number | Date>): string;
  has(key: string): boolean;
}

export async function getParentT(section?: string): Promise<ParentT> {
  const namespace = section ? `parent.${section}` : "parent";
  const all = (await getMessages()) as Messages;
  if (isRecord(all.parent)) return (await getTranslations(namespace)) as unknown as ParentT;
  const { messages, locale } = await messagesWithParent();
  return createTranslator({ locale, messages, namespace, timeZone: TIME_ZONE }) as unknown as ParentT;
}

function pickPath(all: Messages, path: string, into: Messages) {
  const parts = path.split(".");
  let src: unknown = all;
  for (const p of parts) {
    if (!isRecord(src)) return;
    src = src[p];
  }
  if (src === undefined) return;
  let dst = into;
  parts.forEach((p, i) => {
    if (i === parts.length - 1) dst[p] = src;
    else dst = (dst[p] ??= {}) as Messages;
  });
}

/**
 * Как IntlScope (src/i18n/scope.tsx), но гарантирует область "parent". Вложенный провайдер заменяет внешний —
 * перечисляйте всё, что нужно клиентским компонентам внутри (обычно "common" и нужные ветки "parent.*").
 */
export async function ParentIntlScope({ namespaces, children }: { namespaces: string[]; children: React.ReactNode }) {
  const { messages } = await messagesWithParent();
  const picked: Messages = {};
  for (const ns of namespaces) pickPath(messages, ns, picked);
  return <NextIntlClientProvider messages={picked}>{children}</NextIntlClientProvider>;
}
