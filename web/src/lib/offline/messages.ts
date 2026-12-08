import "server-only";
import { createTranslator } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type ruPwa from "../../../messages/ru/pwa.json";

/** Тексты пространства "pwa" (messages/<locale>/pwa.json). */
export type PwaMessages = typeof ruPwa;
export type PwaSection = keyof PwaMessages;

type Messages = Record<string, unknown>;

function isRecord(value: unknown): value is Messages {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = isRecord(v) && isRecord(b) ? deepMerge(b, v) : v;
  }
  return out;
}

async function loadFile(locale: string): Promise<Messages> {
  try {
    return (await import(`../../../messages/${locale}/pwa.json`)).default as Messages;
  } catch {
    return {};
  }
}

/**
 * Тексты "pwa" для текущего языка. Когда "pwa" есть в NAMESPACES (src/i18n/config.ts), они уже лежат
 * в getMessages(); пока нет — читаем файл сами, с откатом на ru (как src/i18n/request.ts).
 */
export async function pwaMessages(): Promise<PwaMessages> {
  const all = (await getMessages()) as Messages;
  if (isRecord(all.pwa)) return all.pwa as PwaMessages;
  const locale = await getLocale();
  const ru = await loadFile("ru");
  return (locale === "ru" ? ru : deepMerge(ru, await loadFile(locale))) as PwaMessages;
}

/** Переводчик раздела "pwa.<section>" для серверных компонентов и метаданных. */
export async function getPwaTranslations<S extends PwaSection>(section: S) {
  const [locale, messages] = await Promise.all([getLocale(), pwaMessages()]);
  return createTranslator<{ pwa: PwaMessages }, `pwa.${S}`>({
    locale,
    messages: { pwa: messages },
    namespace: `pwa.${section}`,
  });
}
