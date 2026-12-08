"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Регистрация service worker (public/sw.js) — на экранах ребёнка (/kid) и на экране занятия специалиста.
 *
 * В сборке для продакшна регистрируется всегда. В `next dev` — только по флагу NEXT_PUBLIC_PWA_DEV:
 *   "1"    — SW в режиме разработки (/sw.js?dev=1: сначала сеть, кэш — запасной вариант без связи);
 *   "prod" — те же стратегии, что в продакшне (проверить кэш-first и stale-while-revalidate локально).
 * Без флага в разработке ранее установленный SW снимается, чтобы после правок кода не видеть старые файлы.
 *
 * `warm`: страница загрузилась раньше, чем SW начал её обслуживать, поэтому отдаём SW список уже загруженных
 * файлов и адрес страницы. Он сложит в кэш статику и картинки, а страницы — только экраны ребёнка (/kid…),
 * не кабинет. Повторяется при переходе /kid → /kid/<токен> (это переход внутри приложения, SW его не видит).
 * `urls` — что ещё понадобится без связи (например, картинки зверушек всех станций занятия).
 */

const SCRIPT = "/sw.js";

function scriptUrl(): string | null {
  if (process.env.NODE_ENV === "production") return SCRIPT;
  const flag = process.env.NEXT_PUBLIC_PWA_DEV;
  if (flag === "1") return `${SCRIPT}?dev=1`;
  if (flag === "prod") return SCRIPT;
  return null;
}

/** Формат видео, который проигрывает устройство (тот же выбор, что у <video> с <source webm> и <source mp4>). */
function videoFormat(): "webm" | "mp4" {
  try {
    return document.createElement("video").canPlayType("video/webm") ? "webm" : "mp4";
  } catch {
    return "mp4";
  }
}

function loadedUrls(): string[] {
  const urls = new Set<string>([window.location.href]);
  for (const entry of performance.getEntriesByType("resource")) urls.add(entry.name);
  document.querySelectorAll("img").forEach((img) => {
    if (img.currentSrc) urls.add(img.currentSrc);
  });
  document.querySelectorAll("video").forEach((video) => {
    if (video.currentSrc) urls.add(video.currentSrc);
    if (video.poster) urls.add(video.poster);
  });
  const origin = window.location.origin;
  return [...urls].filter((u) => u.startsWith(`${origin}/`)).slice(0, 200);
}

async function unregisterOwn() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) =>
        [r.active, r.waiting, r.installing].some((w) => w && new URL(w.scriptURL).pathname === SCRIPT),
      )
      .map((r) => r.unregister()),
  );
}

export function RegisterServiceWorker({ warm = false, urls }: { warm?: boolean; urls?: readonly string[] }) {
  const pathname = usePathname();
  // Строка вместо массива: новый массив с теми же адресами не перезапускает регистрацию.
  const extra = urls?.join(" ") ?? "";

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    const url = scriptUrl();
    if (url === null) {
      void unregisterOwn().catch(() => undefined);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        await navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" });
        const registration = await navigator.serviceWorker.ready;
        const worker = registration.active;
        if (cancelled || !worker) return;
        worker.postMessage({ type: "NUKS_PREFS", video: videoFormat() });
        const list = [...(warm ? loadedUrls() : []), ...(extra ? extra.split(" ") : [])];
        if (list.length > 0) worker.postMessage({ type: "NUKS_CACHE_URLS", urls: list });
      } catch {
        // SW недоступен (приватный режим, запрет браузера) — всё работает как обычный сайт.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [warm, extra, pathname]);

  return null;
}
