"use client";

import { NextIntlClientProvider, useLocale, useMessages, useTimeZone } from "next-intl";
import ru from "../../../messages/ru/pwa.json";

type Messages = Record<string, unknown>;

function isRecord(value: unknown): value is Messages {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * Тексты «нет связи» экрана занятия (pwa.runner). Кабинет передаёт клиенту только свои пространства
 * (IntlScope в src/app/app/layout.tsx); пока там нет "pwa.runner", берём русский текст из messages/ru/pwa.json.
 * Когда "pwa.runner" появится в IntlScope кабинета, компонент ничего не делает (и его можно убрать).
 */
export function PwaRunnerMessages({ children }: { children: React.ReactNode }) {
  const messages = useMessages() as Messages;
  const locale = useLocale();
  const timeZone = useTimeZone();
  const scoped = isRecord(messages.pwa) ? messages.pwa : null;
  if (scoped && isRecord(scoped.runner)) return children;
  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone={timeZone}
      messages={{ ...messages, pwa: { ...(scoped ?? {}), runner: ru.runner } }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
