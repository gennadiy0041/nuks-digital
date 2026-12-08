import { createTranslator } from "next-intl";
import { TIME_ZONE, type Locale } from "@/i18n/config";
import ruPdf from "../../../messages/ru/pdf.json";

/**
 * Тексты PDF-отчёта (пространство "pdf", messages/<locale>/pdf.json) — тем же next-intl (ICU, плюрали), что и интерфейс.
 * Свой загрузчик, а не getTranslations: документ собирается и вне запроса страницы (route handler, скрипты проверки),
 * а пространство "pdf" может ещё не быть в NAMESPACES (src/i18n/config.ts). Недостающие в kk/en ключи — из ru.
 */
type Messages = { [key: string]: Messages | string };

export type PdfTranslate = (key: string, values?: Record<string, string | number>) => string;

function deepMerge(base: Messages, over: Messages): Messages {
  const out: Messages = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = typeof v === "object" && typeof b === "object" ? deepMerge(b, v) : v;
  }
  return out;
}

const cache = new Map<Locale, Messages>([["ru", ruPdf as Messages]]);

export async function loadPdfMessages(locale: Locale): Promise<Messages> {
  const hit = cache.get(locale);
  if (hit) return hit;
  let local: Messages = {};
  try {
    local = ((await import(`../../../messages/${locale}/pdf.json`)) as { default: Messages }).default;
  } catch {
    // перевода ещё нет — остаётся русский
  }
  const merged = deepMerge(ruPdf as Messages, local);
  cache.set(locale, merged);
  return merged;
}

/** Переводчик пространства "pdf". Ошибка в ключе не роняет документ: вместо текста будет путь ключа. */
export async function pdfTranslator(locale: Locale): Promise<PdfTranslate> {
  const messages = await loadPdfMessages(locale);
  const t = createTranslator({
    locale,
    timeZone: TIME_ZONE,
    messages: { pdf: messages },
    namespace: "pdf",
    onError: (error) => console.error("[pdf] i18n:", error.message),
    getMessageFallback: ({ namespace, key }) => [namespace, key].filter(Boolean).join("."),
  });
  return (key, values) => (t as unknown as (k: string, v?: Record<string, string | number>) => string)(key, values);
}
