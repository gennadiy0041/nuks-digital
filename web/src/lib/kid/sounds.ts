"use client";

import { seedFromString } from "./rng";

/**
 * Мягкие звуки детского режима, синтезированные WebAudio (без файлов и внешних запросов).
 * Тихие синусы с плавной атакой и затуханием. Нет резких и «ошибочных» звуков: даже «попробуем ещё» звучит дружелюбно.
 * Можно выключить (кнопка динамика в углу). Выключение действует только на экран ЭТОГО занятия
 * (setSoundScope(token)): следующий ребёнок на том же планшете начинает со звуком и озвучкой.
 * Тихий режим (чувствительность к звукам в профиле): звоночков нет совсем, остаётся только голос.
 */

const STORAGE_KEY = "nuks-kid-sound";
let ctx: AudioContext | null = null;
let scope = "";
let enabled: boolean | null = null;
let quiet = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

/** Экран какого занятия открыт (токен хэшируется, сам токен не сохраняем). Сбрасывает выключенный звук другого занятия. */
export function setSoundScope(token: string) {
  const next = seedFromString(token).toString(36);
  if (next === scope) return;
  scope = next;
  enabled = null;
  emit();
}

export function isSoundEnabled(): boolean {
  if (enabled === null) {
    try {
      // Хранится «<занятие>:off» — только для выключенного звука и только для одного занятия.
      enabled = typeof window === "undefined" || window.localStorage.getItem(STORAGE_KEY) !== `${scope}:off`;
    } catch {
      enabled = true;
    }
  }
  return enabled;
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  try {
    if (on) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, `${scope}:off`);
  } catch {
    /* ignore */
  }
  emit();
}

/** Подписка на переключение звука (для useSyncExternalStore). */
export function subscribeSound(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Тихий режим: никаких звоночков (голос инструкций остаётся). */
export function setQuietMode(on: boolean) {
  quiet = on;
}

/** Вызывать в обработчике касания («Начать»): браузеры запускают звук только после жеста. */
export function unlockAudio() {
  if (typeof window === "undefined") return;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  try {
    ctx ??= new Ctor();
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, startOffset: number, duration: number, peak = 0.06) {
  if (!ctx || quiet || !isSoundEnabled()) return;
  const t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sounds = {
  /** Касание кнопки. */
  tap() {
    tone(587, 0, 0.12, 0.035);
  },
  /** Станция пройдена: два мягких тона вверх. */
  chime() {
    tone(659, 0, 0.35);
    tone(880, 0.14, 0.45);
  },
  /** Маршрут пройден / награда: мягкое арпеджио. */
  success() {
    tone(523, 0, 0.4, 0.05);
    tone(659, 0.16, 0.4, 0.05);
    tone(784, 0.32, 0.6, 0.05);
  },
  /** Мини-игра: попадание. */
  sparkle() {
    tone(988, 0, 0.22, 0.04);
  },
  /** «Попробуем ещё раз» — нейтральный тёплый тон, не сигнал ошибки. */
  soft() {
    tone(440, 0, 0.3, 0.03);
  },
};
