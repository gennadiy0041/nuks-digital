"use client";

/**
 * Возможности устройства для детского режима. Всё необязательно и молча пропускается, если браузер не умеет:
 * iPad не прячет кнопку закрытия полноэкранного режима, у iPhone полноэкранного режима для страниц нет.
 */

type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

/** Вызывать синхронно в обработчике касания (нужен жест пользователя). */
export function enterFullscreen() {
  if (typeof document === "undefined") return;
  const doc = document as FullscreenDocument;
  if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
  const el = document.documentElement as FullscreenElement;
  try {
    if (el.requestFullscreen) {
      void el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      void Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
    }
  } catch {
    /* не поддерживается */
  }
}

export async function exitFullscreen() {
  if (typeof document === "undefined") return;
  const doc = document as FullscreenDocument;
  try {
    if (doc.fullscreenElement && doc.exitFullscreen) await doc.exitFullscreen();
    else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
  } catch {
    /* ignore */
  }
}

/** Экран не гаснет во время занятия. Повторно берётся при возвращении на вкладку. */
export function createWakeLock() {
  let sentinel: WakeLockSentinel | null = null;
  let wanted = false;

  async function acquire() {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    if (document.visibilityState !== "visible") return;
    try {
      sentinel = await navigator.wakeLock.request("screen");
      sentinel.addEventListener?.("release", () => {
        sentinel = null;
      });
    } catch {
      sentinel = null;
    }
  }

  function onVisibility() {
    if (wanted && document.visibilityState === "visible" && !sentinel) void acquire();
  }

  return {
    request() {
      if (wanted) return;
      wanted = true;
      document.addEventListener("visibilitychange", onVisibility);
      void acquire();
    },
    release() {
      wanted = false;
      document.removeEventListener("visibilitychange", onVisibility);
      const s = sentinel;
      sentinel = null;
      void s?.release().catch(() => {});
    },
  };
}
