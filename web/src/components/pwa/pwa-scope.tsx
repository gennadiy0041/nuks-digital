import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { pwaMessages, type PwaSection } from "@/lib/offline/messages";

type Messages = Record<string, unknown>;

/** Ветка "a.b.c" из всех сообщений → в тот же путь в into (как в src/i18n/scope.tsx). */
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
 * Как IntlScope (src/i18n/scope.tsx), но добавляет разделы "pwa" — даже пока "pwa" нет в NAMESPACES
 * (тексты читает lib/offline/messages.ts). Вложенный провайдер заменяет внешний: перечислите всё,
 * что нужно клиентским компонентам внутри (например, "common" для кнопки «Закрыть» в диалоге).
 */
export async function PwaScope({
  namespaces = [],
  sections,
  children,
}: {
  namespaces?: string[];
  sections: PwaSection[];
  children: React.ReactNode;
}) {
  const [all, pwa] = await Promise.all([getMessages() as Promise<Messages>, pwaMessages()]);
  const picked: Messages = {};
  for (const ns of namespaces) pickPath(all, ns, picked);
  const own: Messages = {};
  for (const section of sections) own[section] = pwa[section];
  picked.pwa = own;
  return <NextIntlClientProvider messages={picked}>{children}</NextIntlClientProvider>;
}
