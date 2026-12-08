"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isSoundEnabled, subscribeSound } from "./sounds";
import { POLL } from "./rules";
import type { KidEvent, KidState } from "./types";

export interface SendResult {
  ok: boolean;
  stars?: number | null;
  error?: string;
}

/**
 * Связь детского экрана с занятием: опрос состояния каждые ~1,5 с (пауза, пока вкладка скрыта,
 * при ошибках — растущая пауза до 15 с), отправка событий с повтором при обрыве связи.
 * Ответ опроса, начатого до события, отбрасывается — экран не «прыгает» назад.
 */
export function useKidConnection(token: string, initial: KidState | null, opts: { hello?: boolean } = {}) {
  const hello = opts.hello !== false;
  const [state, setState] = useState<KidState | null>(initial);
  const [gone, setGone] = useState(initial === null);
  const epoch = useRef(0);
  const lastJson = useRef(initial ? JSON.stringify(initial) : "");

  const apply = useCallback((next: KidState) => {
    const json = JSON.stringify(next);
    if (json === lastJson.current) return;
    lastJson.current = json;
    setState(next);
  }, []);

  // Занятие завершено и награды получены — опрашивать больше нечего.
  const settled = !!state && state.lessonStatus === "completed" && (state.reward !== null || !state.gamification);

  useEffect(() => {
    if (gone || settled) return;
    let stopped = false;
    // Первый опрос с ?hello=1 отмечает «планшет подключён» (не для «открыть на этом устройстве»).
    let first = hello;
    let delay: number = POLL.baseMs;
    let timer: number | undefined;
    let ctrl: AbortController | null = null;

    const schedule = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void tick(), ms);
    };

    const tick = async () => {
      if (stopped || document.visibilityState === "hidden") return;
      const startEpoch = epoch.current;
      ctrl = new AbortController();
      try {
        const res = await fetch(`/api/kid/${encodeURIComponent(token)}/state${first ? "?hello=1" : ""}`, {
          cache: "no-store",
          signal: ctrl.signal,
        });
        if (res.status === 404) {
          setGone(true);
          return;
        }
        if (!res.ok) throw new Error(`state ${res.status}`);
        const body = (await res.json()) as { ok?: boolean; state?: KidState };
        first = false;
        if (body.ok && body.state && startEpoch === epoch.current) apply(body.state);
        delay = POLL.baseMs;
      } catch {
        if (stopped) return;
        delay = Math.min(delay * 2, POLL.maxMs);
      }
      if (!stopped) schedule(delay);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule(0);
      else window.clearTimeout(timer);
    };
    document.addEventListener("visibilitychange", onVisibility);
    schedule(0);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [token, gone, settled, apply, hello]);

  const send = useCallback(
    async (event: KidEvent): Promise<SendResult> => {
      epoch.current += 1;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await fetch(`/api/kid/${encodeURIComponent(token)}/event`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(event),
            cache: "no-store",
          });
          const body = (await res.json().catch(() => null)) as
            | { ok?: boolean; state?: KidState; stars?: number | null; error?: string }
            | null;
          if (res.ok && body?.ok && body.state) {
            epoch.current += 1;
            apply(body.state);
            return { ok: true, stars: body.stars ?? null };
          }
          if (res.status === 404) {
            setGone(true);
            return { ok: false, error: "not_found" };
          }
          if (res.status >= 400 && res.status < 500) return { ok: false, error: body?.error ?? "invalid" };
        } catch {
          /* обрыв связи — повторим */
        }
        await new Promise((r) => window.setTimeout(r, 700 * (attempt + 1)));
      }
      return { ok: false, error: "offline" };
    },
    [token, apply],
  );

  return { state, gone, send };
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

function subscribeReduced(fn: () => void) {
  const mq = window.matchMedia(reducedQuery);
  mq.addEventListener("change", fn);
  return () => mq.removeEventListener("change", fn);
}

/** Системная настройка «уменьшить движение». */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

/** Звук включён (кнопка динамика в углу). */
export function useSoundOn(): boolean {
  return useSyncExternalStore(subscribeSound, isSoundEnabled, () => true);
}
