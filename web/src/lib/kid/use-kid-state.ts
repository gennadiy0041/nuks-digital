"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EMPTY_OUTBOX, outboxFor, withPending, type OutboxEvent } from "./outbox";
import { isSoundEnabled, subscribeSound } from "./sounds";
import { OUTBOX, POLL, REQUEST_TIMEOUT_MS } from "./rules";
import type { KidEvent, KidState } from "./types";

export interface SendResult {
  ok: boolean;
  stars?: number | null;
  /** "queued" — связи нет, событие ждёт в очереди и уйдёт само. */
  error?: string;
}

type PostResult =
  | { kind: "ok"; state: KidState; stars: number | null }
  | { kind: "gone" }
  | { kind: "rejected"; error: string }
  | { kind: "offline" };

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/**
 * Связь детского экрана с занятием.
 *  - Опрос состояния каждые ~1,5 с (пауза, пока вкладка скрыта; при ошибках пауза растёт до 5 с).
 *    Вернулась связь (событие online) или вкладка — опрос сразу, без накопленной паузы.
 *  - «Готово!» и итоги мини-игр идут через очередь (outbox.ts): без связи они ждут и уходят сами — после online,
 *    успешного опроса или по таймеру. Пока событие в очереди, экран уже показывает его результат (звёздочку).
 *  - Ответ опроса, начатого до события, отбрасывается — экран не «прыгает» назад.
 */
