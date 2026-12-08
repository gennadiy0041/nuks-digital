"use client";

/**
 * Установка экрана ребёнка на главный экран: событие beforeinstallprompt (Chrome, Edge, Android) и признак
 * «уже запущено как приложение». В Safari (iPad, iPhone) такого события нет — там только инструкция
 * «Поделиться → На экран „Домой“».
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type DevicePlatform = "ios" | "android" | "desktop";

let deferred: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

// Событие может прийти раньше, чем смонтируется подсказка, — слушаем с загрузки модуля.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Без автоматической плашки браузера: на экране ребёнка установку предлагает взрослому наша подсказка.
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
  });
}

const DISPLAY_QUERIES = ["(display-mode: fullscreen)", "(display-mode: standalone)", "(display-mode: minimal-ui)"];

export function subscribeInstall(fn: () => void) {
  listeners.add(fn);
  const queries = DISPLAY_QUERIES.map((q) => window.matchMedia(q));
  queries.forEach((mq) => mq.addEventListener("change", fn));
  return () => {
    listeners.delete(fn);
    queries.forEach((mq) => mq.removeEventListener("change", fn));
  };
}

/** Можно показать системный диалог установки (Chrome, Edge, Android). */
export function canPromptInstall(): boolean {
  return deferred !== null;
}

/** Страница открыта как установленное приложение (значок на главном экране). */
export function isInstalledApp(): boolean {
  if (installedNow) return true;
  if (DISPLAY_QUERIES.some((q) => window.matchMedia(q).matches)) {
    // Полноэкранный режим из самой страницы (requestFullscreen) — это ещё не приложение.
    return !document.fullscreenElement;
  }
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Системный диалог установки. true — взрослый согласился. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  emit();
  await event.prompt();
  const choice = await event.userChoice;
  return choice.outcome === "accepted";
}

export function devicePlatform(): DevicePlatform {
  const ua = navigator.userAgent;
  // iPadOS 13+ представляется «Macintosh», но у него сенсорный экран.
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}
