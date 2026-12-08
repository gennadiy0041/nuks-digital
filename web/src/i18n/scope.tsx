import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

type Messages = Record<string, unknown>;

function pickPath(all: Messages, path: string, into: Messages) {
  const parts = path.split(".");
  let src: unknown = all;
  for (const p of parts) {
    if (!src || typeof src !== "object") return;
    src = (src as Messages)[p];
  }
  if (src === undefined) return;
  let dst = into;
  parts.forEach((p, i) => {
    if (i === parts.length - 1) dst[p] = src;
    else dst = (dst[p] ??= {}) as Messages;
  });
}

/**
 * Передаёт в браузер только нужные области текстов (без этого каждая страница несла бы все ~100 КБ JSON).
 * Пути — пространства имён или их ветки: "common", "kid", "marketing.tour".
 * Вложенный провайдер заменяет внешний, поэтому перечисляйте всё, что нужно клиентским компонентам области.
 */
export async function IntlScope({ namespaces, children }: { namespaces: string[]; children: React.ReactNode }) {
  const all = (await getMessages()) as Messages;
  const picked: Messages = {};
  for (const ns of namespaces) pickPath(all, ns, picked);
  return <NextIntlClientProvider messages={picked}>{children}</NextIntlClientProvider>;
}