export function useKidConnection(token: string, initial: KidState | null, opts: { hello?: boolean } = {}) {
  const hello = opts.hello !== false;
  const [server, setServer] = useState<KidState | null>(initial);
  const [gone, setGone] = useState(initial === null);
  const [linkOk, setLinkOk] = useState(true);
  const outbox = useMemo(() => outboxFor(token), [token]);
  const pending = useSyncExternalStore(outbox.subscribe, outbox.snapshot, () => EMPTY_OUTBOX);
  const epoch = useRef(0);
  const lastJson = useRef(initial ? JSON.stringify(initial) : "");
  const flushing = useRef(false);
  const retry = useRef<{ timer?: number; delay: number }>({ delay: OUTBOX.retryBaseMs });
  const flushLater = useRef<() => void>(() => {});
  const waiters = useRef(new Map<string, Array<(r: SendResult) => void>>());

  const apply = useCallback((next: KidState) => {
    const json = JSON.stringify(next);
    if (json === lastJson.current) return;
    lastJson.current = json;
    setServer(next);
  }, []);

  /** Одна попытка отправить событие (зависший запрос обрывается через 8 с). */
  const post = useCallback(
    async (event: KidEvent): Promise<PostResult> => {
      const ctrl = new AbortController();
      const killer = window.setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(`/api/kid/${encodeURIComponent(token)}/event`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(event),
          cache: "no-store",
          signal: ctrl.signal,
        });
        const body = (await res.json().catch(() => null)) as
          | { ok?: boolean; state?: KidState; stars?: number | null; error?: string }
          | null;
        if (res.ok && body?.ok && body.state) return { kind: "ok", state: body.state, stars: body.stars ?? null };
        if (res.status === 404) return { kind: "gone" };
        if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
          return { kind: "rejected", error: body?.error ?? "invalid" };
        }
      } catch {
        /* обрыв связи или запрос завис */
      } finally {
        window.clearTimeout(killer);
      }
      return { kind: "offline" };
    },
    [token],
  );

  const settle = useCallback((id: string, result: SendResult) => {
    const list = waiters.current.get(id);
    if (!list) return;
    waiters.current.delete(id);
    list.forEach((fn) => fn(result));
  }, []);

  /** Отправить очередь по порядку. Без связи — повтор с растущей паузой (до 8 с). */
  const flush = useCallback(async (): Promise<void> => {
    if (flushing.current) return;
    flushing.current = true;
    const r = retry.current;
    window.clearTimeout(r.timer);
    r.timer = undefined;
    try {
      for (;;) {
        const entry = outbox.snapshot()[0];
        if (!entry) return;
        const result = await post(entry.event);
        if (result.kind === "offline") {
          setLinkOk(false);
          const delay = r.delay;
          r.delay = Math.min(delay * 2, OUTBOX.retryMaxMs);
          r.timer = window.setTimeout(() => flushLater.current(), delay);
          return;
        }
        r.delay = OUTBOX.retryBaseMs;
        setLinkOk(true);
        if (result.kind === "gone") {
          // Экран этого занятия закрыт (занятие отменено, истекло или планшет подключили заново): слать некуда.
          for (const e of outbox.snapshot()) settle(e.id, { ok: false, error: "not_found" });
          outbox.clear();
          setGone(true);
          return;
        }
        outbox.remove(entry.id);
        if (result.kind === "ok") {
          epoch.current += 1;
          apply(result.state);
          settle(entry.id, { ok: true, stars: result.stars });
        } else {
          // План изменился или занятие закрыто: событие больше не применимо.
          settle(entry.id, { ok: false, error: result.error });
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [outbox, post, apply, settle]);

  // Перезагрузка страницы с неотправленными событиями — отправить их сразу.
  useEffect(() => {
    flushLater.current = () => void flush();
    if (outbox.snapshot().length > 0) void flush();
    const r = retry.current;
    return () => {
      window.clearTimeout(r.timer);
      r.timer = undefined;
      flushLater.current = () => {};
    };
  }, [outbox, flush]);

  // Занятие для этого экрана закрыто — очередь больше не нужна.
  useEffect(() => {
    if (gone) outbox.clear();
  }, [gone, outbox]);

  // Занятие завершено и награды получены — опрашивать больше нечего.
  const settled = !!server && server.lessonStatus === "completed" && (server.reward !== null || !server.gamification);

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
      // Новый опрос (например, по событию online) заменяет зависший старый.
      ctrl?.abort("superseded");
      const own = new AbortController();
      ctrl = own;
      const killer = window.setTimeout(() => own.abort("timeout"), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(`/api/kid/${encodeURIComponent(token)}/state${first ? "?hello=1" : ""}`, {
          cache: "no-store",
          signal: own.signal,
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
        setLinkOk(true);
        if (outbox.snapshot().length > 0) void flush();
      } catch {
        if (stopped || own.signal.reason === "superseded") return;
        setLinkOk(false);
        delay = Math.min(delay * 2, POLL.maxMs);
      } finally {
        window.clearTimeout(killer);
      }
      if (!stopped) schedule(delay);
    };

    // Связь или вкладка вернулись: опрос сразу и без накопленной паузы, очередь — следом.
    const wake = () => {
      if (stopped || document.visibilityState === "hidden") return;
      delay = POLL.baseMs;
      schedule(0);
      if (outbox.snapshot().length > 0) {
        retry.current.delay = OUTBOX.retryBaseMs;
        void flush();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") wake();
      else window.clearTimeout(timer);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", wake);
    schedule(0);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      ctrl?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", wake);
    };
  }, [token, gone, settled, apply, hello, outbox, flush]);

  const send = useCallback(
    async (event: KidEvent): Promise<SendResult> => {
      epoch.current += 1;
      if (event.type === "go") {
        // Переход не копим (см. outbox.ts): несколько быстрых повторов и всё.
        for (let attempt = 0; attempt < 3; attempt++) {
          const result = await post(event);
          if (result.kind === "ok") {
            epoch.current += 1;
            setLinkOk(true);
            apply(result.state);
            return { ok: true, stars: result.stars };
          }
          if (result.kind === "gone") {
            setGone(true);
            return { ok: false, error: "not_found" };
          }
          if (result.kind === "rejected") return { ok: false, error: result.error };
          setLinkOk(false);
          await sleep(700 * (attempt + 1));
        }
        return { ok: false, error: "offline" };
      }

      const id = outbox.add(event as OutboxEvent);
      const delivered = new Promise<SendResult>((resolve) => {
        // Связи нет дольше нескольких секунд — экран идёт дальше (игра покажет свои звёзды), событие ждёт в очереди.
        const timer = window.setTimeout(() => resolve({ ok: false, error: "queued" }), OUTBOX.waitMs);
        const list = waiters.current.get(id) ?? [];
        list.push((r) => {
          window.clearTimeout(timer);
          resolve(r);
        });
        waiters.current.set(id, list);
      });
      void flush();
      return delivered;
    },
    [outbox, post, apply, flush],
  );

  const state = useMemo(() => (server ? withPending(server, pending) : null), [server, pending]);

  return { state, gone, send, offline: !linkOk };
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
