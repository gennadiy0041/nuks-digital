"use client";

import { Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/** Имена кэшей и метка времени — как в public/sw.js. */
const PAGES_CACHE = "nuks-pages-v1";
const STATE_CACHE = "nuks-state-v1";
const STAMP = "x-nuks-sw-at";
const MAX_AGE_MS = 12 * 3_600_000;

interface Recent {
  token: string;
  name: string;
}

/**
 * Последнее незаконченное занятие, открытое на этом планшете за 12 часов (страница экрана и её состояние
 * лежат в кэше service worker). Завершённые занятия и занятия без сохранённого состояния не предлагаем.
 */
async function findRecentLesson(): Promise<Recent | null> {
  if (typeof caches === "undefined") return null;
  const pages = await caches.open(PAGES_CACHE);
  const states = await caches.open(STATE_CACHE);
  let best: (Recent & { at: number }) | null = null;
  for (const request of await pages.keys()) {
    const token = /^\/kid\/([A-Za-z0-9_-]+)$/.exec(new URL(request.url).pathname)?.[1];
    if (!token) continue;
    const page = await pages.match(request);
    const at = Number(page?.headers.get(STAMP));
    if (!at || Date.now() - at > MAX_AGE_MS || (best && best.at >= at)) continue;
    const saved = await states.match(`${window.location.origin}/api/kid/${token}/state`);
    const body = (await saved?.json().catch(() => null)) as
      | { state?: { lessonStatus?: string; childName?: string; allDone?: boolean } }
      | null;
    const state = body?.state;
    if (!state?.childName || state.lessonStatus === "completed" || state.allDone) continue;
    best = { token, name: state.childName, at };
  }
  return best ? { token: best.token, name: best.name } : null;
}

/**
 * Для взрослого на экране подключения: «Вернуться к занятию». Установленное приложение после перезапуска
 * открывается с /kid, а занятие могло прерваться (планшет закрыл приложение, пропала связь) — новый код без
 * интернета не получить, а сам экран занятия и неотправленные отметки уже лежат на планшете.
 */
export function KidResumeLesson() {
  const t = useTranslations("pwa.resume");
  const [recent, setRecent] = useState<Recent | null>(null);

  useEffect(() => {
    let cancelled = false;
    findRecentLesson()
      .then((found) => {
        if (!cancelled) setRecent(found);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (!recent) return null;
  // Обычная ссылка, не next/link: полный переход, чтобы страницу экрана отдал service worker из кэша.
  return (
    <a
      href={`/kid/${encodeURIComponent(recent.token)}`}
      data-testid="kid-resume"
      aria-label={t("label", { name: recent.name })}
      title={t("label", { name: recent.name })}
      className="absolute top-[max(env(safe-area-inset-top),12px)] left-[max(env(safe-area-inset-left),12px)] z-20 inline-flex min-h-11 min-w-11 max-w-[calc(50vw-24px)] items-center justify-center gap-2 rounded-full bg-[#a8533a] px-4 text-sm font-semibold text-[#fff8f0] shadow-sm transition-colors hover:bg-[#954a33] max-[559px]:px-0 [@media(max-height:560px)]:px-0"
    >
      <Undo2 className="size-5 shrink-0" aria-hidden />
      {/* На телефоне — только значок (подпись налезала бы на медвежонка); имя — в aria-label. */}
      <span className="truncate max-[559px]:sr-only [@media(max-height:560px)]:sr-only">
        {t("button", { name: recent.name })}
      </span>
    </a>
  );
}
